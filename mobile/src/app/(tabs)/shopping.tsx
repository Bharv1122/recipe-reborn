import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Network from 'expo-network';
import { useSQLiteContext } from 'expo-sqlite';
import { fetchAndCacheShoppingLists, flushShoppingToggleQueue, queueShoppingToggle, readCachedShoppingLists } from '@/services/shopping-cache';
import { apiRequest } from '@/services/api';
import { parseShoppingItems } from '@/services/shopping-input';
import { addToShoppingList, chooseShoppingList, chosenShoppingList } from '@/services/shopping-add';
import { VoiceCommand } from '@/components/voice-command';
import { groupShoppingItems } from '../../../../shared/shopping-groups';
import type { VoiceCommand as Command } from '../../../../shared/voice-commands';
import type { ShoppingList } from '@/types';
import { Button, Card, Field, InlineError, Screen } from '@/components/ui';
import { colors } from '@/theme';

export default function ShoppingScreen() {
  const db = useSQLiteContext();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [newItem, setNewItem] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [choosingList, setChoosingList] = useState(false);
  const [creatingList, setCreatingList] = useState(false);
  const [notice, setNotice] = useState('');
  const selectedList = lists.find((list) => list.id === selectedListId) || chosenShoppingList(lists);
  const groups = groupShoppingItems(selectedList?.items ?? []);
  const draftItems = parseShoppingItems(newItem);

  const refresh = useCallback(async () => {
    setRefreshing(true); setError(null);
    try {
      const cached = await readCachedShoppingLists(db);
      if (cached.length) setLists(cached);
      const network = await Network.getNetworkStateAsync();
      const connected = network.isConnected !== false && network.isInternetReachable !== false;
      setOffline(!connected);
      if (connected) {
        await flushShoppingToggleQueue(db);
        setLists(await fetchAndCacheShoppingLists(db));
      }
    } catch (value) {
      setOffline(true);
      setError(value instanceof Error ? value.message : 'Could not refresh lists. Cached lists are still available.');
    } finally { setRefreshing(false); }
  }, [db]);

  useFocusEffect(useCallback(() => {
    refresh();
  }, [refresh]));

  const toggle = async (listId: string, itemIds: string[], checked: boolean) => {
    for (const itemId of itemIds) await queueShoppingToggle(db, listId, itemId, checked);
    setLists(await readCachedShoppingLists(db));
    try {
      const network = await Network.getNetworkStateAsync();
      if (network.isConnected !== false && network.isInternetReachable !== false) {
        await flushShoppingToggleQueue(db);
      } else setOffline(true);
    } catch { setOffline(true); }
  };

  const createList = async () => {
    if (!newListName.trim()) return;
    setSaving(true); setError(null);
    try {
      const list = await apiRequest<ShoppingList>('/api/mobile/shopping-lists', { method: 'POST', body: JSON.stringify({ name: newListName.trim() }) });
      chooseShoppingList(list.id); setSelectedListId(list.id); setCreatingList(false); setChoosingList(false);
      setNewListName('');
      await refresh();
    } catch (value) { setError(value instanceof Error ? value.message : 'Could not create the list.'); }
    finally { setSaving(false); }
  };

  const addItems = async (items: string[]) => {
    const list = selectedList;
    if (!items.length || saving) return false;
    setSaving(true); setError(null); setNotice('');
    try {
      const target = list ?? await addToShoppingList(items);
      if (list) await apiRequest(`/api/mobile/shopping-lists/${list.id}/items`, { method: 'POST', body: JSON.stringify({ ingredients: items }) });
      setNotice(`Added ${items.length === 1 ? items[0] : `${items.length} items`} to ${target.name}.`);
      await refresh();
      return true;
    } catch (value) { setError(value instanceof Error ? value.message : 'Could not add the item.'); return false; }
    finally { setSaving(false); }
  };

  const clearBought = () => {
    const list = selectedList;
    const count = groups.filter(group => group.checked).length;
    if (!list || !count) return;
    Alert.alert('Clear bought items?', `This deletes ${count} checked ${count === 1 ? 'item' : 'items'} from ${list.name}. It cannot be undone.`, [
      { text: 'Keep them', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: async () => {
        setSaving(true); setError(null); setNotice('');
        try {
          // Send taps made offline first, so only items still checked are cleared.
          await flushShoppingToggleQueue(db);
          await apiRequest(`/api/mobile/shopping-lists/${list.id}/items`, { method: 'DELETE' });
          setNotice('Bought items cleared.');
          await refresh();
        } catch (value) { setError(value instanceof Error ? value.message : 'Could not clear bought items.'); }
        finally { setSaving(false); }
      } },
    ]);
  };

  const onVoice = (command: Command) => {
    if (command.type === 'check' && selectedList) {
      const group = groups[command.index];
      if (group.checked !== command.checked) void toggle(selectedList.id, group.ids, command.checked);
      return `${command.checked ? 'Checked off' : 'Unchecked'} ${group.label}.`;
    }
    if (command.type === 'clear') { if (!groups.some(group => group.checked)) return 'Nothing is checked off yet.'; clearBought(); return 'Confirm to clear your bought items.'; }
    if (command.type === 'add-new') {
      if (offline) return 'You are offline. Try adding that again when you are back online.';
      void addItems(command.items); return `Adding ${command.items.join(', ')}…`;
    }
    return null;
  };

  const choosing = choosingList || creatingList;
  return <Screen>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.green} />}>
      {offline ? <Text accessibilityLiveRegion="polite" style={styles.offline}>Offline — changes will sync automatically next time this screen opens online.</Text> : null}
      <View><Text accessibilityRole="header" style={styles.title}>Grab the fresh stuff</Text><Text style={styles.body}>Everything you add this week stays here until you shop.</Text></View>
      <InlineError message={error} />
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      <Card>
        {lists.length > 1 && selectedList ? <Text style={styles.listName}>{selectedList.name}</Text> : null}
        {!groups.length ? <Text style={styles.body}>Your list is empty. Add things below, or tap Add to shopping list on any recipe.</Text> : null}
        <View>{groups.map((group, index) => <Pressable accessibilityLabel={group.label} accessibilityHint={group.sources.length ? `For ${group.sources.join(', ')}` : undefined} key={group.key} onPress={() => selectedList && toggle(selectedList.id, group.ids, !group.checked)} style={[styles.item, index === 0 && styles.first]} accessibilityRole="checkbox" accessibilityState={{ checked: group.checked }}>
          <View style={[styles.checkbox, group.checked && styles.checked]}><Text style={styles.check}>{group.checked ? '✓' : ''}</Text></View>
          <View style={styles.grow}><Text style={[styles.itemText, group.checked && styles.itemDone]}>{group.label}</Text>{group.sources.length ? <Text style={styles.source}>{group.sources.join(' + ')}</Text> : null}</View>
        </Pressable>)}</View>
        {groups.some(group => group.checked) ? <Button label="Clear bought items" secondary disabled={offline || saving} onPress={clearBought} /> : null}
      </Card>
      <Card>
        <VoiceCommand context={{ screen: 'shopping', items: groups.map(group => group.label) }} example="Add milk, eggs, bread" onCommand={onVoice} />
        <Field accessibilityLabel="New shopping items" value={newItem} onChangeText={setNewItem} placeholder="Milk, eggs, bread" editable={!offline && !saving} multiline textAlignVertical="top" style={styles.bulkField} />
        <Button label={draftItems.length > 1 ? `Add ${draftItems.length} items` : 'Add something else'} onPress={() => { void addItems(draftItems).then(added => { if (added) setNewItem(''); }); }} loading={saving} disabled={offline || !draftItems.length} />
      </Card>
      {lists.length ? <Button label={choosing ? 'Done choosing list' : 'Choose another list'} secondary disabled={saving} onPress={() => { setChoosingList(!choosing); setCreatingList(false); }} /> : null}
      {choosing ? <Card>
        {lists.map((list) => <Button key={list.id} label={list.name} secondary={list.id !== selectedList?.id} onPress={() => { chooseShoppingList(list.id); setSelectedListId(list.id); setChoosingList(false); setCreatingList(false); }} />)}
        {creatingList ? <>
          <Field accessibilityLabel="New shopping-list name" value={newListName} onChangeText={setNewListName} placeholder="List name" maxLength={100} editable={!offline && !saving} />
          <Button label="Create list" onPress={createList} loading={saving} disabled={offline || !newListName.trim()} />
        </> : <Button label="Create a new list" secondary onPress={() => setCreatingList(true)} />}
      </Card> : null}
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 30 }, offline: { color: colors.warning, backgroundColor: '#FFF3C4', borderRadius: 10, padding: 10, fontWeight: '700' },
  title: { fontSize: 28, fontWeight: '900', color: colors.greenDark }, listName: { fontSize: 19, fontWeight: '800', color: colors.ink }, body: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  notice: { color: colors.brown, backgroundColor: '#FFF3C4', borderRadius: 12, padding: 12, fontSize: 15 }, bulkField: { minHeight: 56, paddingTop: 14, fontSize: 16 },
  item: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.line }, first: { borderTopWidth: 0 }, grow: { flex: 1 },
  checkbox: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: colors.green, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.green }, check: { color: colors.white, fontWeight: '900' },
  itemText: { color: colors.ink, fontSize: 17 }, itemDone: { color: colors.muted, textDecorationLine: 'line-through' }, source: { color: colors.muted, fontSize: 14 },
});
