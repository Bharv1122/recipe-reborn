import { displayInstructionSteps } from '../../../shared/instruction-display';
import { findUnmeasuredIngredients } from '../../../shared/ingredient-quantities';
import { sourceHasDirections } from '../../../shared/recipe-import';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Field, InlineError } from './ui';
import { apiRequest } from '@/services/api';
import { adaptImportedDraft, importDraft, importSnapshot, type ImportAdaptationAction, type ImportDraft } from '@/services/recipe-import';
import { addToShoppingList } from '@/services/shopping-add';
import { VoiceCommand } from './voice-command';
import type { VoiceCommand as Command } from '../../../shared/voice-commands';
import { colors } from '@/theme';
import { ingredientAdditives, ingredientAllergens, nutritionKey, recipeKey, scaleDetailRecipe, servingCount, type DetailRecipe } from '../../../shared/recipe-detail';
import { NUTRIENT_FIELDS, type FreshNutritionEstimate, type OriginalNutrition } from '../../../shared/nutrition-facts';
import { detectAdditives } from '../../../shared/additives';
import { hasMetricCookingMeasures } from '../../../shared/cooking-measurements';
import { PackageNutritionReview } from './recipe-comparison';
import { IngredientDetails } from './ingredient-details';

type NutritionState = { key: string; value: FreshNutritionEstimate | null; status: 'pending' | 'ready' | 'failed' };
export type DetailSave = { recipe: DetailRecipe; nutrition: FreshNutritionEstimate | null; changed: boolean; allowLeave(): void };
type Props = {
  initial: DetailRecipe;
  originalIngredients?: string;
  packageNutrition?: OriginalNutrition | null;
  onPackageNutritionChange?: (value: OriginalNutrition) => void;
  isPackage?: boolean;
  savedNutrition?: FreshNutritionEstimate | null;
  saved?: boolean;
  intro?: ReactNode;
  extra?: ReactNode;
  onSave(value: DetailSave): Promise<void>;
  onChange?: (changed: boolean) => void;
  sourceRecipe?: DetailRecipe | null;
  saveLabel?: string;
  saveNote?: string;
  lockServings?: boolean;
  checkQuantities?: boolean;
  selectedTab?: 'Recipes' | 'Meal Plans';
};

