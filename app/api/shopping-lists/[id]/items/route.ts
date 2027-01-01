import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { z } from 'zod';

const bulkSchema = z.object({
  ingredients: z.array(z.string().trim().min(1).max(200)).min(1).max(100),
  recipeTitle: z.string().trim().min(1).max(200).optional(),
});

// POST /api/shopping-lists/[id]/items - Add an item to a shopping list
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { ingredient, quantity, unit, category, notes } = body;
    const bulk = bulkSchema.safeParse(body);

    if (!ingredient && !bulk.success) {
      return NextResponse.json(
        { error: 'Ingredient is required' },
        { status: 400 }
      );
    }

    // Verify ownership
    const shoppingList = await prisma.shoppingList.findFirst({
      where: {
        id: params.id,
        userId: session.user.id,
      },
    });

    if (!shoppingList) {
      return NextResponse.json(
        { error: 'Shopping list not found' },
        { status: 404 }
      );
    }

    // Get max order
    const maxOrder = await prisma.shoppingListItem.findFirst({
      where: { shoppingListId: params.id },
      orderBy: { order: 'desc' },
      select: { order: true },
    });

    if (bulk.success) {
      const firstOrder = (maxOrder?.order ?? -1) + 1;
      const created = await prisma.shoppingListItem.createMany({
        data: bulk.data.ingredients.map((name, index) => ({
          shoppingListId: params.id, ingredient: name, category: 'Other',
          recipeTitle: bulk.data.recipeTitle ?? null, order: firstOrder + index,
        })),
      });
      return NextResponse.json({ added: created.count }, { status: 201 });
    }

    const item = await prisma.shoppingListItem.create({
      data: {
        shoppingListId: params.id,
        ingredient,
        quantity,
        unit,
        category: category || 'Other',
        notes,
        order: (maxOrder?.order ?? -1) + 1,
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    console.error('Error adding item to shopping list:', error);
    return NextResponse.json(
      { error: 'Failed to add item to shopping list' },
      { status: 500 }
    );
  }
}

// DELETE /api/shopping-lists/[id]/items - Remove only the items already bought
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const list = await prisma.shoppingList.findFirst({ where: { id: params.id, userId: session.user.id }, select: { id: true } });
    if (!list) return NextResponse.json({ error: 'Shopping list not found' }, { status: 404 });
    const removed = await prisma.shoppingListItem.deleteMany({ where: { shoppingListId: params.id, checked: true } });
    return NextResponse.json({ removed: removed.count });
  } catch (error) {
    console.error('Error clearing bought items:', error);
    return NextResponse.json({ error: 'Failed to clear bought items' }, { status: 500 });
  }
}
