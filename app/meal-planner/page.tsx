'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Calendar as CalendarIcon, Crown } from 'lucide-react';
import toast from 'react-hot-toast';
import { MealPlanCard } from './_components/meal-plan-card';
import { GenerateMealPlanDialog } from './_components/generate-meal-plan-dialog';
import { MealPlanDraftPreview } from './_components/meal-plan-draft-preview';
import type { MealPlanPreview, MealPlanPreviewSummary } from '@/lib/meal-plan-preview';
import { MealPlanCalendar } from './_components/meal-plan-calendar';
import { AuthenticatedPageLoading, SessionRequiredState } from '@/components/authenticated-page-state';
import { usePartnerOffer } from '@/app/_components/partner-offer-banner';

interface MealPlan {
  id: string;
  name: string;
  weekStartDate: string;
  description: string | null;
  createdAt: string;
  mealPlanRecipes: Array<{
    id: string;
    day: string;
    mealType: string;
    servings: number;
    notes?: string;
    recipe: {
      id: string;
      title: string;
      prepTime?: string;
      cookTime?: string;
      servings?: string;
      dietaryTags?: string[];
      calories?: number;
      savedAt?: string | null;
    };
  }>;
}

export default function MealPlannerPage() {
  const { data: session, status } = useSession();
  const ownerId = session?.user?.id;
  const [previews, setPreviews] = useState<MealPlanPreviewSummary[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  useEffect(() => { setPreviewId(null); setPreviews([]); setMealPlans([]); setSelectedPlan(null); }, [ownerId]);
  useEffect(() => {
    if (status !== 'authenticated') return;
    const controller = new AbortController();
    fetch('/api/meal-plans/drafts', { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('Could not load unsaved previews.');
      setPreviews((await response.json()).drafts);
    }).catch(error => { if (!controller.signal.aborted) toast.error(error.message); });
    return () => controller.abort();
  }, [status, ownerId]);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<MealPlan | null>(null);
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const partnerOffer = usePartnerOffer();

  useEffect(() => {
    if (status === 'authenticated') {
      fetchMealPlans();
      fetch('/api/user/subscription')
        .then((res) => (res.ok ? res.json() : null))
        .then((sub) => {
          if (sub) setIsPremium(sub.subscriptionTier === 'premium' || sub.subscriptionTier === 'pro');
        })
        .catch(() => {});
    }
  }, [status]);

  const fetchMealPlans = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/meal-plans');
      if (response.ok) {
        const data = await response.json();
        setMealPlans(data);
        setSelectedPlan((current) => current
          ? data.find((plan: MealPlan) => plan.id === current.id) ?? data[0] ?? null
          : data[0] ?? null
        );
      } else {
        toast.error('Failed to load meal plans');
      }
    } catch (error) {
      console.error('Error fetching meal plans:', error);
      toast.error('Failed to load meal plans');
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePlan = () => {
    setGenerateDialogOpen(true);
  };

  const handlePlanGenerated = (draft: MealPlanPreview) => {
    setPreviewId(draft.id);
    setPreviews(current => [draft, ...current.filter(item => item.id !== draft.id)]);
    setGenerateDialogOpen(false);
    toast.success('Preview ready. Choose which meals to save.');
  };

  const handleDeletePlan = async (planId: string) => {
    try {
      const response = await fetch(`/api/meal-plans/${planId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setMealPlans(mealPlans.filter((p) => p.id !== planId));
        if (selectedPlan?.id === planId) {
          setSelectedPlan(mealPlans[0] || null);
        }
        toast.success('Meal plan deleted');
      } else {
        toast.error('Failed to delete meal plan');
      }
    } catch (error) {
      console.error('Error deleting meal plan:', error);
      toast.error('Failed to delete meal plan');
    }
  };

  if (status === 'loading' || (status === 'authenticated' && loading)) {
    return <AuthenticatedPageLoading label="your meal plans" />;
  }

  if (status === 'unauthenticated') {
    return <SessionRequiredState />;
  }

  return (
    <div className="bg-[#fff8ec] min-h-screen py-12 px-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-[#04432e]">Meal Planner</h1>
            <p className="text-[#4c5a51] mt-2">
              Plan your meals for the week and generate shopping lists
            </p>
          </div>
          <Button onClick={handleCreatePlan} size="lg">
            <Plus className="mr-2 h-5 w-5" />
            Generate Meal Plan
          </Button>
        </div>

        {/* Premium upsell for free users — the API also enforces this server-side */}
        {isPremium === false && (
          <Card className="border-2 border-orange-300 bg-gradient-to-r from-orange-50 to-emerald-50">
            <CardContent className="pt-6 flex flex-col sm:flex-row items-center gap-4 justify-between">
              <div className="flex items-center gap-3">
                <Crown className="h-8 w-8 text-orange-500 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-gray-900">AI weekly meal plans are a Premium feature</p>
                  <p className="text-sm text-gray-600">
                    21 personalized meals a week, tuned to your allergies and preferences —
                    $9.99/mo{' '}
                    {partnerOffer
                      ? `with ${partnerOffer.trialDays} days free (${partnerOffer.label})`
                      : 'with a free 7-day trial'}
                  </p>
                </div>
              </div>
              <Link href="/pricing">
                <Button className="bg-[#ffd23f] hover:bg-[#ffdc6b] text-[#1c0d00] font-bold whitespace-nowrap">
                  <Crown className="mr-2 h-4 w-4" />
                  Upgrade to Premium
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {previews.length > 0 && <Card><CardContent className="pt-6 space-y-3"><h2 className="font-bold">Not saved — meal previews</h2>{previews.map(preview => <Button key={preview.id} variant="outline" onClick={() => setPreviewId(preview.id)}>Review week of {preview.weekStartDate.slice(0, 10)} · expires {new Date(preview.expiresAt).toLocaleString()}</Button>)}</CardContent></Card>}
        {previewId && <MealPlanDraftPreview key={`${ownerId}:${previewId}`} id={previewId} onSaved={() => { setPreviews(current => current.filter(item => item.id !== previewId)); setPreviewId(null); void fetchMealPlans(); toast.success('Meal plan saved'); }} />}
        {mealPlans.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No Meal Plans Yet</CardTitle>
              <CardDescription>
                Create your first AI-generated meal plan to get started
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={handleCreatePlan} size="lg" className="w-full">
                <CalendarIcon className="mr-2 h-5 w-5" />
                Generate Your First Meal Plan
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Sidebar - Meal Plans List */}
            <div className="lg:col-span-1 space-y-3">
              <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                Your Meal Plans
              </h3>
              {mealPlans.map((plan) => (
                <MealPlanCard
                  key={plan.id}
                  plan={plan}
                  isSelected={selectedPlan?.id === plan.id}
                  onClick={() => setSelectedPlan(plan)}
                  onDelete={() => handleDeletePlan(plan.id)}
                />
              ))}
            </div>

            {/* Main Content - Weekly Calendar */}
            <div className="lg:col-span-3">
              {selectedPlan && (
                <MealPlanCalendar
                  plan={selectedPlan}
                  onUpdate={fetchMealPlans}
                />
              )}
            </div>
          </div>
        )}

        {/* Generate Dialog */}
        <GenerateMealPlanDialog
          key={ownerId}
          open={generateDialogOpen}
          onOpenChange={setGenerateDialogOpen}
          onPlanGenerated={handlePlanGenerated}
        />
      </div>
    </div>
  );
}
