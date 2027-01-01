// Shows repeats of one ingredient as one line. Stored items are not changed, and
// amounts are combined only when the unit and the name match exactly.
export type GroupableItem = { id: string; ingredient: string; quantity?: string | null; unit?: string | null; checked: boolean; recipeTitle?: string | null };
export type ShoppingGroup = { key: string; ids: string[]; label: string; sources: string[]; checked: boolean };

const fractions: Record<string, number> = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const units: Record<string, [string, string]> = {};
for (const [names, one, many] of [
  ['cup cups', 'cup', 'cups'], ['tablespoon tablespoons tbsp', 'tablespoon', 'tablespoons'], ['teaspoon teaspoons tsp', 'teaspoon', 'teaspoons'],
  ['ounce ounces oz', 'oz', 'oz'], ['pound pounds lb lbs', 'pound', 'pounds'], ['gram grams g', 'g', 'g'], ['kilogram kilograms kg', 'kg', 'kg'],
  ['milliliter milliliters ml', 'ml', 'ml'], ['liter liters l', 'liter', 'liters'],
]) for (const name of names.split(' ')) units[name] = [one, many];

export function parseShoppingLine(line: string) {
  const text = line.trim().replace(/\s+/g, ' ');
  const match = text.match(/^(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:\.\d+)?)?\s?([½⅓⅔¼¾⅛⅜⅝⅞])|(\d+(?:\.\d+)?))(?=\s|[a-z])\s*(.+)$/i);
  if (!match || /^(?:[-–(]|to\s+\d|or\s+\d)/i.test(match[9])) return null;
  const amount = match[1] ? Number(match[1]) + Number(match[2]) / Number(match[3]) : match[4] ? Number(match[4]) / Number(match[5])
    : match[7] ? Number(match[6] || 0) + fractions[match[7]] : Number(match[8]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const [first, ...rest] = match[9].split(' ');
  const unit = units[first.toLowerCase().replace(/\.$/, '')];
  return unit && rest.length ? { amount, unit, name: rest.join(' ') } : { amount, unit: null, name: match[9] };
}

export function formatAmount(value: number) {
  const whole = Math.floor(value + 0.001);
  const rest = value - whole;
  if (rest < 0.01) return String(whole);
  const near = Object.entries(fractions).find(([, fraction]) => Math.abs(fraction - rest) < 0.01);
  return near ? `${whole || ''}${near[0]}` : String(Math.round(value * 100) / 100);
}

export function groupShoppingItems(items: GroupableItem[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingGroup & { total: number; parsed: ReturnType<typeof parseShoppingLine> }>();
  for (const item of items) {
    const line = [item.quantity, item.unit, item.ingredient].filter(Boolean).join(' ');
    const parsed = parseShoppingLine(line);
    const key = JSON.stringify([item.checked, parsed?.unit?.[0] ?? (parsed ? '#' : ''), (parsed?.name ?? line).toLowerCase()]);
    const current = groups.get(key);
    if (!current) { groups.set(key, { key, ids: [item.id], label: line, sources: item.recipeTitle ? [item.recipeTitle] : [], checked: item.checked, total: parsed?.amount ?? 0, parsed }); continue; }
    current.ids.push(item.id);
    if (item.recipeTitle && !current.sources.includes(item.recipeTitle)) current.sources.push(item.recipeTitle);
    if (current.parsed && parsed) {
      current.total += parsed.amount;
      current.label = [formatAmount(current.total), current.parsed.unit?.[current.total > 1 ? 1 : 0], current.parsed.name].filter(Boolean).join(' ');
    }
  }
  return [...groups.values()].map(({ key, ids, label, sources, checked }) => ({ key, ids, label, sources, checked })).sort((a, b) => Number(a.checked) - Number(b.checked));
}
