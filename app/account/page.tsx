'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  CreditCard,
  Crown,
  TrendingUp,
  Calendar,
  AlertCircle,
  ExternalLink,
  Loader2,
  PiggyBank,
  UtensilsCrossed,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { trackFunnelEvent } from '@/lib/funnel-analytics';
import Link from 'next/link';
import { AuthenticatedPageLoading, SessionRequiredState } from '@/components/authenticated-page-state';

interface UserData {
  subscriptionTier: string;
  subscriptionStatus: string;
  generationCount: number;
  lastGenerationReset: string;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  lifetimeSavings?: number;
}

const TIER_LIMITS: Record<string, number> = {
  free: 3,
  premium: 100,
  pro: Infinity, // legacy fallback for grandfathered Pro subscribers; no longer sold
};

const TIER_INFO = {
  free: {
    name: 'Free',
    color: 'bg-gray-500',
    icon: '🆓',
  },
  premium: {
    name: 'Premium',
    color: 'bg-blue-500',
    icon: '⭐',
  },
  pro: {
    name: 'Pro',
    color: 'bg-purple-500',
    icon: '👑',
  },
};

export default function AccountPage() {
  const { status } = useSession();
  const router = useRouter();
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [managingSubscription, setManagingSubscription] = useState(false);
  const [allergies, setAllergies] = useState('');
  const [dislikes, setDislikes] = useState('');
  const [likes, setLikes] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const prefsDirty = useRef(false);

  useEffect(() => {
    if (status === 'authenticated') {
      fetchUserData();
      fetchPreferences();
    }
  }, [status]);

  const fetchPreferences = async () => {
    try {
      const response = await fetch('/api/user/preferences');
      if (response.ok) {
        const prefs = await response.json();
        if (!prefsDirty.current) {
          setAllergies((prefs.allergies || []).join(', '));
          setDislikes((prefs.dislikedIngredients || []).join(', '));
          setLikes((prefs.likedIngredients || []).join(', '));
        }
      } else {
        toast.error('Food preferences could not be loaded');
      }
    } catch (error) {
      console.error('Error fetching preferences:', error);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      const splitList = (value: string) =>
        value.split(',').map((item) => item.trim()).filter(Boolean);
      const response = await fetch('/api/user/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allergies: splitList(allergies),
          dislikedIngredients: splitList(dislikes),
          likedIngredients: splitList(likes),
        }),
      });
      if (response.ok) {
        const prefs = await response.json();
        setAllergies((prefs.allergies || []).join(', '));
        setDislikes((prefs.dislikedIngredients || []).join(', '));
        setLikes((prefs.likedIngredients || []).join(', '));
        prefsDirty.current = false;
        // Confirm the saved preferences even if analytics is slow or unavailable.
        void trackFunnelEvent('profile_completed');
        toast.success('Food preferences saved — all new recipes will respect them');
      } else {
        toast.error('Failed to save preferences');
      }
    } catch (error) {
      console.error('Error saving preferences:', error);
      toast.error('Failed to save preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  const fetchUserData = async () => {
    try {
      const response = await fetch('/api/user/subscription');
      if (response.ok) {
        const data = await response.json();
        setUserData(data);
      } else {
        toast.error('Failed to load subscription data');
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      toast.error('Failed to load subscription data');
    } finally {
      setLoading(false);
    }
  };

  const handleManageSubscription = async () => {
    setManagingSubscription(true);
    try {
      const response = await fetch('/api/create-portal-session', {
        method: 'POST',
      });

      if (response.ok) {
        const { url } = await response.json();
        window.location.href = url;
      } else {
        toast.error('Failed to open billing portal');
      }
    } catch (error) {
      console.error('Error opening billing portal:', error);
      toast.error('Failed to open billing portal');
    } finally {
      setManagingSubscription(false);
    }
  };

  if (status === 'loading' || (status === 'authenticated' && loading)) {
    return <AuthenticatedPageLoading label="your account" />;
  }

  if (status === 'unauthenticated') {
    return <SessionRequiredState />;
  }

  if (!userData) {
    return (
      <div className="bg-[#fff8ec] min-h-screen flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Error Loading Account</CardTitle>
            <CardDescription>Unable to load your account information.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => router.push('/')} className="w-full">
              Return Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tierInfo = TIER_INFO[userData.subscriptionTier as keyof typeof TIER_INFO] || TIER_INFO.free;
  const limit = TIER_LIMITS[userData.subscriptionTier] || 3;
  const usagePercent = limit === Infinity ? 0 : (userData.generationCount / limit) * 100;
  const daysUntilReset = userData.currentPeriodEnd
    ? Math.ceil(
        (new Date(userData.currentPeriodEnd).getTime() - new Date().getTime()) /
          (1000 * 60 * 60 * 24)
      )
    : Math.ceil(
        30 -
          (new Date().getTime() - new Date(userData.lastGenerationReset).getTime()) /
            (1000 * 60 * 60 * 24)
      );

  return (
    <div className="bg-[#fff8ec] min-h-screen py-12 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold text-[#04432e]">Account Dashboard</h1>
          <p className="text-[#4c5a51]">Manage your subscription and usage</p>
        </div>

        {/* Subscription Status Card */}
        <Card className="border-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="text-4xl">{tierInfo.icon}</div>
                <div>
                  <CardTitle className="text-2xl">
                    {tierInfo.name} Plan
                  </CardTitle>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm text-muted-foreground">Status:</span>
                    <Badge
                      variant={
                        userData.subscriptionStatus === 'active' || userData.subscriptionStatus === 'trialing'
                          ? 'default'
                          : 'destructive'
                      }
                    >
                      {userData.subscriptionStatus === 'trialing' ? 'free trial' : userData.subscriptionStatus}
                    </Badge>
                  </div>
                </div>
              </div>
              {userData.subscriptionTier !== 'free' && (
                <Crown className={`h-10 w-10 ${tierInfo.color} text-white p-2 rounded-full`} />
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {userData.subscriptionStatus === 'past_due' && (
              <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
                <p className="font-semibold">Your renewal needs attention</p>
                <p className="mt-1 text-sm">Your last subscription payment did not go through. Use Update payment method below to review your billing details.</p>
              </div>
            )}
            {/* Usage Statistics */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Monthly Recipe Generations</span>
                <span className="text-muted-foreground">
                  {userData.generationCount} / {limit === Infinity ? '∞' : limit}
                </span>
              </div>
              {limit !== Infinity && (
                <Progress value={usagePercent} className="h-2" />
              )}
            </div>

            {/* Billing Info */}
            {userData.currentPeriodEnd && userData.subscriptionStatus !== 'past_due' && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" />
                <span>
                  Next billing date: {new Date(userData.currentPeriodEnd).toLocaleDateString()}
                  {' '}({daysUntilReset} days)
                </span>
              </div>
            )}

            {/* Limit Warning */}
            {userData.generationCount >= limit * 0.8 && limit !== Infinity && (
              <div className="flex items-center gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                <p className="text-sm text-yellow-600">
                  You've used {Math.floor(usagePercent)}% of your monthly limit.
                  {userData.subscriptionTier === 'free' && ' Consider upgrading for more recipes!'}
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-4">
              {userData.subscriptionTier === 'free' && userData.subscriptionStatus !== 'past_due' ? (
                <Link href="/pricing" className="flex-1">
                  <Button className="w-full" size="lg">
                    <TrendingUp className="mr-2 h-5 w-5" />
                    Upgrade Plan
                  </Button>
                </Link>
              ) : (
                <Button
                  onClick={handleManageSubscription}
                  disabled={managingSubscription || !userData.stripeCustomerId}
                  className="flex-1"
                  size="lg"
                  variant="outline"
                >
                  {managingSubscription ? (
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  ) : (
                    <CreditCard className="mr-2 h-5 w-5" />
                  )}
                  {userData.subscriptionStatus === 'past_due' ? 'Update payment method' : 'Manage Subscription'}
                </Button>
              )}
              
              {userData.subscriptionTier === 'premium' && userData.subscriptionStatus !== 'past_due' && (
                <Link href="/pricing" className="flex-1">
                  <Button variant="default" className="w-full" size="lg">
                    <Crown className="mr-2 h-5 w-5" />
                    Switch to Yearly & Save
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Lifetime Cost Savings */}
        <Card className="border-2 border-emerald-500/30 bg-gradient-to-r from-emerald-50 to-orange-50">
          <CardHeader>
            <div className="flex items-center gap-3">
              <PiggyBank className="h-10 w-10 text-emerald-600" />
              <div>
                <CardTitle className="text-2xl text-emerald-700">
                  ~${(userData.lifetimeSavings ?? 0).toFixed(2)} saved
                </CardTitle>
                <CardDescription className="text-gray-600">
                  {(userData.lifetimeSavings ?? 0) > 0
                    ? 'Estimated lifetime savings from cooking your saved recipes instead of buying store-bought'
                    : 'Save recipes with cost estimates to start tracking how much you save vs. store-bought'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Food Preferences */}
        <Card className="border-2">
          <CardHeader>
            <div className="flex items-center gap-3">
              <UtensilsCrossed className="h-8 w-8 text-emerald-600" />
              <div>
                <CardTitle>Food Preferences</CardTitle>
                <CardDescription>
                  Applied automatically to every recipe and meal plan we generate for you
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="account-allergies">Allergies to avoid</Label>
              <Input
                id="account-allergies"
                placeholder="e.g., shellfish, peanuts, eggs"
                value={allergies}
                onChange={(e) => { prefsDirty.current = true; setAllergies(e.target.value); }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-dislikes">Disliked ingredients — excluded from generated recipes</Label>
              <Input
                id="account-dislikes"
                placeholder="e.g., cilantro, olives, mushrooms"
                value={dislikes}
                onChange={(e) => { prefsDirty.current = true; setDislikes(e.target.value); }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-likes">Ingredients you like — favored when they fit</Label>
              <Input id="account-likes" placeholder="e.g., spinach, salmon, lemon" value={likes} onChange={(e) => { prefsDirty.current = true; setLikes(e.target.value); }} />
              <p className="text-xs text-muted-foreground">
                Separate items with commas. Likes never override allergies or dislikes. You can still adjust exclusions for one meal plan.
                Always review generated recipes and product labels; these checks are not medical advice or a guarantee.
              </p>
            </div>
            <Button onClick={handleSavePreferences} disabled={savingPrefs}>
              {savingPrefs ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Preferences'
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Plan Comparison */}
        <Card>
          <CardHeader>
            <CardTitle>Plan Features</CardTitle>
            <CardDescription>Compare what's included in each tier</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 border rounded-lg space-y-2">
                <div className="font-semibold">Free</div>
                <ul className="text-sm space-y-1 text-muted-foreground">
                  <li>✓ 3 recipes/month</li>
                  <li>✓ Basic features</li>
                  <li>✓ Recipe saving</li>
                  <li>✓ Folder organization</li>
                </ul>
              </div>
              <div className="p-4 border-2 border-blue-500 rounded-lg space-y-2 bg-blue-500/5">
                <div className="font-semibold flex items-center gap-2">
                  <span>Premium</span>
                  <Badge>$9.99/mo</Badge>
                </div>
                <ul className="text-sm space-y-1 text-muted-foreground">
                  <li>✓ 100 recipes/month</li>
                  <li>✓ All Free features</li>
                  <li>✓ Wine pairing</li>
                  <li>✓ Collections & PDFs</li>
                  <li>✓ Priority support</li>
                </ul>
              </div>
              <div className="p-4 border-2 border-orange-500 rounded-lg space-y-2 bg-orange-500/5">
                <div className="font-semibold flex items-center gap-2">
                  <span>Premium Yearly</span>
                  <Badge>$99/yr</Badge>
                </div>
                <ul className="text-sm space-y-1 text-muted-foreground">
                  <li>✓ Everything in Premium</li>
                  <li>✓ Save 17% vs. monthly</li>
                  <li>✓ Billed once per year</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link href="/generator">
            <Card className="hover:bg-secondary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <CardTitle className="text-lg">Generate Recipe</CardTitle>
                <CardDescription>Create a new recipe with AI</CardDescription>
              </CardHeader>
            </Card>
          </Link>
          <Link href="/recipes">
            <Card className="hover:bg-secondary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <CardTitle className="text-lg">My Recipes</CardTitle>
                <CardDescription>View your saved recipes</CardDescription>
              </CardHeader>
            </Card>
          </Link>
          <Link href="/pricing">
            <Card className="hover:bg-secondary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <CardTitle className="text-lg">View Plans</CardTitle>
                <CardDescription>See all available plans</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
