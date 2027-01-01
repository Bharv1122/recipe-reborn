'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy, ExternalLink, Package, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatItemsForInstacart } from '@/lib/instacart-list';
import { VoiceCommand } from '@/components/voice-command';
import { groupShoppingItems, type ShoppingGroup } from '@/shared/shopping-groups';
import type { VoiceCommand as Command } from '@/shared/voice-commands';

interface ShoppingListItem {
  id: string;
  ingredient: string;
  quantity?: string;
  unit?: string;
  category?: string;
  checked: boolean;
  recipeTitle?: string;
}

interface ShoppingList {
  id: string;
  name: string;
  notes: string | null;
  items: ShoppingListItem[];
}

interface ShoppingListViewProps {
  list: ShoppingList;
  onUpdate: () => void;
}

export function ShoppingListView({ list, onUpdate }: ShoppingListViewProps) {
  const [newItemName, setNewItemName] = useState('');
  const [adding, setAdding] = useState(false);

  const [busy, setBusy] = useState(false);
  const groups = groupShoppingItems(list.items);
  const checkedCount = list.items.filter((item) => item.checked).length;
  const progress = list.items.length > 0 ? Math.round((checkedCount / list.items.length) * 100) : 0;
  const instacartText = formatItemsForInstacart(list.items);

  const handleCopyForInstacart = async () => {
    if (!instacartText) return;

    try {
      await navigator.clipboard.writeText(instacartText);
      toast.success('List copied. In Instacart Shopping List, tap Paste items.');
    } catch (error) {
      console.error('Error copying shopping list:', error);
      toast.error('Could not copy the list. Please copy the items manually.');
    }
  };

  const send = async (path: string, init: RequestInit) => {
    const response = await fetch(`/api/shopping-lists/${list.id}/items${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
    if (!response.ok) throw new Error('Your shopping list could not be updated. Please try again.');
  };
  // One line can stand for the same ingredient from several recipes.
  const change = async (work: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      if (done) toast.success(done);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Your shopping list could not be updated.');
    } finally {
      setBusy(false);
      onUpdate();
    }
  };
  const toggle = (group: ShoppingGroup, checked: boolean) =>
    void change(() => Promise.all(group.ids.map((id) => send(`/${id}`, { method: 'PATCH', body: JSON.stringify({ checked }) }))));
  const remove = (group: ShoppingGroup) =>
    void change(() => Promise.all(group.ids.map((id) => send(`/${id}`, { method: 'DELETE' }))), `Removed ${group.label}`);
  const addItems = async (ingredients: string[]) => {
    setAdding(true);
    await change(async () => { await send('', { method: 'POST', body: JSON.stringify({ ingredients }) }); setNewItemName(''); }, `Added ${ingredients.join(', ')}`);
    setAdding(false);
  };
  const handleAddItem = () => {
    const names = newItemName.split(',').map((name) => name.trim()).filter(Boolean);
    if (names.length) void addItems(names);
  };
  const clearBought = () => {
    if (!window.confirm(`Clear ${checkedCount} bought item${checkedCount === 1 ? '' : 's'} from ${list.name}? This cannot be undone.`)) return false;
    void change(() => send('', { method: 'DELETE' }), 'Bought items cleared');
    return true;
  };
  const onCommand = (command: Command): string | null => {
    if (busy) return 'Still working on the last change. Please try again.';
    switch (command.type) {
      case 'add-new': void addItems(command.items); return `Adding ${command.items.join(', ')}…`;
      case 'check': toggle(groups[command.index], command.checked); return `${command.checked ? 'Checked off' : 'Unchecked'} ${groups[command.index].label}.`;
      case 'clear': if (!checkedCount) return 'Nothing is checked off yet.'; return clearBought() ? 'Clearing bought items…' : 'Okay, nothing was cleared.';
      default: return null;
    }
  };

  return (
    <Card className="rounded-2xl border-[#dde5df] shadow-none">
      <CardHeader className="pb-3">
        <div className="flex min-w-0 items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <CardTitle className="break-words text-2xl [overflow-wrap:anywhere]">{list.name}</CardTitle>
            {list.notes && (
              <p className="text-sm text-muted-foreground mt-1">{list.notes}</p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <div className="text-2xl font-bold text-[#04432e]">{progress}%</div>
            <div className="text-xs text-muted-foreground">
              {checkedCount} of {list.items.length} bought
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {groups.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <Package className="mx-auto mb-4 h-12 w-12 opacity-50" />
            <p>Nothing here yet</p>
            <p className="mt-1 text-sm">Add items here, or tap “Add to shopping list” on any recipe.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-200">
            {groups.map((group) => (
              <li key={group.key} className="flex items-center gap-3 py-1">
                <label className="flex min-h-[56px] min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={group.checked} disabled={busy} onChange={(event) => toggle(group, event.target.checked)} className="h-7 w-7 shrink-0 accent-[#0b6b3a]" />
                  <span className="min-w-0 break-words">
                    <span className={group.checked ? 'text-lg text-gray-500 line-through' : 'text-lg text-gray-900'}>{group.label}</span>
                    {group.sources.length > 0 && <span className="block text-sm text-gray-600">{group.sources.join(' + ')}</span>}
                  </span>
                </label>
                <Button variant="ghost" size="icon" aria-label={`Remove ${group.label}`} disabled={busy} className="h-11 w-11 shrink-0 text-gray-600 hover:text-red-700" onClick={() => remove(group)}>
                  <Trash2 className="h-5 w-5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {checkedCount > 0 && <Button type="button" variant="outline" disabled={busy} onClick={clearBought} className="min-h-[48px] w-full rounded-[14px] border-2 border-[#04432e] text-lg font-bold text-[#04432e]">Clear bought items</Button>}
        {/* Add New Item */}
        <div className="grid gap-2 rounded-2xl border border-[#dde5df] p-4">
          <Input
            placeholder="Milk, eggs, bread"
            aria-label="Add something else"
            className="h-[52px] rounded-xl border-2 border-[#04432e] bg-white text-lg"
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddItem()}
            disabled={adding}
          />
          <Button
            onClick={handleAddItem}
            className="min-h-[52px] rounded-[14px] bg-[#04432e] text-lg font-bold text-white hover:bg-[#066344]"
            disabled={!newItemName.trim() || adding || busy}
          >
            Add something else
          </Button>
        </div>
        <VoiceCommand context={{ screen: 'shopping', items: groups.map((group) => group.label) }} example="Add milk" onCommand={onCommand} />
        {list.items.length > 0 && (
          <section aria-labelledby="instacart-handoff-title" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h3 id="instacart-handoff-title" className="font-semibold text-emerald-950">
              Continue in your Instacart app
            </h3>
            <p className="mt-1 text-sm text-emerald-900">
              Copy the unchecked items, open Instacart, then go to Shopping List and tap <strong>Paste items</strong>.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                onClick={handleCopyForInstacart}
                disabled={!instacartText}
                className="min-h-[44px] bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                Copy for Instacart
              </Button>
              <Button asChild type="button" variant="outline" className="min-h-[44px] border-emerald-700 text-emerald-900">
                <a href="https://www.instacart.com/store" target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
                  Open Instacart
                </a>
              </Button>
            </div>
            <p className="mt-2 text-xs text-emerald-800">
              Recipe Reborn copies text only. You choose products, retailer, checkout, and delivery in Instacart. Alcohol availability varies; purchasers must be 21+ and show valid ID.
            </p>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
