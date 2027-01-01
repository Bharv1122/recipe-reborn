import assert from 'node:assert/strict';
import { parseVoiceCommand, type VoiceContext } from '../shared/voice-commands';
import { groupShoppingItems, parseShoppingLine } from '../shared/shopping-groups';

const items = ['8 oz macaroni', '2 tablespoons butter', '2 tablespoons flour', '1½ cups whole milk', '2 cups sharp cheddar', '¼ teaspoon turmeric', 'Salt, to taste'];
const recipe: VoiceContext = { screen: 'recipe', items };
const picking: VoiceContext = { ...recipe, picking: true };
const shopping: VoiceContext = { screen: 'shopping', items };
const cases: [string, VoiceContext, object][] = [
  ['Make it for six.', recipe, { type: 'servings', count: 6 }], ['change the servings to 8', recipe, { type: 'servings', count: 8 }], ['12 servings', recipe, { type: 'servings', count: 12 }],
  ['Make it for 500 people', recipe, { type: 'unknown' }], ['more servings', recipe, { type: 'servings-step', by: 1 }],
  ['Okay, replace the butter with olive oil please.', recipe, { type: 'substitute', index: 1, substitute: 'olive oil' }], ['use oat milk instead of milk', recipe, { type: 'substitute', index: 3, substitute: 'oat milk' }],
  ['Remove the turmeric', recipe, { type: 'remove', index: 5 }], ['remove tablespoons', recipe, { type: 'unknown' }], ['remove the eggs', recipe, { type: 'unknown' }],
  ['Add butter to my shopping list.', recipe, { type: 'add', index: 1 }], ['add everything to the list', recipe, { type: 'pick' }], ['Add paper towels to my list', recipe, { type: 'add-new', items: ['paper towels'] }],
  ['I already have flour', picking, { type: 'check', index: 2, checked: false }], ['uncheck salt', picking, { type: 'check', index: 6, checked: false }], ['add them to my list', picking, { type: 'confirm' }],
  ['make it dairy free', recipe, { type: 'diet', diet: 'Dairy-free' }], ['Undo that', recipe, { type: 'undo' }], ['save this recipe', recipe, { type: 'save' }], ["What's turmeric?", recipe, { type: 'info', index: 5 }],
  ['Add milk, eggs, and mac and cheese', shopping, { type: 'add-new', items: ['milk', 'eggs', 'mac and cheese'] }], ['check off butter', shopping, { type: 'check', index: 1, checked: true }], ['I got the flour', shopping, { type: 'check', index: 2, checked: true }],
  ['clear bought items', shopping, { type: 'clear' }], ['go to my shopping list', { screen: 'menu' }, { type: 'go', to: 'shopping' }], ['scan a package', { screen: 'menu' }, { type: 'go', to: 'scan' }], ['add everything to my list', { screen: 'menu' }, { type: 'unknown' }], ['blah blah', recipe, { type: 'unknown' }],
];
for (const [said, context, expected] of cases) assert.deepEqual(parseVoiceCommand(said, context), expected, said);
assert.deepEqual(parseVoiceCommand('remove milk', { screen: 'recipe', items: ['1 cup oat milk', '2 cups whole milk'] }), { type: 'ambiguous', matches: [0, 1] });

const row = (id: string, ingredient: string, recipeTitle: string | null = null, checked = false) => ({ id, ingredient, recipeTitle, checked });
const groups = groupShoppingItems([row('a', '1 tablespoon butter', 'Soup'), row('b', '2 tablespoons butter', 'Mac'), row('c', '1 cup butter'), row('d', '1 tbsp butter', 'Soup', true), row('e', '1½ cups milk'), row('f', '3/4 cup milk'), row('g', 'Salt, to taste', 'Soup'), row('h', 'salt, to taste', 'Mac'), row('i', '3 carrots'), row('j', '2 carrots')]);
assert.deepEqual(groups.map(group => [group.label, group.ids.join('')]), [['3 tablespoons butter', 'ab'], ['1 cup butter', 'c'], ['2¼ cups milk', 'ef'], ['Salt, to taste', 'gh'], ['5 carrots', 'ij'], ['1 tbsp butter', 'd']]);
assert.deepEqual(groups[0].sources, ['Soup', 'Mac']);
assert.equal(parseShoppingLine('2-3 carrots'), null); assert.equal(parseShoppingLine('1 (14 oz) can beans'), null); assert.equal(parseShoppingLine('2 to 3 onions'), null);
console.log(`PASS: ${cases.length + 1} spoken commands and the combined shopping list behave as expected.`);
