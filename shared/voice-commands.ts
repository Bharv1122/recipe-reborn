// Turns a spoken sentence into one action. Anything unclear is reported back
// instead of guessed, because recipe changes can affect allergens.
export type VoiceDestination = 'menu' | 'recipes' | 'plans' | 'shopping' | 'account' | 'scan';
export type VoiceCommand =
  | { type: 'go'; to: VoiceDestination }
  | { type: 'servings'; count: number }
  | { type: 'servings-step'; by: 1 | -1 }
  | { type: 'pick' } | { type: 'confirm' } | { type: 'cancel' } | { type: 'undo' } | { type: 'save' } | { type: 'clear' }
  | { type: 'add'; index: number } | { type: 'add-new'; items: string[] }
  | { type: 'remove'; index: number } | { type: 'info'; index: number }
  | { type: 'substitute'; index: number; substitute: string }
  | { type: 'check'; index: number; checked: boolean }
  | { type: 'diet'; diet: string }
  | { type: 'ambiguous'; matches: number[] }
  | { type: 'unknown' };
export type VoiceContext = { screen: 'menu' | 'recipe' | 'shopping'; items?: string[]; picking?: boolean };

const numberWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const number = `(\\d{1,3}|${numberWords.slice(1).join('|')})`;
const toNumber = (value: string) => /^\d/.test(value) ? Number(value) : numberWords.indexOf(value);
const filler = new Set(['the', 'a', 'an', 'some', 'my', 'of', 'to', 'please', 'taste', 'cup', 'cups', 'tablespoon', 'tablespoons', 'teaspoon', 'teaspoons', 'tbsp', 'tsp', 'oz', 'ounce', 'ounces', 'pound', 'pounds', 'lb', 'lbs', 'g', 'grams', 'ml', 'and', 'or', 'for']);
const stem = (word: string) => word.replace(/(oes)$/, 'o').replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
const words = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(word => word.length > 1 && !filler.has(word)).map(stem);

export function matchSpokenItem(spoken: string, items: string[]): number[] {
  const wanted = words(spoken);
  if (!wanted.length) return [];
  const all = items.flatMap((item, index) => { const has = words(item); return wanted.every(word => has.includes(word)) ? [{ index, extra: new Set(has).size - new Set(wanted).size }] : []; });
  const exact = all.filter(match => match.extra <= 0);
  return (exact.length ? exact : all).map(match => match.index);
}

const diets = ['gluten-free', 'dairy-free', 'low-carb', 'vegetarian', 'vegan', 'keto'];
const destinations: [RegExp, VoiceDestination][] = [
  [/^(?:shopping|shopping lists?|grocery list|groceries|list)$/, 'shopping'], [/^(?:recipes|saved recipes)$/, 'recipes'],
  [/^(?:meal plans?|meal planner|plans?)$/, 'plans'], [/^(?:account|settings)$/, 'account'], [/^(?:menu|home|home page|main menu)$/, 'menu'],
  [/^(?:scan|scanner|package|barcode|package scanner)$/, 'scan'],
];

