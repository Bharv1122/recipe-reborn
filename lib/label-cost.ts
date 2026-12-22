import crypto from 'crypto';
import { unstable_cache } from 'next/cache';

// AI cost estimates vary from run to run, so the same label used to show one
// price on the homepage and another in the generator. The first estimate for a
// label is kept and shown everywhere until it expires.
const THIRTY_DAYS = 30 * 24 * 60 * 60;

type Costs = { estimatedCostPerServing?: number; storeBoughtCost?: number };
export type LabelCosts = { estimatedCostPerServing: number; storeBoughtCost: number };

export function labelCostKey(label: string): string {
  const normalized = label
    .slice(0, 2000)
    .toLowerCase()
    .replace(/^\s*ingredients?\s*:/, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function usable(costs: Costs): LabelCosts | null {
  const { estimatedCostPerServing: fresh, storeBoughtCost: packaged } = costs;
  if (typeof fresh !== 'number' || typeof packaged !== 'number') return null;
  if (!(fresh > 0 && fresh <= 100 && packaged > 0 && packaged <= 100)) return null;
  return { estimatedCostPerServing: Math.round(fresh * 100) / 100, storeBoughtCost: Math.round(packaged * 100) / 100 };
}

/** The remembered costs for this label, or this recipe's own (now remembered). Null if it has none. */
export async function stableLabelCosts(label: string, recipe: Costs): Promise<LabelCosts | null> {
  const own = usable(recipe);
  if (!own) return null;
  const remember = async () => own;
  // Next builds its cache key from the callback's source text, which can differ
  // between route bundles. A fixed string lets both routes share one entry.
  remember.toString = () => 'label-cost-v1';
  try {
    return await unstable_cache(remember, ['label-cost', labelCostKey(label)], { revalidate: THIRTY_DAYS })();
  } catch {
    return own; // Cache trouble must never cost someone their recipe.
  }
}
