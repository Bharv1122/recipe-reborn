import assert from 'node:assert/strict';
import { identifyDish, previousDish, type Dish } from '../lib/recipe-variety';
import { recordDishes, recentDishes, RecipeVarietyConflict } from '../lib/recipe-variety-store';
import { prisma } from '../lib/db';

// Run against a migrated database; this transaction rolls back its synthetic user and all history.
async function main() {
  assert.equal(process.env.ALLOW_ROLLBACK_DATABASE_TEST, '1');
  const rollback = new Error('verified, roll back');
  await assert.rejects(prisma.$transaction(async tx => {
    const { id } = await tx.user.create({ data: {}, select: { id: true } });
    const dishes: Dish[] = ['Carrot', 'Lentil', 'Squash', 'Potato', 'Chicken', 'Tomato', 'Bean', 'Pumpkin'].flatMap(food =>
      ['soup', 'curry', 'stew', 'fritters', 'risotto', 'skewers', 'tacos'].map(style => ({
        title: food + ' ' + style, ingredients: [food], instructions: 'Prepare ' + food + ' as ' + style,
      })));
    const history = () => recentDishes(id, tx);
    await recordDishes(tx, id, dishes.slice(0, 49));
    await assert.rejects(recordDishes(tx, id, [dishes[49], dishes[0]]), RecipeVarietyConflict);
    assert.equal((await history()).length, 49, 'Rejected batch must leave no partial reservation');
    await recordDishes(tx, id, [dishes[49]]);
    assert.equal((await history()).length, 50);
    await assert.rejects(recordDishes(tx, id, [dishes[0]]), RecipeVarietyConflict);
    await assert.rejects(recordDishes(tx, id, [{ ...dishes[0], title: 'Completely renamed' }]), RecipeVarietyConflict);
    assert.ok(previousDish(await history(), identifyDish({ ...dishes[0], title: 'Quick Soup with CARROT', instructions: 'Alternate cooking instructions' })));
    await recordDishes(tx, id, dishes.slice(50));
    assert.deepEqual((await history()).map(d => d.title), dishes.slice(6).map(d => d.title));
    await recordDishes(tx, id, [dishes[0]]);
    assert.equal((await history()).at(-1)?.title, dishes[0].title);
    throw rollback;
  }, { timeout: 30000 }), error => error === rollback);
  console.log('Passed: 56 distinct dishes, 50-recipe rolling window, duplicates, renamed dishes and atomic batch rejection.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
