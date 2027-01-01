'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Leaf, PiggyBank, Clock, Loader2 } from 'lucide-react';
import { VoiceCommand } from '@/components/voice-command';
import { addToShoppingList } from '@/lib/shopping-add';
import { scaleDetailRecipe, servingCount } from '@/shared/recipe-detail';
import type { VoiceCommand as Command } from '@/shared/voice-commands';
import { InteractiveIngredient } from '@/app/generator/_components/interactive-ingredient';
import { NutritionComparison } from '@/app/generator/_components/nutrition-comparison';
import type { RecipeComparisonSnapshot } from '@/shared/recipe-comparison';

export interface RecipePresentationData {
  title: string;
  freshIngredients: string[];
  instructions: string[];
  prepTime?: string | null;
  cookTime?: string | null;
  servings?: string | null;
  estimatedCostPerServing?: number | null;
  storeBoughtCost?: number | null;
}

interface Props {
  recipe: RecipePresentationData;
  dietaryTags: string[];
  comparison: RecipeComparisonSnapshot | null;
  isLoadingNutrition?: boolean;
  onDeleteIngredient?: (index: number) => void;
  onSubstituteIngredient?: (index: number, original: string, substitute: string) => void;
  isRegeneratingWithSubstitute?: boolean;
  substituteName?: string;
  /** Lets a spoken “save it” use the page's own Save button action. */
  onSave?: () => void;
}