export function RecipeDetail({ initial, originalIngredients = '', packageNutrition, onPackageNutritionChange, isPackage = false, savedNutrition, saved = false, intro, extra, onSave, onChange, sourceRecipe, saveLabel, saveNote, lockServings = false, checkQuantities = false, selectedTab = 'Recipes' }: Props) {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [recipe, setRecipe] = useState(initial);
  const [history, setHistory] = useState<{ recipe: DetailRecipe; base: DetailRecipe; label: string }[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'substitute' | 'info' | 'edit' | null>(null);
  const [editDraft, setEditDraft] = useState<ImportDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [picking, setPicking] = useState(false);
  const [skipped, setSkipped] = useState<number[]>([]);
  const [adding, setAdding] = useState(false);
  const [listed, setListed] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [showPackage, setShowPackage] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const scaleBase = useRef(initial);
  const [nutritionCache, setNutritionCache] = useState<Record<string, FreshNutritionEstimate>>({});
  const chipScroll = useRef<ScrollView>(null);
  const chipOffset = useRef(0);
  const [chipEnd, setChipEnd] = useState(false);
  const request = useRef<AbortController | null>(null);
  const locked = useRef(false);
  const leaving = useRef(false);
  const originalKey = nutritionKey(initial);
  const key = nutritionKey(recipe);
  const changed = recipeKey(recipe) !== recipeKey(initial);
  const [nutrition, setNutrition] = useState<NutritionState>({ key: originalKey, value: savedNutrition ?? null, status: savedNutrition ? 'ready' : 'pending' });
  const count = servingCount(recipe.servings);
  const missingQuantities = checkQuantities ? findUnmeasuredIngredients(recipe.freshIngredients) : [];
  const quantitiesIncomplete = missingQuantities.length > 0;
  const cached = nutritionCache[key] ?? (key === originalKey ? savedNutrition : null);
  const currentNutrition = quantitiesIncomplete ? { key, value: null, status: 'failed' as const } : cached ? { key, value: cached, status: 'ready' as const } : !count ? { key, value: null, status: 'failed' as const } : nutrition.key === key ? nutrition : { key, value: null, status: 'pending' as const };
  const matches = ingredientAllergens(recipe.freshIngredients);
  const contains = matches.filter(match => !match.possible);
  const possible = matches.filter(match => match.possible);
  const additives = ingredientAdditives(recipe.freshIngredients);
  const chased = isPackage ? detectAdditives(originalIngredients).map(item => item.name).filter((name, index, names) => names.indexOf(name) === index && !additives.some(item => item.name === name)) : [];

  usePreventRemove(changed || !saved || busy || saving, ({ data }) => {
    if (leaving.current) { navigation.dispatch(data.action); return; }
    if (locked.current && saving) return;
    Alert.alert('Leave this recipe?', 'Unsaved changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', onPress: () => { request.current?.abort(); navigation.dispatch(data.action); } },
    ]);
  });

  useEffect(() => { onChange?.(changed); }, [changed, onChange]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (quantitiesIncomplete || !servingCount(recipe.servings) || Boolean(nutritionCache[key]) || (key === originalKey && savedNutrition)) return;
    const controller = new AbortController();
    let active = true;
    let settled = false;
    const fail = () => { if (active && !settled) { settled = true; setNutrition({ key, value: null, status: 'failed' }); } };
    // Debounce serving taps; changed keys hide previous numbers immediately.
    const timer = setTimeout(() => {
      apiRequest<FreshNutritionEstimate>('/api/nutrition/estimate', {
        method: 'POST', signal: controller.signal,
        body: JSON.stringify({ title: recipe.title, freshIngredients: recipe.freshIngredients, instructions: recipe.instructions, servings: String(servingCount(recipe.servings)) }),
      }).then(value => {
        if (!active || settled) return;
        if (!value || value.perServing !== true || value.accuracy !== 'estimated' || !NUTRIENT_FIELDS.some(({ key: field }) => typeof value[field] === 'number') || NUTRIENT_FIELDS.some(({ key: field }) => value[field] != null && (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field]! < 0))) throw new Error('Invalid nutrition estimate');
        settled = true; setNutritionCache(current => ({ ...current, [key]: value })); setNutrition({ key, value, status: 'ready' });
      }).catch(fail);
    }, 400);
    const timeout = setTimeout(() => { fail(); controller.abort(); }, 50_000);
    return () => { active = false; clearTimeout(timer); clearTimeout(timeout); controller.abort(); };
    // The key includes every input sent to the nutrition service.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantitiesIncomplete, key, originalKey, savedNutrition, attempt]);

  const replace = (next: DetailRecipe, label: string, scaled = false) => {
    const base = scaleBase.current;
    if (!scaled) scaleBase.current = next;
    setHistory(current => [...current, { recipe, base, label }]);
    if (nutritionKey(next) !== key) setNutrition({ key: nutritionKey(next), value: null, status: 'pending' });
    setRecipe(next); setMessage(label); setError(null); setListed(false); if (!scaled) setSkipped([]);
  };
  const undo = () => {
    if (locked.current || !history.length) return;
    const previous = history[history.length - 1];
    scaleBase.current = previous.base;
    if (nutritionKey(previous.recipe) !== key) setNutrition({ key: nutritionKey(previous.recipe), value: null, status: 'pending' });
    setRecipe(previous.recipe); setHistory(history.slice(0, -1)); setMessage('Change undone'); setError(null); setListed(false); setSkipped([]);
  };
  const adapt = async (action: ImportAdaptationAction, label: string, measurementsOnly = false) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null); setMessage(''); setDialog(null); setMenu(null);
    const controller = new AbortController(); request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 65_000);
    try {
      const result = await adaptImportedDraft(importDraft(recipe), action, controller.signal);
      if (!controller.signal.aborted) {
        const next = importSnapshot(importDraft(result.recipe));
        if (measurementsOnly && (hasMetricCookingMeasures([...next.freshIngredients, ...next.instructions]) || (count && servingCount(next.servings) ? count !== servingCount(next.servings) : next.servings !== recipe.servings))) throw new Error('The measurement conversion needs another try. Your recipe is unchanged.');
        if (lockServings && servingCount(next.servings) !== count) throw new Error('This change altered the plan serving count. Your recipe is unchanged; please try again.');
        if (lockServings) next.servings = recipe.servings;
        replace(measurementsOnly ? { ...recipe, freshIngredients: next.freshIngredients, instructions: next.instructions } : next, label);
        if (result.reviewNotes.length) setMessage(`${label}. ${result.reviewNotes.join(' ')}`);
      }
    } catch (value) { setError(controller.signal.aborted ? 'Change canceled. Your recipe is unchanged.' : value instanceof Error ? value.message : 'Could not update the recipe.'); }
    finally { clearTimeout(timeout); request.current = null; locked.current = false; setBusy(false); }
  };
  const scale = (nextCount: number) => {
    if (locked.current) return;
    try { replace(scaleDetailRecipe(scaleBase.current, nextCount), `Changed to ${nextCount} servings. Adjust seasoning to taste; cooking times may vary.`, true); }
    catch (value) { setError(value instanceof Error ? value.message : 'Could not change servings.'); }
  };
  const save = async () => {
    if (locked.current || currentNutrition.status === 'pending') return;
    locked.current = true; setSaving(true); setError(null);
    try { await onSave({ recipe, nutrition: currentNutrition.value, changed, allowLeave: () => { leaving.current = true; } }); }
    catch (value) { leaving.current = false; setError(value instanceof Error ? value.message : 'Could not save. Your recipe is still here.'); }
    finally { locked.current = false; setSaving(false); }
  };
  const navigate = (path: '/(tabs)' | '/(tabs)/library' | '/(tabs)/plans' | '/(tabs)/shopping' | '/(tabs)/account') => {
    router.dismissTo(path);
  };
  const picked = recipe.freshIngredients.filter((_, index) => !skipped.includes(index));
  const addToList = async (ingredients: string[]) => {
    if (adding || !ingredients.length) return;
    setAdding(true); setMenu(null); setError(null); setMessage('Adding to your list…'); setListed(false);
    try {
      const list = await addToShoppingList(ingredients, recipe.title);
      setMessage(`Added ${ingredients.length === 1 ? ingredients[0] : `${ingredients.length} items`} to ${list.name}.`);
      setListed(true); setPicking(false);
    } catch (value) { setMessage(''); setError(value instanceof Error ? value.message : 'Could not add to your shopping list.'); }
    finally { setAdding(false); }
  };
  const startPicking = () => { setSkipped([]); setPicking(true); };
  const onVoice = (command: Command): string | null => {
    if (busy || saving || adding) return 'Still working on the last change. Try again in a moment.';
    const named = 'index' in command ? recipe.freshIngredients[command.index] : '';
    switch (command.type) {
      case 'servings': case 'servings-step': {
        if (lockServings) return 'Your meal plan sets the servings for this recipe.';
        if (!count) return 'Set the servings in Edit recipe details first.';
        const next = command.type === 'servings' ? command.count : count + command.by;
        if (next < 1 || next > 100) return 'Servings can go from 1 to 100.';
        if (next !== count) scale(next);
        return `Servings: ${next}.`;
      }
      case 'pick': startPicking(); return 'Everything is checked. Uncheck what you already have, then say “Add them to my list”.';
      case 'confirm': if (!picked.length) return 'Nothing is checked.'; void addToList(picked); return 'Adding to your list…';
      case 'cancel': setPicking(false); return 'Canceled.';
      case 'check': setSkipped(current => command.checked ? current.filter(index => index !== command.index) : [...new Set([...current, command.index])]); return `${command.checked ? 'Checked' : 'Unchecked'} ${named}.`;
      case 'add': void addToList([named]); return `Adding ${named}…`;
      case 'add-new': void addToList(command.items); return `Adding ${command.items.join(', ')}…`;
      case 'remove': void adapt({ type: 'remove', original: named }, `Removed ${named}`); return `Removing ${named}…`;
      case 'substitute': void adapt({ type: 'substitute', original: named, substitute: command.substitute }, `Replaced ${named}`); return `Replacing ${named} with ${command.substitute}…`;
      case 'info': setMenu(named); setDialog('info'); return named;
      case 'diet': void adapt({ type: 'preferences', oneRecipeDiet: command.diet }, `Made recipe ${command.diet.toLowerCase()}`); return `Making it ${command.diet.toLowerCase()}…`;
      case 'undo': if (!history.length) return 'There is nothing to undo.'; undo(); return 'Change undone.';
      case 'save': if (saved && !changed) return 'This recipe is already saved.'; if (currentNutrition.status === 'pending') return 'Nutrition is still loading. Try saving again in a moment.'; void save(); return 'Saving…';
      default: return null;
    }
  };
  const selectedMatches = menu ? ingredientAllergens([menu]) : [];
  const selectedAdditives = menu ? ingredientAdditives([menu]) : [];

  return <View style={styles.root}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {intro}
      <InlineError message={error} />
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>{recipe.title}</Text>
        {recipe.prepTime || recipe.cookTime ? <Text style={styles.muted}>{[recipe.prepTime && `${recipe.prepTime} prep`, recipe.cookTime && `${recipe.cookTime} cook`].filter(Boolean).join(' · ')}</Text> : null}
      </View>
      {chased.length ? <Card>
        <Text style={styles.heading}>We chased out the <Text style={{ color: colors.junk }}>junk</Text></Text>
        <View style={styles.chased}>{chased.map(name => <Text key={name} style={styles.junkTag}>{name}</Text>)}</View>
        <Text style={styles.note}>Additives listed on the package that are not named in this recipe. Matched by ingredient name, so check the labels on what you buy.</Text>
      </Card> : null}
      {!picking ? <Button label="Add to shopping list" accent loading={adding} disabled={busy || saving || voiceBusy} onPress={startPicking} /> : null}
      <Card>
        <View style={styles.servings}>
            <Text style={[styles.label, styles.grow]}>Servings</Text>
            {!lockServings ? <Pressable accessibilityRole="button" accessibilityLabel="Decrease servings" disabled={lockServings || busy || saving || !count || count <= 1} onPress={() => count && scale(count - 1)} style={styles.step1}><Text style={styles.stepSymbol}>−</Text></Pressable> : null}
            <Text accessibilityLabel={`${recipe.servings} servings`} style={styles.count}>{recipe.servings || '?'}</Text>
            {!lockServings ? <Pressable accessibilityRole="button" accessibilityLabel="Increase servings" disabled={lockServings || busy || saving || !count || count >= 100} onPress={() => count && scale(count + 1)} style={styles.step1}><Text style={styles.stepSymbol}>+</Text></Pressable> : <Text style={styles.note}>(set by your plan)</Text>}
          </View>
        {!count ? <Text style={styles.note}>The source does not specify a whole serving count. Edit the recipe to set it before calculating nutrition.</Text> : null}
        <Text style={styles.heading}>Ingredients</Text>
        {picking ? <Text style={styles.muted}>Uncheck anything you already have.</Text> : null}
        {checkQuantities && count ? <Text style={styles.note}>Amounts are for {count} {count === 1 ? 'serving' : 'servings'} in total.</Text> : null}
        {quantitiesIncomplete ? <View style={styles.allergens}><Text style={styles.allergenHeading}>Quantity needed</Text><Text style={styles.allergenText}>{missingQuantities.join('\n')}</Text><Text style={styles.allergenText}>This recipe is missing an amount. Review it in Edit recipe details or choose Change meal. Nutrition is unavailable until amounts are supplied.</Text></View> : null}
        {hasMetricCookingMeasures([...recipe.freshIngredients, ...recipe.instructions]) ? <Button label="Use cups & spoons" secondary disabled={busy || saving} onPress={() => void adapt({ type: 'measurements', system: 'us' }, 'Converted to U.S. measures. Volume equivalents are approximate; review the ingredients.', true)} /> : null}
        {recipe.freshIngredients.map((ingredient, index) => <View key={`${index}-${ingredient}`} style={styles.ingredient}>
          {picking ? <Pressable accessibilityRole="checkbox" accessibilityLabel={ingredient} accessibilityState={{ checked: !skipped.includes(index) }} onPress={() => setSkipped(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index])} style={styles.box}><View style={[styles.checkbox, !skipped.includes(index) && styles.checked]}><Text style={styles.check}>{skipped.includes(index) ? '' : '✓'}</Text></View></Pressable> : null}
          <View style={styles.grow}><Text style={styles.body}>{ingredient}</Text>{ingredientAdditives([ingredient]).length ? <Text style={styles.note}>Listed additive: {ingredientAdditives([ingredient]).map(item => item.name).join(', ')}</Text> : null}</View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${ingredient}`} disabled={busy || saving} onPress={() => { setMenu(ingredient); setDialog(null); setInput(''); }} style={styles.touch}><Text style={styles.symbol}>⋮</Text></Pressable>
        </View>)}
        {picking ? <><Button label={picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'item' : 'items'} to my list` : 'Nothing checked'} loading={adding} disabled={!picked.length || busy || saving} onPress={() => void addToList(picked)} /><Button label="Cancel" secondary disabled={adding} onPress={() => setPicking(false)} /></> : null}
        {message || history.length ? <View style={styles.undo}><Text accessibilityLiveRegion="polite" style={[styles.body, styles.grow]}>{message}</Text>{listed ? <Pressable accessibilityRole="button" accessibilityLabel="See my shopping list" disabled={busy || saving} onPress={() => router.push('/(tabs)/shopping')} style={styles.touch}><Text style={styles.link}>See list</Text></Pressable> : null}{history.length ? <Pressable accessibilityRole="button" accessibilityLabel="Undo last recipe change" disabled={busy || saving} onPress={undo} style={styles.touch}><Text style={styles.link}>Undo</Text></Pressable> : null}</View> : null}
      </Card>
      <Card><VoiceCommand context={{ screen: 'recipe', items: recipe.freshIngredients, picking }} example={picking ? 'I already have butter' : 'Make it for six'} disabled={busy || saving || adding} onBusyChange={setVoiceBusy} onCommand={onVoice} /></Card>
      <View accessibilityRole="summary" style={styles.allergens}>
        <Text style={styles.allergenHeading}>⚠ Recipe allergens</Text>
        {contains.length ? <><Text style={styles.allergenHeading}>This recipe contains:</Text>{contains.map((match, index) => <Text key={index} style={styles.allergenText}>{match.name} — {match.ingredient}</Text>)}</> : <Text style={styles.allergenText}>No explicit major-allergen names matched.</Text>}
        {possible.length ? <><Text style={styles.allergenHeading}>Check the label for:</Text>{possible.map((match, index) => <Text key={index} style={styles.allergenText}>{match.name} — {match.ingredient}</Text>)}</> : null}
        <Text style={styles.allergenText}>Based on ingredient names. Unlisted ingredients and cross-contact are unknown; check product labels.</Text>
      </View>
      <Card>
        <Text style={styles.heading}>Make it your way</Text><Text style={styles.note}>Updates ingredients, steps & nutrition.</Text>
        <View style={styles.row}><ScrollView horizontal ref={chipScroll} showsHorizontalScrollIndicator={false} onScroll={event => { chipOffset.current = event.nativeEvent.contentOffset.x; setChipEnd(event.nativeEvent.contentOffset.x + event.nativeEvent.layoutMeasurement.width >= event.nativeEvent.contentSize.width - 5); }} scrollEventThrottle={32} contentContainerStyle={styles.chips}>
          <Pressable accessibilityRole="button" accessibilityLabel="Apply my saved preferences to this recipe" disabled={busy || saving} onPress={() => void adapt({ type: 'preferences', oneRecipeDiet: '' }, 'Applied saved preferences')} style={styles.chip}><Text style={styles.link}>Saved preferences</Text></Pressable>
          {['Vegan', 'Vegetarian', 'Low-carb', 'Keto', 'Gluten-free', 'Dairy-free'].map(diet => <Pressable key={diet} accessibilityRole="button" accessibilityLabel={`Make recipe ${diet.toLowerCase()}`} disabled={busy || saving} onPress={() => void adapt({ type: 'preferences', oneRecipeDiet: diet }, `Made recipe ${diet.toLowerCase()}`)} style={styles.chip}><Text style={styles.link}>{diet}</Text></Pressable>)}
        </ScrollView><Pressable accessibilityRole="button" accessibilityLabel={chipEnd ? 'Show dietary options from the beginning' : 'Show more dietary options'} onPress={() => chipScroll.current?.scrollTo({ x: chipEnd ? 0 : chipOffset.current + 180, animated: true })} style={styles.touch}><Text style={styles.symbol}>›</Text></Pressable></View>
        {busy ? <><Text accessibilityLiveRegion="polite" style={styles.body}>Updating the complete recipe…</Text><Button label="Cancel change" secondary onPress={() => request.current?.abort()} /></> : null}
      </Card>
      <Card><Text style={styles.heading}>Cooking instructions</Text>{displayInstructionSteps(recipe.instructions).map((step, index) => <View key={`${index}-${step}`} style={styles.step}><Text style={styles.stepNumber}>{index + 1}</Text><Text style={[styles.body, styles.grow]}>{step}</Text></View>)}</Card>
      <Card>
        <View style={styles.row}><Text style={styles.heading}>Nutrition</Text>{key !== originalKey && currentNutrition.status === 'ready' ? <Text accessibilityLiveRegion="polite" style={styles.badge}>✓ Updated</Text> : null}</View>
        <Text style={styles.note}>Estimated per serving · based on these ingredients</Text>
        <Text style={styles.note}>These estimates do not copy nutrition values from a source or package label.</Text>
        {currentNutrition.status === 'pending' ? <Text accessibilityLiveRegion="polite" style={styles.body}>Updating nutrition…</Text> : null}
        <View style={styles.metrics}>{NUTRIENT_FIELDS.slice(0, 4).map(({ key: field, label, unit }) => <View key={field} style={styles.metric}><Text style={styles.metricNumber}>{currentNutrition.value?.[field] ?? '—'}</Text><Text style={styles.note}>{unit} {label === 'Calories' ? '' : label.toLowerCase()}</Text></View>)}</View>
        <Text style={styles.note}>Fiber: {currentNutrition.value?.fiber ?? '—'} g · Sugar: unavailable · Sodium: {currentNutrition.value?.sodium ?? '—'} mg</Text>
        <Text style={styles.note}>{currentNutrition.status === 'ready' ? key !== originalKey ? 'Recalculated for your current recipe.' : 'AI estimate from recipe quantities; brands and portions can vary.' : '— means unavailable. No sample values are used.'}</Text>
        {currentNutrition.status === 'failed' ? <><Text style={styles.body}>{quantitiesIncomplete ? 'Add the missing ingredient amounts in Edit recipe details before calculating nutrition.' : count ? 'Nutrition could not be calculated. You can retry or save without it.' : 'Set the serving count in Edit recipe details to calculate nutrition.'}</Text>{count && !quantitiesIncomplete ? <Button label="Retry nutrition" secondary onPress={() => { setNutrition({ key, value: null, status: 'pending' }); setAttempt(value => value + 1); }} /> : null}</> : null}
      </Card>
      <Card>
        <Text style={styles.heading}>Ingredients & additives</Text>
        {additives.map((item, index) => <View key={`${index}-${item.name}`} style={styles.detail}><Text style={styles.label}>{item.name}</Text><Text style={styles.body}>{item.category}</Text><Text style={styles.note}>From ingredient: {item.ingredient}</Text></View>)}
        {!additives.length ? <Text style={styles.body}>No listed additives matched in these ingredients. Packaged ingredients may contain others; check their labels.</Text> : null}
        {isPackage && originalIngredients ? <><Button label={showPackage ? 'Hide original package label' : 'View original package label'} secondary onPress={() => setShowPackage(value => !value)} />{showPackage ? <View style={styles.detail}><Text style={styles.label}>Original package — source for the homemade recipe</Text><Text style={styles.body}>{originalIngredients}</Text>{detectAdditives(originalIngredients).map(item => <Text key={item.name} style={styles.note}>{item.name} · {item.category} · From original package label</Text>)}<Text style={styles.note}>These label ingredients are not automatically ingredients in your homemade recipe.</Text>{packageNutrition && !packageNutrition.reviewRequired ? <><Text style={styles.label}>{packageNutrition.basisLabel} · {packageNutrition.sourceLabel}</Text>{NUTRIENT_FIELDS.map(({ key: field, label, unit }) => <Text key={field} style={styles.note}>{label}: {packageNutrition.values[field] ?? '—'} {unit}</Text>)}</> : null}</View> : null}</> : null}
      </Card>
      {isPackage && packageNutrition && onPackageNutritionChange ? <PackageNutritionReview value={packageNutrition} onChange={onPackageNutritionChange} /> : null}
      <Button label="Edit recipe details" secondary disabled={busy || saving} onPress={() => { setEditDraft(importDraft(recipe)); setEditError(null); setDialog('edit'); }} />
      {sourceRecipe ? <Card><Button label={showSource ? 'Hide imported source' : 'Review imported source'} secondary onPress={() => setShowSource(value => !value)} />{showSource ? <><Text style={styles.heading}>{sourceRecipe.title}</Text>{sourceRecipe.freshIngredients.map((line, index) => <Text key={`i-${index}`} style={styles.body}>{line}</Text>)}{sourceHasDirections(sourceRecipe.instructions) ? sourceRecipe.instructions.map((line, index) => <Text key={`s-${index}`} style={styles.body}>{index + 1}. {line}</Text>) : <Text style={styles.note}>No directions in source. Your added directions are kept in the recipe above.</Text>}</> : null}{sourceHasDirections(sourceRecipe.instructions) ? <Button label="Restore imported source" secondary disabled={busy || saving} onPress={() => replace(sourceRecipe, 'Restored imported source')} /> : null}</Card> : null}
      {extra}
    </ScrollView>
    <View style={[styles.footer, { paddingBottom: Math.max(8, insets.bottom) }]}>
      <Button label={saveLabel ?? (saved && !changed ? 'Saved in My recipes' : saved ? 'Save new copy' : 'Save recipe')} loading={saving} disabled={busy || (saved && !changed) || currentNutrition.status === 'pending'} onPress={() => void save()} />
      <Text style={styles.footerNote}>{currentNutrition.status === 'pending' ? 'Finishing nutrition…' : saveNote ?? (saved && !changed ? 'Change the recipe to save a new copy.' : saved ? 'Saves a new copy. Your original stays unchanged.' : 'Saves the recipe shown.')}</Text>
      <View style={styles.nav}>{([{ label: 'Menu', icon: '🏠', path: '/(tabs)' }, { label: 'Recipes', icon: '📖', path: '/(tabs)/library' }, { label: 'Meal Plans', icon: '📅', path: '/(tabs)/plans' }, { label: 'Shopping', icon: '🛒', path: '/(tabs)/shopping' }, { label: 'Account', icon: '👤', path: '/(tabs)/account' }] as const).map(item => <Pressable key={item.label} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: item.label === selectedTab }} disabled={busy || saving} onPress={() => navigate(item.path)} style={[styles.navItem, item.label === selectedTab && styles.navSelected]}><Text style={item.label === selectedTab ? styles.navTextOn : styles.navText}>{item.icon}</Text><Text numberOfLines={1} style={[item.label === selectedTab ? styles.navTextOn : styles.navText, { fontSize: 11 }]}>{item.label}</Text></Pressable>)}</View>
    </View>
    <Modal visible={Boolean(menu) || dialog === 'edit'} transparent animationType="fade" onRequestClose={() => { setMenu(null); setDialog(null); }}>
      <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.modal}><ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.heading}>{dialog === 'edit' ? 'Edit recipe details' : menu}</Text>
        {dialog === 'edit' && editDraft ? <><Text style={styles.note}>Review ingredients and instructions together. Nutrition and allergens refresh after you apply your edits.</Text>{(['title', 'ingredients', 'instructions', 'prepTime', 'cookTime', 'servings', 'dietaryTags'] as const).filter(field => !lockServings || field !== 'servings').map(field => <View key={field} style={{ gap: 6 }}><Text style={styles.label}>{{ title: 'Title', ingredients: 'Ingredients (one per line)', instructions: 'Instructions (one step per line)', prepTime: 'Prep time', cookTime: 'Cook time', servings: 'Servings', dietaryTags: 'Dietary tags (comma separated)' }[field]}</Text><Field accessibilityLabel={`Edit ${field}`} value={editDraft[field]} multiline={field === 'ingredients' || field === 'instructions'} style={field === 'ingredients' || field === 'instructions' ? { minHeight: 130, textAlignVertical: 'top' } : undefined} onChangeText={value => setEditDraft({ ...editDraft, [field]: value })} /></View>)}<InlineError message={editError} /><Button label="Apply edits" onPress={() => { try { const next = importSnapshot(editDraft); replace(next, 'Updated recipe details'); setDialog(null); } catch (value) { setEditError(value instanceof Error ? value.message : 'Check your recipe.'); } }} /></> : null}
        {!dialog ? <><Button label="Ingredient info" secondary onPress={() => setDialog('info')} /><Button label="Substitute" secondary onPress={() => setDialog('substitute')} /><Button label="Remove" secondary onPress={() => menu && void adapt({ type: 'remove', original: menu }, `Removed ${menu}`)} /><Button label="Add to shopping list" secondary onPress={() => menu && void addToList([menu])} /></> : null}
        {menu && (dialog === 'info' || dialog === 'substitute') ? <IngredientDetails key={menu + dialog} ingredient={menu} mode={dialog} onSelect={name => void adapt({ type: 'substitute', original: menu, substitute: name }, `Replaced ${menu}`)} /> : null}
        {dialog === 'info' ? <><Text style={styles.body}>Allergen matches: {selectedMatches.map(item => `${item.name}${item.possible ? ' (check label)' : ''}`).join(', ') || 'none identified from this ingredient name'}</Text>{selectedAdditives.map(item => <Text key={item.name} style={styles.body}>{item.name}: {item.category}. Source: {item.ingredient}</Text>)}<Text style={styles.note}>The recipe nutrition panel estimates the quantities used. Brand-specific nutrition and unlisted additives need the actual package label.</Text></> : null}
        {dialog === 'substitute' ? <><Field maxLength={500} accessibilityLabel="Replacement ingredient" placeholder="For example, unsweetened oat cream" value={input} onChangeText={setInput} multiline /><Text style={styles.note}>{input.length}/500</Text><Button label="Update recipe" disabled={!input.trim()} onPress={() => menu && void adapt({ type: 'substitute', original: menu, substitute: input.trim() }, `Replaced ${menu}`)} /></> : null}
        <Button label="Close" secondary onPress={() => { setMenu(null); setDialog(null); }} />
      </ScrollView></View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream }, content: { padding: 16, gap: 14, paddingBottom: 24 },
  top: { gap: 4 }, title: { color: colors.greenDark, fontSize: 29, fontWeight: '900' }, heading: { color: colors.greenDark, fontSize: 21, fontWeight: '800' },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 }, label: { color: colors.ink, fontSize: 16, fontWeight: '700' }, muted: { color: colors.muted, fontSize: 14 }, note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, servings: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.yellow, borderRadius: 14, padding: 6, paddingLeft: 14 }, step1: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenDark }, stepSymbol: { fontSize: 26, color: colors.white, fontWeight: '700' }, box: { minWidth: 44, minHeight: 48, justifyContent: 'center' }, checkbox: { width: 28, height: 28, borderRadius: 7, borderWidth: 2, borderColor: colors.green, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.green }, check: { color: colors.white, fontWeight: '900' }, count: { fontSize: 22, fontWeight: '700', color: colors.ink, minWidth: 24, textAlign: 'center' },
  touch: { minHeight: 48, minWidth: 48, padding: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E8F5EC' }, symbol: { fontSize: 26, color: colors.green, fontWeight: '700' }, grow: { flex: 1 },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.line },
  undo: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, backgroundColor: '#E8F5EC', borderRadius: 10 }, link: { color: colors.green, fontWeight: '700' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 6 }, stepNumber: { color: colors.green, fontSize: 17, fontWeight: '800', width: 28, textAlign: 'center', paddingTop: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexGrow: 1, minWidth: '40%', padding: 12, borderRadius: 10, backgroundColor: '#E8F5EC' }, metricNumber: { color: colors.greenDark, fontSize: 23, fontWeight: '800' }, badge: { color: colors.greenDark, backgroundColor: '#E8F5EC', padding: 6, borderRadius: 10, fontWeight: '700' },
  chased: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, junkTag: { backgroundColor: '#24140C', color: '#FFB199', borderRadius: 9, overflow: 'hidden', paddingVertical: 8, paddingHorizontal: 12, fontSize: 16, fontWeight: '800', textDecorationLine: 'line-through' },
  detail: { gap: 6, borderLeftWidth: 2, borderColor: colors.line, paddingLeft: 12 },
  allergens: { backgroundColor: '#FFF4D6', borderWidth: 1, borderColor: '#D89C36', borderRadius: 14, padding: 16, gap: 8 }, allergenHeading: { color: '#75450B', fontSize: 17, fontWeight: '800' }, allergenText: { color: '#75450B', lineHeight: 21 },
  chips: { gap: 8, alignItems: 'center' }, chip: { minHeight: 48, borderWidth: 1, borderColor: colors.green, borderRadius: 24, paddingHorizontal: 16, justifyContent: 'center' },
  footer: { backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 10, gap: 6 }, footerNote: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  nav: { flexDirection: 'row', gap: 6, backgroundColor: colors.greenDark, borderRadius: 14, padding: 4 }, navItem: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 12 }, navSelected: { backgroundColor: colors.yellow }, navText: { color: colors.white, fontWeight: '700' }, navTextOn: { color: colors.brown, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: '#0006', padding: 24, justifyContent: 'center' }, modal: { maxHeight: '85%', backgroundColor: colors.white, borderRadius: 20 }, modalContent: { padding: 20, gap: 14 },
});
