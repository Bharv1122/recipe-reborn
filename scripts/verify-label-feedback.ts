import assert from 'node:assert/strict';
import { additivePromptRule, additivesAddedBack } from '../lib/label-additive-guard';
import { EXAMPLE_LABEL } from '../lib/example-label';
import { labelCostKey } from '../lib/label-cost';
import { matchPublicRecipe } from '../lib/public-recipe-match';
import { getPublicRecipe } from '../lib/public-recipes';
import { GenerationValidationError, parseGeneratedRecipe } from '../lib/recipe-generation-validation';

const back = (ingredient: string, step = 'Cook and serve.', label = EXAMPLE_LABEL, request = '') =>
  additivesAddedBack(label, { freshIngredients: ['2 cups flour', ingredient], instructions: [step] }, request);

for (const item of ['1/2 tsp MSG', '1 tsp monosodium glutamate (optional)', '1 tsp Accent seasoning', '1 tsp Ajinomoto']) assert.deepEqual(back(item), ['MSG'], item);
for (const item of ['4 oz store-bought pepperoni', '6 slices bacon', '1 cup diced ham', '2 hot dogs', '4 oz all-natural salami', '4 slices turkey bacon']) assert.deepEqual(back(item), ['Sodium nitrite'], item);
assert.deepEqual(back('2 tbsp light corn syrup'), ['High-fructose corn syrup']);
assert.deepEqual(back('3 drops red food coloring'), ['Red 40']);
assert.deepEqual(back('1 tsp salt', 'Stir in the MSG.'), ['MSG'], 'Steps are checked too.');

for (const item of ['1 tsp salt (no MSG)', '1 cup MSG-free broth', '1 lb ground pork, seasoned, instead of pepperoni', '1 lb ground beef for hamburgers', '4 oz uncured pepperoni',
  '4 homemade pepperoni slices', '1 tbsp pepperoni-style spice blend', '4 hot dog buns', '1 tsp natural food coloring', '2 tbsp soy sauce', '1/4 cup honey']) assert.deepEqual(back(item), [], item);
assert.deepEqual(back('1 lb ground pork', 'Top with the pepperoni slices you seasoned.'), [], 'Home-seasoned meat may be called pepperoni in a step.');
assert.deepEqual(back('1 tsp salt', 'Simmer without MSG or artificial flavor.'), []);
assert.deepEqual(back('1 tsp MSG', undefined, 'flour, salt'), [], 'Only what this label was flagged for.');
assert.deepEqual(back('1 tsp MSG', undefined, EXAMPLE_LABEL, 'keep the MSG'), [], 'An additive the user asks for by name is their choice.');
assert.match(additivePromptRule(EXAMPLE_LABEL), /MSG[\s\S]*pepperoni/);
assert.equal(additivePromptRule('flour, salt'), '');

const recipe = { title: 'Pizza', freshIngredients: ['2 cups flour', '4 oz pepperoni'], instructions: ['Make dough.', 'Bake.'], prepTime: '10 minutes', cookTime: '20 minutes', servings: '4' };
const limits = { us: false, allergies: [], dislikes: [] };
assert.throws(() => parseGeneratedRecipe(JSON.stringify(recipe), 'stop', { ...limits, label: EXAMPLE_LABEL }), (error) => error instanceof GenerationValidationError && error.reason === 'additive');
assert.equal(parseGeneratedRecipe(JSON.stringify(recipe), 'stop', limits).title, 'Pizza', 'Pantry and dish recipes are unaffected.');

assert.equal(labelCostKey('Ingredients: Enriched Macaroni,  whey.'), labelCostKey('enriched macaroni, whey'));
assert.notEqual(labelCostKey('macaroni, whey'), labelCostKey('macaroni, salt'));

for (const [text, slug] of [['Homemade Mac & Cheese', 'homemade-mac-and-cheese'], ['enriched macaroni product, cheddar cheese, whey', 'homemade-mac-and-cheese'], ['Fresh Ramen Noodle Soup', 'homemade-ramen-seasoning'], ['Smoky BBQ Sauce', 'homemade-bbq-sauce']] as const) {
  assert.equal(matchPublicRecipe(text)?.href, `/homemade/${slug}`, text);
  assert.ok(getPublicRecipe(slug));
}
assert.equal(matchPublicRecipe(EXAMPLE_LABEL, 'Chocolate Sandwich Cookies', null), null);
console.log('Label feedback checks passed. No AI requests made.');
