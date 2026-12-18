import { PiggyBank } from 'lucide-react';
import type { GuestRecipeHandoffRecipe } from '@/lib/guest-recipe-handoff';

export type GuestRecipe = GuestRecipeHandoffRecipe;

// Only sum unambiguous durations. Keep the model's original prep/cook text
// visible even when either contains a range or other free-form estimate.
function durationMinutes(value: string): number | null {
  const match = value.trim().match(/^(?:(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h))?\s*(?:(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m))?$/i);
  if (!match || (!match[1] && !match[2])) return null;
  const minutes = Number(match[1] || 0) * 60 + Number(match[2] || 0);
  return Number.isFinite(minutes) && minutes >= 0 && Number.isInteger(minutes) ? minutes : null;
}

function totalTime(recipe: GuestRecipe): string | null {
  const prep = durationMinutes(recipe.prepTime);
  const cook = durationMinutes(recipe.cookTime);
  if (prep === null || cook === null) return null;
  const minutes = prep + cook;
  if (!Number.isSafeInteger(minutes)) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} hr${remainder ? ` ${remainder} min` : ''}` : `${minutes} min`;
}

export function GuestCostComparison({ recipe }: { recipe: GuestRecipe }) {
  const { estimatedCostPerServing: homemade, storeBoughtCost: packaged } = recipe;
  if (typeof homemade !== 'number' || typeof packaged !== 'number'
      || !Number.isFinite(homemade) || !Number.isFinite(packaged) || homemade < 0 || packaged < 0) return null;

  const homemadeCents = Math.round(homemade * 100);
  const packagedCents = Math.round(packaged * 100);
  const difference = packagedCents - homemadeCents;
  const amount = (Math.abs(difference) / 100).toFixed(2);
  const comparison = difference > 0
    ? `Homemade is estimated to cost $${amount} less per serving.`
    : difference < 0
      ? `Homemade is estimated to cost $${amount} more per serving.`
      : 'Estimated cost per serving is the same.';

  return (
    <div className="flex items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <PiggyBank className="h-6 w-6 flex-shrink-0 text-emerald-600" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900">{comparison}</p>
        <p className="mt-1 text-xs text-gray-600">
          Homemade: ${(homemadeCents / 100).toFixed(2)} · Packaged: ${(packagedCents / 100).toFixed(2)} per serving.
        </p>
        <p className="mt-1 text-xs text-gray-500">AI estimates in USD, not verified store prices. Actual prices vary.</p>
      </div>
    </div>
  );
}

export function GuestRecipeResult({ recipe }: { recipe: GuestRecipe }) {
  const total = totalTime(recipe);
  return (
    <section aria-labelledby="guest-recipe-title" className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">Your complete recipe</p>
        <h3 id="guest-recipe-title" className="text-2xl font-bold text-gray-900">{recipe.title}</h3>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-emerald-50 p-3 text-sm sm:grid-cols-3">
        <div><dt className="text-gray-600">Prep</dt><dd className="font-semibold text-gray-900">{recipe.prepTime}</dd></div>
        <div><dt className="text-gray-600">Cook</dt><dd className="font-semibold text-gray-900">{recipe.cookTime}</dd></div>
        {total && <div><dt className="text-gray-600">Total (est.)</dt><dd className="font-semibold text-gray-900">{total}</dd></div>}
        <div><dt className="text-gray-600">Servings</dt><dd className="font-semibold text-gray-900">{recipe.servings}</dd></div>
        <div><dt className="text-gray-600">Steps</dt><dd className="font-semibold text-gray-900">{recipe.instructions.length}</dd></div>
      </dl>
      <div>
        <h4 className="mb-2 font-semibold text-gray-900">Ingredients</h4>
        <ul className="list-disc space-y-1 pl-5 text-gray-700 marker:text-emerald-600">
          {recipe.freshIngredients.map((ingredient, index) => <li key={index}>{ingredient}</li>)}
        </ul>
      </div>
      <div>
        <h4 className="mb-2 font-semibold text-gray-900">Instructions</h4>
        <ol className="list-decimal space-y-3 pl-5 text-gray-700 marker:font-semibold marker:text-emerald-600">
          {recipe.instructions.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
      </div>
    </section>
  );
}
