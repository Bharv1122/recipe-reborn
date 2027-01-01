// Browser helper: puts ingredients on the list being filled this week.
const CHOSEN_KEY = 'recipe-reborn-shopping-list';

export function chooseShoppingList(id: string) {
  try { window.localStorage.setItem(CHOSEN_KEY, id); } catch { /* Private mode: the first list is used. */ }
}

export function chosenShoppingList<T extends { id: string }>(lists: T[]): T | undefined {
  let chosen: string | null = null;
  try { chosen = window.localStorage.getItem(CHOSEN_KEY); } catch { /* Private mode: the first list is used. */ }
  return lists.find((list) => list.id === chosen) ?? lists[0];
}

async function request(path: string, body?: unknown) {
  const response = await fetch(path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Your shopping list could not be updated. Please try again.');
  return data;
}

export async function addToShoppingList(ingredients: string[], recipeTitle?: string): Promise<{ id: string; name: string }> {
  const lists = await request('/api/shopping-lists');
  const list = chosenShoppingList<{ id: string; name: string }>(Array.isArray(lists) ? lists : [])
    ?? await request('/api/shopping-lists', { name: 'My list' });
  await request(`/api/shopping-lists/${encodeURIComponent(list.id)}/items`, {
    ingredients, ...(recipeTitle ? { recipeTitle: recipeTitle.slice(0, 200) } : {}),
  });
  return list;
}
