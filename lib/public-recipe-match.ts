// Points a label, product name or recipe title at our free hand-checked page.
// Kept apart from public-recipes.ts so browsers don't download every recipe.
// Deliberately strict: no link is better than a link to the wrong food.
const MATCHES: Array<{ slug: string; name: string; test: RegExp }> = [
  { slug: 'homemade-taco-seasoning', name: 'taco seasoning', test: /\btaco seasoning\b/i },
  { slug: 'homemade-ranch-dressing', name: 'ranch dressing', test: /\branch (?:dressing|dip)\b/i },
  { slug: 'homemade-mac-and-cheese', name: 'mac and cheese', test: /\bmac(?:aroni)?\s*(?:and|&|'?n'?)\s*cheese\b|\bmacaroni cheese\b|^(?=[\s\S]*\bmacaroni\b)(?=[\s\S]*\b(?:cheese|whey)\b)/i },
  { slug: 'homemade-cream-of-mushroom-soup', name: 'cream of mushroom soup', test: /\bcream of mushroom\b/i },
  { slug: 'homemade-pancake-mix', name: 'pancake mix', test: /\bpancakes?\b/i },
  { slug: 'homemade-bbq-sauce', name: 'BBQ sauce', test: /\b(?:bbq|barbecue|barbeque) sauce\b/i },
  { slug: 'homemade-chicken-nuggets', name: 'chicken nuggets', test: /\bchicken nuggets?\b/i },
  { slug: 'homemade-italian-dressing', name: 'Italian dressing', test: /\bitalian (?:salad )?dressing\b/i },
  { slug: 'homemade-onion-soup-mix', name: 'onion soup mix', test: /\bonion soup\b/i },
  { slug: 'homemade-granola-bars', name: 'granola bars', test: /\bgranola bars?\b/i },
  { slug: 'homemade-coffee-creamer', name: 'coffee creamer', test: /\bcoffee creamer\b/i },
  { slug: 'homemade-ramen-seasoning', name: 'ramen seasoning', test: /\bramen\b/i },
];

export function matchPublicRecipe(...texts: Array<string | null | undefined>) {
  for (const text of texts) {
    const match = text ? MATCHES.find((entry) => entry.test.test(text)) : undefined;
    if (match) return { href: `/homemade/${match.slug}`, name: match.name };
  }
  return null;
}
