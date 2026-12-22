import { detectAdditives } from './additives';

// A recipe made from a label must not put back what that label was flagged for.
// detectAdditives() reads package wording; these patterns add the names the same
// thing goes by in a home recipe ("Accent seasoning", "food coloring", "pepperoni").
const CURED_MEAT = /\b(pepperoni|salami|bacon|ham|prosciutto|pancetta|bologna|mortadella|chorizo|pastrami|corned beef|hot dogs?|frankfurters?|wieners?|deli meats?|lunch ?meats?|cold cuts|jerky|cured (?:meat|pork|beef|sausage))\b/gi;
const FOOD_COLORING = /\bfood colou?r(?:ing|s)?\b/gi;
const HOME_NAMES: Record<string, RegExp> = {
  MSG: /\b(glutamate|ajinomoto|aji-no-moto|accent (?:seasoning|flavor enhancer))\b/gi,
  'Sodium nitrite': CURED_MEAT,
  'Sodium nitrate': CURED_MEAT,
  'Sodium erythorbate': CURED_MEAT,
  'High-fructose corn syrup': /\bcorn syrup\b/gi,
  'Red 40': FOOD_COLORING,
  'Yellow 5': FOOD_COLORING,
  'Yellow 6': FOOD_COLORING,
  'Blue 1': FOOD_COLORING,
  'Blue 2': FOOD_COLORING,
  'Artificial color': FOOD_COLORING,
};
const CURING = new Set(['Sodium nitrite', 'Sodium nitrate', 'Sodium erythorbate']);

// "no MSG", "MSG-free", "instead of pepperoni": naming it is not adding it.
const NEGATED_BEFORE = /(?:\b(?:no|not|non|without|zero|free of|free from|instead of|in place of|rather than|replaces?|replacing|avoid(?:s|ing)?|skip(?:s|ping)?|omit(?:s|ting)?|never|plant-based|vegan)|\bno added)[\s-]+(?:(?:any|the|added|store-bought|packaged|artificial)\s+)*$/i;
const NEGATED_AFTER = /^\s*-?\s*free\b/i;
// Fresh cuts and home-seasoned versions are what we want in place of cured meat.
const NOT_CURED_BEFORE = /\b(?:uncured|nitrite-free|nitrate-free|fresh|homemade|home-made|from-scratch)\s+(?:[\w-]+\s+){0,2}$/i;
const NOT_CURED_AFTER = /^(?:[- ](?:style|spiced?|seasoned|seasoning|flavou?red|inspired)\b|\s+(?:buns?|rolls?)\b|\s+hocks?\b|burger)/i;

function isAdded(line: string, start: number, end: number, cured: boolean) {
  const before = line.slice(0, start);
  const after = line.slice(end);
  if (!cured && /\b(?:all-)?natural\s+$/i.test(before)) return false; // natural food coloring
  if (NEGATED_BEFORE.test(before) || NEGATED_AFTER.test(after)) return false;
  return !(cured && (NOT_CURED_BEFORE.test(before) || NOT_CURED_AFTER.test(after)));
}

type RecipeText = { freshIngredients: string[]; instructions: string[] };

/** Names of the label's flagged additives that the recipe adds back. Empty means clean. */
export function additivesAddedBack(label: string, recipe: RecipeText, allowedText = ''): string[] {
  const allowed = new Set(detectAdditives(allowedText).map((item) => item.name));
  const flagged = detectAdditives(label).map((item) => item.name).filter((name) => !allowed.has(name));
  if (flagged.length === 0) return [];
  const lines = [...recipe.freshIngredients, ...recipe.instructions];
  const found = new Set<string>();
  for (const name of flagged) {
    const cured = CURING.has(name);
    for (const [index, line] of lines.entries()) {
      // Steps may say "top with the pepperoni" about a home-seasoned one, so
      // cured meats are judged by what the ingredient list says to buy.
      const pattern = cured && index >= recipe.freshIngredients.length ? undefined : HOME_NAMES[name];
      for (const match of pattern ? line.matchAll(pattern) : []) {
        const start = match.index ?? 0;
        if (isAdded(line, start, start + match[0].length, cured)) found.add(name);
      }
      // Drop negated phrases first so "without MSG" does not count as MSG.
      const positive = line
        .replace(/\b(?:no|without|instead of|in place of|rather than|not|avoid|skip|omit|never use)\s+(?:any\s+|added\s+)*[^,.;()]*/gi, ' ')
        .replace(/\b[\w-]+[- ]free\b/gi, ' ');
      if (detectAdditives(positive).some((item) => item.name === name)) found.add(name);
    }
  }
  return [...found];
}

/** Tells the model up front, so most recipes pass the check on the first try. */
export function additivePromptRule(label: string, allowedText = ''): string {
  const allowed = new Set(detectAdditives(allowedText).map((item) => item.name));
  const names = detectAdditives(label).map((item) => item.name).filter((name) => !allowed.has(name));
  if (names.length === 0) return '';
  const extra = [
    names.includes('MSG') ? 'MSG includes monosodium glutamate, Accent and Ajinomoto.' : '',
    names.some((name) => CURING.has(name))
      ? 'Store-bought cured meats (pepperoni, salami, bacon, ham, hot dogs, deli meat) contain these curing agents: use fresh ground or sliced meat seasoned with herbs and spices instead.'
      : '',
    names.some((name) => HOME_NAMES[name] === FOOD_COLORING) ? 'Do not use bottled food coloring.' : '',
  ].filter(Boolean).join(' ');
  return `\n\nFLAGGED ADDITIVES: The user is avoiding these items from the label: ${names.join(', ')}. NEVER put any of them, under any name, in the ingredients or instructions, even as optional. ${extra}`.trimEnd();
}
