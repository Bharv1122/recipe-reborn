import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { VARIETY_WINDOW, identifyDish, previousDish, type Dish, type DishIdentity } from './recipe-variety';

export class RecipeVarietyConflict extends Error {
  constructor() { super('A recently generated dish was repeated. Please generate again for a different dish.'); }
}

export async function recentDishes(userId: string, db: Pick<Prisma.TransactionClient, '$queryRaw'> = prisma) {
  const [row] = await db.$queryRaw<{ recentRecipes: DishIdentity[] }[]>`SELECT "recentRecipes" FROM "User" WHERE id = ${userId}`;
  return row?.recentRecipes ?? [];
}

// Serialize the final check with publication, including simultaneous requests on other devices.
export async function recordDishes(tx: Prisma.TransactionClient, userId: string, dishes: Dish[]) {
  const [row] = await tx.$queryRaw<{ recentRecipes: DishIdentity[] }[]>`SELECT "recentRecipes" FROM "User" WHERE id = ${userId} FOR UPDATE`;
  if (!row) throw new Error('Recipe owner missing');
  const history = [...row.recentRecipes];
  for (const dish of dishes) {
    const identity = identifyDish(dish);
    if (previousDish(history, identity)) throw new RecipeVarietyConflict();
    history.push(identity);
    if (history.length > VARIETY_WINDOW) history.shift();
  }
  await tx.$executeRaw`UPDATE "User" SET "recentRecipes" = ${JSON.stringify(history)}::jsonb WHERE id = ${userId}`;
}
