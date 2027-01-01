import { apiRequest } from '@/services/api';
import type { ShoppingList } from '@/types';

let chosenListId: string | null = null;
export function chooseShoppingList(id: string | null) { chosenListId = id; }
export function chosenShoppingList(lists: ShoppingList[]) { return lists.find(list => list.id === chosenListId) || lists[0]; }

// Adds to the list being filled this week, or starts one the first time.
export async function addToShoppingList(ingredients: string[], recipeTitle?: string): Promise<ShoppingList> {
  const lists = await apiRequest<ShoppingList[]>('/api/mobile/shopping-lists');
  const list = chosenShoppingList(lists) || await apiRequest<ShoppingList>('/api/mobile/shopping-lists', { method: 'POST', body: JSON.stringify({ name: 'My list' }) });
  await apiRequest(`/api/mobile/shopping-lists/${encodeURIComponent(list.id)}/items`, { method: 'POST', body: JSON.stringify({ ingredients, ...(recipeTitle ? { recipeTitle: recipeTitle.slice(0, 200) } : {}) }) });
  return list;
}