// The generated result and saved recipe deliberately share this entire body.
export function RecipePresentation({ recipe: original, dietaryTags, comparison,
  isLoadingNutrition = false, onDeleteIngredient, onSubstituteIngredient,
  isRegeneratingWithSubstitute = false, substituteName, onSave }: Props) {
  // Serving changes are a view of the recipe: the stored amounts are untouched,
  // so per-serving nutrition and cost stay right and nothing is re-estimated.
  const base = servingCount(original.servings ?? '');
  const [view, setView] = useState<{ of: string; count: number; before: number } | null>(null);
  const viewKey = JSON.stringify([original.title, original.servings]);
  const count = view?.of === viewKey ? view.count : base;
  let recipe = original;
  let scaleError = '';
  if (base && count && count !== base) {
    try {
      const scaled = scaleDetailRecipe({ ...original, prepTime: original.prepTime ?? '', cookTime: original.cookTime ?? '', servings: original.servings ?? '' }, count);
      recipe = { ...original, freshIngredients: scaled.freshIngredients, instructions: scaled.instructions, servings: scaled.servings };
    } catch (error) {
      scaleError = `The amounts below are still for ${base} servings. ${error instanceof Error ? error.message.split('. ')[0] : 'This recipe could not be resized'}.`;
    }
  }
  const shownCount = scaleError ? base : count;
  const changeCount = (next: number) => { if (count && next >= 1 && next <= 100) setView({ of: viewKey, count: next, before: count }); };

  const [unchecked, setUnchecked] = useState<Set<string> | null>(null);
  const picking = unchecked !== null;
  const [adding, setAdding] = useState(false);
  const [listMessage, setListMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [infoFor, setInfoFor] = useState<{ index: number; request: number }>({ index: -1, request: 0 });
  // Track picks by position and stored text, so resizing keeps them.
  const pickKey = (index: number) => `${index}:${original.freshIngredients[index]}`;
  const picked = picking ? recipe.freshIngredients.filter((_, index) => !unchecked.has(pickKey(index))) : [];
  const setPicked = (index: number, on: boolean) => setUnchecked((current) => {
    const next = new Set(current);
    if (on) next.delete(pickKey(index)); else next.add(pickKey(index));
    return next;
  });
  const startPicking = () => { setListMessage(null); setUnchecked(new Set()); };
  const add = async (items: string[], title?: string) => {
    if (!items.length || adding) return;
    setAdding(true);
    setListMessage(null);
    try {
      const list = await addToShoppingList(items, title);
      setUnchecked(null);
      setListMessage({ text: `Added ${items.length === 1 ? items[0] : `${items.length} items`} to ${list.name}.` });
    } catch (error) {
      setListMessage({ text: error instanceof Error ? error.message : 'Your shopping list could not be updated.', error: true });
    } finally {
      setAdding(false);
    }
  };

  const onCommand = (command: Command): string | null => {
    const item = 'index' in command ? recipe.freshIngredients[command.index] : '';
    switch (command.type) {
      case 'servings': case 'servings-step': {
        if (!count) return 'This recipe does not say how many it serves, so I cannot resize it.';
        const next = command.type === 'servings' ? command.count : count + command.by;
        if (next < 1 || next > 100) return 'Pick from 1 to 100 servings.';
        changeCount(next);
        return `Set to ${next} servings.`;
      }
      case 'undo': if (view?.of !== viewKey || view.count === view.before) return null; setView({ ...view, count: view.before, before: view.before }); return `Back to ${view.before} servings.`;
      case 'pick': startPicking(); return 'Everything is checked. Uncheck what you already have, then say “Add them to my list”.';
      case 'check': setPicked(command.index, command.checked); return `${command.checked ? 'Checked' : 'Unchecked'} ${item}.`;
      case 'confirm': if (!picked.length) return 'Nothing is checked yet.'; void add(picked, recipe.title); return 'Adding them…';
      case 'cancel': setUnchecked(null); return 'Okay, nothing was added.';
      case 'add': void add([item], recipe.title); return `Adding ${item}…`;
      case 'add-new': void add(command.items); return `Adding ${command.items.join(', ')}…`;
      case 'info': setInfoFor((current) => ({ index: command.index, request: current.request + 1 })); return `Opening info for ${item}.`;
      case 'remove': if (!onDeleteIngredient || isRegeneratingWithSubstitute) return null; onDeleteIngredient(command.index); return `Removing ${item}.`;
      case 'substitute': if (!onSubstituteIngredient || isRegeneratingWithSubstitute) return null; onSubstituteIngredient(command.index, original.freshIngredients[command.index], command.substitute); return `Swapping ${item} for ${command.substitute}.`;
      case 'save': if (!onSave) return null; onSave(); return 'Saving…';
      default: return null;
    }
  };
  const detectedAdditives = comparison?.detectedAdditives ?? [];
  return <div className="space-y-5 rounded-2xl bg-[#fff8ec] p-2 sm:p-4" data-recipe-presentation>
    {/* Truthful transformation reveal: detected source items vs generated output. */}
    {comparison?.source === 'label' && (
      <div className="rounded-xl border border-emerald-200 overflow-hidden">
        <div className="bg-gradient-to-r from-amber-50 via-white to-emerald-50 px-4 py-3 border-b border-emerald-100">
          <p className="text-center text-lg font-bold text-emerald-800">
            We chased out the junk
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch">
          {/* BEFORE */}
          <div className="p-4 bg-red-50/60">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="h-4 w-4 text-red-500 flex-shrink-0" />
              <span className="text-xs font-semibold text-red-600 uppercase tracking-wide">
                Detected on the label
              </span>
            </div>
            <p className="text-2xl font-bold text-red-600 mb-2">
              {detectedAdditives.length > 0
                ? `${detectedAdditives.length} flagged item${detectedAdditives.length === 1 ? '' : 's'}`
                : 'No common additives matched'}
            </p>
            {detectedAdditives.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {detectedAdditives.slice(0, 6).map((a) => (
                <span
                  key={a}

                  className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium"
                >
                  {a}
                </span>
              ))}
              {detectedAdditives.length > 6 && (
                <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                  +{detectedAdditives.length - 6} more
                </span>
              )}
            </div>
            ) : (
              <p className="text-sm text-red-700">The label is still shown next to its fresh-ingredient replacement.</p>
            )}
          </div>

          {/* Arrow */}
          <div className="flex items-center justify-center py-2 sm:px-2 bg-white">
            <div className="bg-emerald-100 rounded-full p-2">
              <ArrowRight className="h-5 w-5 text-emerald-700 rotate-90 sm:rotate-0" aria-hidden="true" />
            </div>
          </div>

          {/* AFTER */}
          <div className="p-4 bg-emerald-50/60">
            <div className="flex items-center gap-2 mb-2">
              <Leaf className="h-4 w-4 text-emerald-600 flex-shrink-0" />
              <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
                Generated fresh ingredients
              </span>
            </div>
            <ul className="space-y-1 text-sm text-gray-700">
              {recipe.freshIngredients.slice(0, 5).map((ingredient, index) => (
                <li key={`${ingredient}-${index}`} className="break-words">• {ingredient}</li>
              ))}
            </ul>
            {recipe.freshIngredients.length > 5 && (
              <p className="mt-2 text-xs font-medium text-emerald-800">
                +{recipe.freshIngredients.length - 5} more in the recipe
              </p>
            )}
          </div>
        </div>
      </div>
    )}

    {/* Cost Savings Banner */}
    {typeof recipe?.estimatedCostPerServing === 'number' &&
      typeof recipe?.storeBoughtCost === 'number' &&
      recipe.storeBoughtCost > recipe.estimatedCostPerServing && (
        <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-emerald-50 to-orange-50 border border-emerald-200 rounded-lg">
          <PiggyBank className="h-8 w-8 text-emerald-600 flex-shrink-0" />
          <div>
            <p className="font-semibold text-emerald-700">
              Estimated cost difference: ~${(recipe.storeBoughtCost - recipe.estimatedCostPerServing).toFixed(2)} per serving
            </p>
            <p className="text-sm text-gray-600">
              AI estimate only: homemade ~${recipe.estimatedCostPerServing.toFixed(2)}/serving vs. store-bought ~$
              {recipe.storeBoughtCost.toFixed(2)}/serving. Actual prices vary.
            </p>
          </div>
        </div>
      )}

    <NutritionComparison
      original={comparison?.originalNutrition ?? null}
      fresh={comparison?.freshNutrition ?? null}
      isLoading={isLoadingNutrition}
    />

    {/* Recipe Meta Info */}
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-600">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4" />
        <span>Prep: {recipe?.prepTime || '—'}</span>
      </div>
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4" />
        <span>Cook: {recipe?.cookTime || '—'}</span>
      </div>
    </div>

    {/* Dietary Tags */}
    {dietaryTags?.length > 0 && (
      <div className="flex flex-wrap gap-2">
        {dietaryTags?.map?.((tag) => (
          <span
            key={tag}
            className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-sm font-medium"
          >
            {tag}
          </span>
        ))}
      </div>
    )}

    {/* Shopping list */}
    <div className="space-y-2">
      {!picking && <button type="button" onClick={startPicking} disabled={adding || isRegeneratingWithSubstitute} className="min-h-[56px] w-full rounded-xl bg-[#ffd23f] px-4 text-lg font-bold text-[#1c0d00] hover:bg-[#ffdc6b] disabled:opacity-60">Add to shopping list</button>}
      {listMessage && <p role={listMessage.error ? 'alert' : 'status'} className={listMessage.error ? 'text-sm font-semibold text-red-700' : 'text-sm font-semibold text-emerald-700'}>{listMessage.text}{!listMessage.error && <> <Link href="/shopping-lists" className="underline">See my shopping list</Link></>}</p>}
    </div>

    {/* Servings */}
    <div className="space-y-1.5">
      <div className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl bg-[#ffd23f] px-4 py-2 font-bold text-[#1c0d00]">
        <span className="text-lg">Servings</span>
        {count ? <span className="flex items-center gap-4">
          <button type="button" aria-label="Fewer servings" disabled={count <= 1} onClick={() => changeCount(count - 1)} className="h-12 w-12 rounded-xl bg-emerald-800 text-2xl text-white hover:bg-emerald-700 disabled:opacity-50">−</button>
          <span aria-live="polite" className="min-w-[32px] text-center text-2xl">{count}</span>
          <button type="button" aria-label="More servings" disabled={count >= 100} onClick={() => changeCount(count + 1)} className="h-12 w-12 rounded-xl bg-emerald-800 text-2xl text-white hover:bg-emerald-700 disabled:opacity-50">+</button>
        </span> : <span>{original.servings || '—'}</span>}
      </div>
      {scaleError ? <p role="alert" className="text-sm font-semibold text-red-700">{scaleError}</p>
        : base && shownCount !== base ? <p className="text-sm text-gray-700">Showing amounts for {shownCount}. The saved recipe stays at {base}. Cooking times may change.</p> : null}
    </div>

    <VoiceCommand context={{ screen: 'recipe', items: recipe.freshIngredients, picking }} example={picking ? 'I already have butter' : 'Make it for six'} disabled={adding} onCommand={onCommand} />

    {/* Ingredients */}
    <div className="rounded-2xl border border-[#dde5df] bg-white p-4">
      <div className="flex items-center gap-3 mb-1">
        <h3 className="text-2xl font-bold text-[#04432e]">Fresh Ingredients</h3>
        {isRegeneratingWithSubstitute && (
          <div className="flex items-center gap-2 text-sm text-emerald-600 animate-pulse">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Regenerating with {substituteName}...</span>
          </div>
        )}
      </div>
      <p className="mb-3 text-sm text-gray-600">
        {picking ? 'Uncheck anything you already have.' : 'Tap ⋮ for info, a substitute, your shopping list, or to remove it.'}
      </p>
      <ul className="divide-y divide-gray-200">
        {recipe.freshIngredients.map((ingredient, index) => (
          <li key={index} className="flex items-center gap-3 py-1.5">
            {picking && <input type="checkbox" aria-label={ingredient} checked={!unchecked.has(pickKey(index))} onChange={(event) => setPicked(index, event.target.checked)} className="h-7 w-7 shrink-0 accent-emerald-700" />}
            <div className="min-w-0 flex-1">
              <InteractiveIngredient
                ingredient={ingredient}
                index={index}
                onDelete={onDeleteIngredient}
                onSubstitute={onSubstituteIngredient && ((at, _shown, substitute) => onSubstituteIngredient(at, original.freshIngredients[at], substitute))}
                showDelete={Boolean(onDeleteIngredient)}
                isRegenerating={isRegeneratingWithSubstitute}
                recipeTitle={recipe.title}
                infoRequest={infoFor.index === index ? infoFor.request : 0}
              />
            </div>
          </li>
        ))}
      </ul>
      {picking && <div className="sticky bottom-0 mt-3 flex gap-2 bg-white py-3">
        <button type="button" onClick={() => void add(picked, recipe.title)} disabled={adding || !picked.length} className="min-h-[56px] flex-1 rounded-xl bg-emerald-800 px-4 text-lg font-bold text-white hover:bg-emerald-700 disabled:opacity-60">{adding ? 'Adding…' : `Add ${picked.length} item${picked.length === 1 ? '' : 's'} to my list`}</button>
        <button type="button" onClick={() => setUnchecked(null)} disabled={adding} className="min-h-[56px] rounded-xl border-2 border-emerald-700 px-4 font-bold text-emerald-700">Cancel</button>
      </div>}
    </div>

    {/* Instructions */}
    <div className="rounded-2xl border border-[#dde5df] bg-white p-4">
      <h3 className="text-2xl font-bold text-[#04432e] mb-3">Instructions</h3>
      <ol className="space-y-3">
        {recipe?.instructions?.map?.((instruction, index) => (
          <li key={index} className="flex items-start gap-3">
            <span className="flex-shrink-0 w-8 h-8 bg-[#ffd23f] text-[#04432e] rounded-full flex items-center justify-center text-sm font-medium">
              {index + 1}
            </span>
            <span className="text-lg text-gray-800 pt-0.5">{instruction}</span>
          </li>
        ))}
      </ol>
    </div>

  </div>;
}
