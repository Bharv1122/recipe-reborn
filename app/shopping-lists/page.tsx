'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { ShoppingListCard } from './_components/shopping-list-card';
import { ShoppingListView } from './_components/shopping-list-view';
import { CreateListDialog } from './_components/create-list-dialog';
import { chooseShoppingList, chosenShoppingList } from '@/lib/shopping-add';
import { AuthenticatedPageLoading, SessionRequiredState } from '@/components/authenticated-page-state';

interface ShoppingList {
  id: string;
  name: string;
  notes: string | null;
  createdAt: string;
  items: any[];
}

export default function ShoppingListsPage() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [selectedList, setSelectedList] = useState<ShoppingList | null>(null);

  useEffect(() => {
    if (status === 'authenticated') {
      fetchLists();
    }
  }, [status]);

  useEffect(() => {
    // Select list from URL parameter if provided
    const listId = searchParams?.get('id');
    if (listId && lists.length > 0) {
      const list = lists.find((l) => l.id === listId);
      if (list) {
        setSelectedList(list);
      }
    }
  }, [searchParams, lists]);

  const fetchLists = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/shopping-lists');
      if (response.ok) {
        const data = await response.json();
        setLists(data);
        setSelectedList((currentList) => {
          if (data.length === 0) return null;
          return data.find((list: ShoppingList) => list.id === currentList?.id) || chosenShoppingList<ShoppingList>(data) || data[0];
        });
      } else {
        toast.error('Failed to load shopping lists');
      }
    } catch (error) {
      console.error('Error fetching shopping lists:', error);
      toast.error('Failed to load shopping lists');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateList = () => {
    setCreateDialogOpen(true);
  };

  const handleListCreated = (newList: ShoppingList) => {
    setLists([newList, ...lists]);
    setSelectedList(newList);
    setCreateDialogOpen(false);
    toast.success('Shopping list created!');
  };

  const handleDeleteList = async (listId: string) => {
    try {
      const response = await fetch(`/api/shopping-lists/${listId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setLists(lists.filter((l) => l.id !== listId));
        if (selectedList?.id === listId) {
          setSelectedList(lists[0] || null);
        }
        toast.success('Shopping list deleted');
      } else {
        toast.error('Failed to delete shopping list');
      }
    } catch (error) {
      console.error('Error deleting shopping list:', error);
      toast.error('Failed to delete shopping list');
    }
  };

  const handleListUpdate = () => {
    fetchLists();
  };

  // Refreshing after a change keeps the list, and any spoken reply, on screen.
  if (status === 'loading' || (status === 'authenticated' && loading && lists.length === 0)) {
    return <AuthenticatedPageLoading label="your shopping lists" />;
  }

  if (status === 'unauthenticated') {
    return <SessionRequiredState />;
  }

  return (
    <div className="bg-[#fff8ec] min-h-screen py-12 px-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-[20px] bg-[#ffd23f] p-5 sm:p-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-4xl font-bold text-[#04432e]">Grab the fresh stuff</h1>
            <p className="text-[#4c5a51] mt-2">
              Everything you add this week stays here until you shop.
            </p>
          </div>
          <Button onClick={handleCreateList} size="lg" className="w-full min-h-[56px] rounded-xl bg-[#04432e] text-lg font-bold text-white hover:bg-[#066344] sm:w-auto">
            <Plus className="mr-2 h-5 w-5" />
            New List
          </Button>
        </div>

        {lists.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No Shopping Lists Yet</CardTitle>
              <CardDescription>
                Create your first shopping list or generate one from your meal plans
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-3">
                <Button onClick={handleCreateList} size="lg">
                  <Plus className="mr-2 h-5 w-5" />
                  Create New List
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => router.push('/meal-planner')}
                >
                  Go to Meal Planner
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Sidebar - Lists */}
            <div className="min-w-0 space-y-3 lg:col-span-1">
              <h3 className="font-semibold text-sm text-[#4c5a51] uppercase tracking-wide">
                Your Lists
              </h3>
              {lists.map((list) => (
                <ShoppingListCard
                  key={list.id}
                  list={list}
                  isSelected={selectedList?.id === list.id}
                  onClick={() => { chooseShoppingList(list.id); setSelectedList(list); }}
                  onDelete={() => handleDeleteList(list.id)}
                />
              ))}
            </div>

            {/* Main Content - List Items */}
            <div className="min-w-0 lg:col-span-3">
              {selectedList && (
                <ShoppingListView
                  list={selectedList}
                  onUpdate={handleListUpdate}
                />
              )}
            </div>
          </div>
        )}

        {/* Create Dialog */}
        <CreateListDialog
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          onListCreated={handleListCreated}
        />
      </div>
    </div>
  );
}