export function parseVoiceCommand(spoken: string, { screen, items = [], picking = false }: VoiceContext): VoiceCommand {
  const text = spoken.toLowerCase().replace(/[’]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:ok|okay|hey|um|uh|so|can you|could you|would you|please|i want to|i'd like to|let's)[, ]+)+/, '').replace(/[, ]+(?:please|thanks|thank you)$/, '');
  const found = (target: string, make: (index: number) => VoiceCommand): VoiceCommand => {
    const matches = matchSpokenItem(target, items);
    return matches.length === 1 ? make(matches[0]) : matches.length ? { type: 'ambiguous', matches } : { type: 'unknown' };
  };
  let match: RegExpMatchArray | null;

  if (/^(?:undo|undo (?:that|it|the last change)|go back one|put (?:it|that) back)$/.test(text)) return { type: 'undo' };
  if ((match = text.match(/^(?:go to|open|show(?: me)?|take me to|see)\s+(?:the |my )?(.+)$/))) {
    const place = match[1];
    const to = destinations.find(([pattern]) => pattern.test(place));
    if (to) return { type: 'go', to: to[1] };
  }
  if (/^scan(?: (?:a|the|this) )?(?:package|barcode|label)?$/.test(text)) return { type: 'go', to: 'scan' };

  if (screen === 'recipe') {
    if (picking && /^(?:add (?:them|those|these|it|them all|the rest)(?: to (?:my|the) (?:shopping )?list)?|done|yes|that's it)$/.test(text)) return { type: 'confirm' };
    if (picking && /^(?:cancel|never ?mind|stop)$/.test(text)) return { type: 'cancel' };
    if (/^save(?: (?:it|this|the|my))?(?: recipe)?$/.test(text)) return { type: 'save' };
    if (/^(?:more|one more|add a|increase)(?: the)? servings?$/.test(text)) return { type: 'servings-step', by: 1 };
    if (/^(?:fewer|less|one less|one fewer|decrease|reduce)(?: the)? servings?$/.test(text)) return { type: 'servings-step', by: -1 };
    match = text.match(new RegExp(`^(?:(?:change|set|make|put)\\s+)?(?:the\\s+|it\\s+|this\\s+)?(?:servings?|serving size)\\s*(?:to|at|for)?\\s*${number}$`))
      ?? text.match(new RegExp(`^(?:make|change|set|scale)\\s+(?:it|this|the recipe|this recipe)\\s+(?:for|to|to serve|serve)\\s+${number}(?:\\s+(?:people|servings?|persons?|of us))?$`))
      ?? text.match(new RegExp(`^(?:serves?|make)?\\s*${number}\\s+servings?$`));
    if (match) { const count = toNumber(match[1]); return count >= 1 && count <= 100 ? { type: 'servings', count } : { type: 'unknown' }; }
    if ((match = text.match(/^(?:make (?:it|this|the recipe|this recipe)|turn (?:it|this) into)\s+(?:a\s+)?(.+?)(?:\s+recipe)?$/))) {
      const wanted = match[1].replace(/\s+/g, '-');
      const diet = diets.find(name => name === wanted);
      if (diet) return { type: 'diet', diet: diet[0].toUpperCase() + diet.slice(1) };
    }
    if ((match = text.match(/^(?:substitute|swap(?: out)?|replace|change|trade)\s+(.+?)\s+(?:with|for|to)\s+(.+)$/))) {
      const substitute = match[2].replace(/^(?:the|some) /, '');
      return found(match[1], index => ({ type: 'substitute', index, substitute }));
    }
    if ((match = text.match(/^use\s+(.+?)\s+instead of\s+(.+)$/))) { const substitute = match[1]; return found(match[2], index => ({ type: 'substitute', index, substitute })); }
  }
  // An unchecked item is one the cook already has; on the list it means bought.
  if (screen === 'shopping' || picking) {
    if (screen === 'shopping' && /^(?:clear|remove|delete)(?: all)?(?: the| my)? (?:bought|checked|done|finished)(?: items?| things?| stuff)?$/.test(text)) return { type: 'clear' };
    if ((match = text.match(/^(?:uncheck|untick|deselect)\s+(.+)$/))) return found(match[1], index => ({ type: 'check', index, checked: false }));
    if ((match = text.match(/^(?:check off|check|tick off|tick|select)\s+(.+?)(?: off)?$/))) return found(match[1], index => ({ type: 'check', index, checked: true }));
    if ((match = text.match(/^(?:i (?:already )?(?:have|got)|i've (?:already )?got|got|bought|i bought|i already have)\s+(.+?)(?: already)?$/))) return found(match[1], index => ({ type: 'check', index, checked: screen === 'shopping' }));
  }
  if ((match = text.match(/^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:the |my )?(?:shopping |grocery )?list$/)) || (screen === 'shopping' && (match = text.match(/^(?:add|i need|we need|get|buy)\s+(.+)$/)))) {
    const target = match[1];
    if (screen === 'recipe') {
      if (/^(?:everything|all|it all|all of it|all the ingredients|the ingredients|ingredients|this|this recipe|the recipe|it)$/.test(target)) return { type: 'pick' };
      const matches = matchSpokenItem(target, items);
      if (matches.length === 1) return { type: 'add', index: matches[0] };
      if (matches.length) return { type: 'ambiguous', matches };
    }
    // Off the recipe screen, "everything" has nothing to refer to.
    if (/^(?:everything|all|it all|it|this|that|them|these|those|all of it|(?:all )?the ingredients|this recipe|the recipe)$/.test(target)) return { type: 'unknown' };
    // "Mac and cheese" is one item, so only commas or "and" after a comma split.
    const additions = target.split(/\s*,\s*(?:and\s+)?/).map(item => item.replace(/^(?:some|a|the)\s+/, '').trim()).filter(Boolean);
    return additions.length ? { type: 'add-new', items: additions } : { type: 'unknown' };
  }
  if (screen === 'recipe' && /^(?:add (?:it |this |everything )?to (?:the |my )?(?:shopping )?list|shop(?: for)?(?: this)?)$/.test(text)) return { type: 'pick' };
  if (screen === 'recipe') {
    if ((match = text.match(/^(?:remove|delete|take out|leave out|skip)\s+(.+?)(?: from (?:the|this) recipe)?$/))) return found(match[1], index => ({ type: 'remove', index }));
    if ((match = text.match(/^(?:what is|what's|tell me about|info on|info about|ingredient info for|ingredient info on)\s+(.+)$/))) return found(match[1], index => ({ type: 'info', index }));
  }
  return { type: 'unknown' };
}
