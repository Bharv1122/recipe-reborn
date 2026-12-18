import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { GuestCostComparison, GuestRecipeResult, type GuestRecipe } from '../app/_components/guest-recipe-result';
import { readFileSync } from 'node:fs';

const sample: GuestRecipe = {
  title: 'Homemade crackers',
  freshIngredients: ['2 cups flour', '1/2 cup butter', '1 cup cheese', '1/2 tsp salt'],
  instructions: ['Mix the dough.', 'Roll it out.', 'Bake until golden.'],
  prepTime: '15 minutes',
  cookTime: '1 hour 5 minutes',
  servings: '4',
  estimatedCostPerServing: 1.25,
  storeBoughtCost: 2.65,
};

const result = renderToStaticMarkup(<GuestRecipeResult recipe={sample} />);
for (const item of [...sample.freshIngredients, ...sample.instructions, sample.prepTime, sample.cookTime, '1 hr 20 min', 'Servings', 'Steps']) {
  assert.ok(result.includes(item), `Missing guest recipe detail: ${item}`);
}
assert.doesNotMatch(result, /blur|unlock|aria-hidden/);
assert.match(result, /<ol/);
assert.match(result, /Servings<\/dt><dd[^>]*>4<\/dd>/);
assert.match(result, /Steps<\/dt><dd[^>]*>3<\/dd>/);
const range = renderToStaticMarkup(<GuestRecipeResult recipe={{ ...sample, prepTime: '10–15 minutes' }} />);
assert.ok(range.includes('10–15 minutes'));
assert.ok(!range.includes('Total (est.)'), 'Do not invent a total for ambiguous times.');

function comparison(homemade?: number, packaged?: number) {
  return renderToStaticMarkup(<GuestCostComparison recipe={{ ...sample, estimatedCostPerServing: homemade, storeBoughtCost: packaged }} />);
}
assert.match(comparison(1.25, 2.65), /\$1\.40 less per serving/);
assert.match(comparison(2.65, 1.25), /\$1\.40 more per serving/);
assert.match(comparison(1.25, 1.25), /cost per serving is the same/);
assert.match(comparison(1.25, 2.65), /Homemade: \$1\.25.*Packaged: \$2\.65/);
assert.match(comparison(1.25, 2.65), /Actual prices vary/);
assert.equal(comparison(undefined, 2.65), '');
assert.equal(comparison(-1, 1), '');
assert.equal(comparison(NaN, 1), '');

const guest = readFileSync('app/_components/guest-scan.tsx', 'utf8');
const progress = readFileSync('app/_components/transform-progress.tsx', 'utf8');
assert.match(guest, /<GuestRecipeResult recipe=\{recipe\} \/>/);
assert.doesNotMatch(guest, /blur-sm|unlock the full recipe|additives\.slice/);
assert.match(guest, /additives\.map/);
assert.match(progress, /additives\.map/);
assert.doesNotMatch(progress, /additives\.slice/);
assert.match(guest, /rr_guest_handoff_token/);
assert.match(guest, /\/signup\?unlock=1/);
console.log('Guest recipe display, cost direction, complete additive list, and signup handoff wiring passed.');
