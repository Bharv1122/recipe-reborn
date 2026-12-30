import { createHash } from 'node:crypto';
import { normalizeFoodText } from './food-preferences';

export const VARIETY_WINDOW = 50;
export type Dish = { title: string; ingredients: string[]; instructions: string | string[] };
export type DishIdentity = { title: string; fingerprint: string };

const filler = new Set('monday tuesday wednesday thursday friday saturday sunday breakfast lunch dinner snack recipe and with the easy quick classic simple homemade'.split(' '));
function tokens(title: string) {
  return new Set(normalizeFoodText(title).split(' ').filter(word => word.length > 1 && !filler.has(word)));
}
export function titlesDescribeSameMeal(a: string, b: string) {
  if (normalizeFoodText(a) === normalizeFoodText(b)) return true;
  const first = tokens(a), second = tokens(b);
  if (!first.size || !second.size) return false;
  const shared = [...first].filter(word => second.has(word)).length;
  return shared === first.size && shared === second.size ||
    Math.min(first.size, second.size) >= 3 && shared / Math.max(first.size, second.size) >= 0.8;
}
export function identifyDish(dish: Dish): DishIdentity {
  const ingredients = dish.ingredients.map(normalizeFoodText).sort();
  const instructions = normalizeFoodText(Array.isArray(dish.instructions) ? dish.instructions.join(' ') : dish.instructions);
  return { title: dish.title, fingerprint: createHash('sha256').update(JSON.stringify([ingredients, instructions])).digest('hex') };
}
export function previousDish(history: DishIdentity[], dish: DishIdentity) {
  return history.find(previous => previous.fingerprint === dish.fingerprint || titlesDescribeSameMeal(previous.title, dish.title));
}
export function varietyInstruction(history: DishIdentity[]) {
  return history.length ? 'Choose genuinely different dishes, using different preparations and ingredient combinations. Avoid these recent dishes and renamed versions: ' + JSON.stringify(history.map(dish => dish.title)) : '';
}
