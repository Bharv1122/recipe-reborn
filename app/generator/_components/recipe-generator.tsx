'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, ChefHat, Sparkles, Save, Link as LinkIcon, Camera, Upload, X, Mic, ScanBarcode, AlertTriangle, ArrowRight, Ban, CheckCircle2, FolderPlus, CalendarDays } from 'lucide-react';
import toast from 'react-hot-toast';
import { RecipePresentation } from '@/components/recipe-presentation';
import type { RecipeComparisonSnapshot } from '@/shared/recipe-comparison';
import { importedRecipeLines } from '@/shared/recipe-import';
import { VoiceChat } from './voice-chat';
import { BarcodeScanner } from './barcode-scanner';
import { PantryCheckDialog } from './pantry-check-dialog';
import { PantryIdeaCard } from './pantry-idea-card';
import { PantryPhotoInventory } from './pantry-photo-inventory';
import { OriginalNutritionForm } from './original-nutrition-form';
import { type FreshNutritionEstimate } from './nutrition-comparison';
import { detectAdditives, type DetectedAdditive } from '@/lib/additives';
import { EXAMPLE_LABEL } from '@/lib/example-label';
import type { OriginalNutrition } from '@/lib/nutrition-facts';
import { FreeHomemadeLink } from '@/components/free-homemade-link';
import { trackFunnelEvent } from '@/lib/funnel-analytics';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Recipe {
  title: string;
  freshIngredients: string[];
  instructions: string[];
  prepTime: string;
  cookTime: string;
  servings: string;
  estimatedCostPerServing?: number;
  storeBoughtCost?: number;
  dietaryTags?: string[];
  // 'label': the server already set the shared price for this label.
  costBasis?: 'label';
}

// The monthly limit, as opposed to a failure: shown on the page, not as a toast.
class RecipeLimitError extends Error {}

type ImportAction =
  | { type: 'substitute'; original: string; substitute: string }
  | { type: 'remove'; original: string }
  | { type: 'preferences'; oneRecipeDiet: string };

interface FoodPreferences { allergies: string[]; dislikedIngredients: string[]; likedIngredients: string[] }

function importSnapshot(recipe: Recipe, dietaryTags: string[] = recipe.dietaryTags ?? []) {
  return {
    title: recipe.title,
    freshIngredients: recipe.freshIngredients,
    instructions: recipe.instructions,
    prepTime: recipe.prepTime || '',
    cookTime: recipe.cookTime || '',
    servings: recipe.servings || '',
    dietaryTags,
  };
}

interface DietaryButton {
  label: string;
  value: string;
}

const dietaryButtons: DietaryButton[] = [
  { label: 'Make it Vegan', value: 'vegan' },
  { label: 'Make it Keto', value: 'keto' },
  { label: 'Make it Gluten-Free', value: 'gluten-free' },
  { label: 'Make it Paleo', value: 'paleo' },
  { label: 'Make it Low-Carb', value: 'low-carb' },
];

interface RecipeGeneratorProps {
  savedRecipeCount?: number;
  recentIngredients?: string[];
  daysSinceLastRecipe?: number | null;
}

export function RecipeGenerator({ savedRecipeCount = 0, recentIngredients = [], daysSinceLastRecipe = null }: RecipeGeneratorProps) {
  const [ingredients, setIngredients] = useState('');
  const [recipeUrl, setRecipeUrl] = useState('');
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUnlockingPreview, setIsUnlockingPreview] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isAdaptingImport, setIsAdaptingImport] = useState(false);
  const [isImportedRecipe, setIsImportedRecipe] = useState(false);
  const [importSourceSnapshot, setImportSourceSnapshot] = useState<Recipe | null>(null);
  const [importReviewNotes, setImportReviewNotes] = useState('');
  const [foodPreferences, setFoodPreferences] = useState<FoodPreferences | null>(null);
  const [oneRecipeDiet, setOneRecipeDiet] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [appliedDietaryTags, setAppliedDietaryTags] = useState<string[]>([]);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [activeTab, setActiveTab] = useState('photo');
  const [inputMode, setInputMode] = useState<'label' | 'pantry'>('label');
  const [isRegeneratingWithSubstitute, setIsRegeneratingWithSubstitute] = useState(false);
  const [substitutionInfo, setSubstitutionInfo] = useState<{original: string; substitute: string} | null>(null);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [customCustomization, setCustomCustomization] = useState('');
  // Additives found in the ORIGINAL processed ingredients — powers the
  // before/after transformation reveal. Empty for pantry / fresh input.
  const [detectedAdditives, setDetectedAdditives] = useState<DetectedAdditive[]>([]);
  const [loadingElapsed, setLoadingElapsed] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isPhotoDragging, setIsPhotoDragging] = useState(false);
  const [nutrition, setNutrition] = useState<FreshNutritionEstimate | null>(null);
  const [originalNutrition, setOriginalNutrition] = useState<OriginalNutrition | null>(null);
  const [isLoadingNutrition, setIsLoadingNutrition] = useState(false);
  const [isDemoRun, setIsDemoRun] = useState(false);
  const [isLoadingCost, setIsLoadingCost] = useState(false);
  const [resultContext, setResultContext] = useState<{
    source: RecipeComparisonSnapshot['source'];
    originalIngredients: string;
    originalNutrition: OriginalNutrition | null;
    detectedAdditives: string[];
  } | null>(null);
  const comparisonSnapshot: RecipeComparisonSnapshot = {
    version: 1,
    source: resultContext?.source ?? 'dish',
    originalNutrition: resultContext?.originalNutrition ?? null,
    freshNutrition: nutrition,
    detectedAdditives: resultContext?.detectedAdditives ?? [],
  };
  const [isSaved, setIsSaved] = useState(false);
  const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [isCanceling, setIsCanceling] = useState(false);
  const limitRef = useRef<HTMLElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const generationAbortRef = useRef<AbortController | null>(null);
  const generationIdRef = useRef<string | null>(null);
  const importAdaptationAbortRef = useRef<AbortController | null>(null);
  const handoffAttemptedRef = useRef(false);

  const isBusy = isGenerating || isExtracting || isUnlockingPreview || isAdaptingImport;

  useEffect(() => {
    if (!isImportedRecipe || foodPreferences) return;
    fetch('/api/user/preferences')
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? 'Could not load food preferences');
        setFoodPreferences(data);
      })
      .catch(() => toast.error('Could not load saved food preferences. Try again before applying them.'));
  }, [isImportedRecipe, foodPreferences]);

  // Time-based status copy is intentionally honest: it shows elapsed time and
  // what the app is attempting, without promising a completion time.
  const loadingMessages = isUnlockingPreview ? [
    'Unlocking the exact recipe you previewed…',
  ] : [
    isExtracting ? 'Reading the label…' : 'Reading the ingredients…',
    detectedAdditives.length > 0
      ? `Found ${detectedAdditives.length} additive${detectedAdditives.length === 1 ? '' : 's'} to leave behind…`
      : 'Choosing whole-food ingredients…',
    'Designing your fresh version…',
    'Calculating your savings…',
    'Plating it up…',
  ];
  const loadingStep = Math.min(Math.floor(loadingElapsed / 6), loadingMessages.length - 1);

  useEffect(() => {
    if (!isBusy) {
      setLoadingElapsed(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingElapsed((seconds) => seconds + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isBusy]);

  useEffect(
    () => () => {
      importAdaptationAbortRef.current?.abort();
      const generationId = generationIdRef.current;
      if (generationId && navigator.sendBeacon) {
        navigator.sendBeacon(
          '/api/generate-recipe/cancel',
          new Blob([JSON.stringify({ generationId })], { type: 'application/json' })
        );
      }
      generationAbortRef.current?.abort();
    },
    []
  );

  // Bring the finished recipe into view — on phones it renders below the fold
  useEffect(() => {
    if (recipe) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current?.focus({ preventScroll: true });
      resultRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }, [recipe]);

  useEffect(() => {
    if (!limitMessage) return;
    limitRef.current?.focus({ preventScroll: true });
    limitRef.current?.scrollIntoView({ block: 'center' });
  }, [limitMessage]);

  // Nutrition belongs with a generated recipe. This is deliberately separate
  // from saving, so browsing a result never creates an unwanted saved recipe.
  useEffect(() => {
    if (!recipe) return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 45_000);
    const estimateNutrition = async () => {
      setNutrition(null);
      setIsLoadingNutrition(true);
      try {
        const response = await fetch('/api/nutrition/estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(recipe),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? 'Failed to calculate nutrition');
        if (!controller.signal.aborted) setNutrition(data as FreshNutritionEstimate);
      } catch (error: any) {
        if (error?.name !== 'AbortError') toast.error(error?.message ?? 'Failed to calculate nutrition');
      } finally {
        clearTimeout(timeout);
        if (!disposed) setIsLoadingNutrition(false);
      }
    };
    estimateNutrition();
    return () => { disposed = true; clearTimeout(timeout); controller.abort(); };
  }, [recipe?.title, recipe?.freshIngredients, recipe?.instructions, recipe?.servings]);

  useEffect(() => {
    if (!recipe || recipe.costBasis === 'label') return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 45_000);
    const estimateCost = async () => {
      setIsLoadingCost(true);
      try {
        const response = await fetch('/api/recipe-cost/estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(recipe),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) return;
        if (!controller.signal.aborted) setRecipe((current) => current ? { ...current, ...data } : current);
      } catch (error: any) {
        if (error?.name !== 'AbortError') console.error('Recipe cost estimate failed:', error);
      } finally {
        clearTimeout(timeout);
        if (!disposed) setIsLoadingCost(false);
      }
    };
    estimateCost();
    return () => { disposed = true; clearTimeout(timeout); controller.abort(); };
  }, [recipe?.title, recipe?.freshIngredients, recipe?.servings]);

  // Guest → signup handoff: redeem the opaque, short-lived server token for
  // the exact validated preview. Never trust recipe JSON from sessionStorage
  // and never silently replace an expired/missing preview with a new AI call.
  useEffect(() => {
    if (typeof window === 'undefined' || handoffAttemptedRef.current) return;
    handoffAttemptedRef.current = true;
    let disposed = false;
    let token = '';
    let stashedIngredients = '';
    try {
      token = window.sessionStorage.getItem('rr_guest_handoff_token') ?? '';
      stashedIngredients = window.sessionStorage.getItem('rr_guest_ingredients') ?? '';
    } catch {
      return;
    }

    if (stashedIngredients.trim()) {
      setIngredients(stashedIngredients);
      setOriginalNutrition(null);
      setInputMode('label');
      setActiveTab('generate');
      setDetectedAdditives(detectAdditives(stashedIngredients));
    }

    if (!token) {
      if (stashedIngredients.trim()) {
        window.sessionStorage.removeItem('rr_guest_ingredients');
        toast.error('The preview unlock was missing. Your ingredients are ready below; choose Generate Fresh Recipe to make a new recipe.');
      }
      return;
    }

    const redeem = async () => {
      setIsUnlockingPreview(true);
      setShowSavePrompt(false);
      try {
        const response = await fetch('/api/guest/handoff/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          if ([400, 403, 409, 410, 422].includes(response.status)) {
            window.sessionStorage.removeItem('rr_guest_handoff_token');
            window.sessionStorage.removeItem('rr_guest_ingredients');
          }
          throw new Error(data?.error ?? 'We could not unlock that recipe preview.');
        }
        if (disposed) return;

        const exactRecipe = data?.recipe as Recipe | undefined;
        const originalIngredients = typeof data?.originalIngredients === 'string'
          ? data.originalIngredients
          : stashedIngredients;
        if (!exactRecipe || !originalIngredients) {
          throw new Error('The unlocked recipe preview was incomplete.');
        }

        window.sessionStorage.removeItem('rr_guest_handoff_token');
        window.sessionStorage.removeItem('rr_guest_ingredients');
        setIngredients(originalIngredients);
        setDetectedAdditives(detectAdditives(originalIngredients));
        setResultContext({
          source: 'label',
          originalIngredients,
          originalNutrition: null,
          detectedAdditives: detectAdditives(originalIngredients).map((item) => item.name),
        });
        const priced = typeof exactRecipe.estimatedCostPerServing === 'number' && typeof exactRecipe.storeBoughtCost === 'number';
        setRecipe(priced ? { ...exactRecipe, costBasis: 'label' } : exactRecipe);
        setIsDemoRun(false);
        setIsSaved(false);
        setSavedRecipeId(null);
        setNutrition(null);
        void trackFunnelEvent('recipe_generated');
        toast.success('Welcome! This is the exact recipe you previewed.');
        setShowSavePrompt(true);
      } catch (error) {
        if (!disposed) {
          toast.error(error instanceof Error ? error.message : 'We could not unlock that recipe preview.');
        }
      } finally {
        if (!disposed) setIsUnlockingPreview(false);
      }
    };

    void redeem();
    return () => { disposed = true; };
  }, []);

  // Sets up and fires the example transformation — the fastest possible route
  // to the additives-reveal aha for someone with no label in hand.
  const tryExample = () => {
    setIngredients(EXAMPLE_LABEL);
    setOriginalNutrition(null);
    setInputMode('label');
    setActiveTab('generate');
    setIsDemoRun(true);
    generateRecipe(undefined, EXAMPLE_LABEL);
  };

  const requestGeneratedRecipe = async (payload: Record<string, unknown>) => {
    generationAbortRef.current?.abort();
    const abortController = new AbortController();
    const generationId = crypto.randomUUID();
    generationAbortRef.current = abortController;
    generationIdRef.current = generationId;

    try {
      const response = await fetch('/api/generate-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, generationId }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        if (response.status === 403 && data?.message) {
          throw new RecipeLimitError(data.message);
        }
        throw new Error(data?.error ?? 'Failed to generate recipe');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Recipe stream was unavailable');

      const decoder = new TextDecoder();
      let partialRead = '';

      while (true) {
        const result = await reader.read();
        if (result.done) break;

        partialRead += decoder.decode(result.value, { stream: true });
        const lines = partialRead.split('\n');
        partialRead = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') continue;

          let parsed: { status?: string; result?: Recipe; message?: string };
          try {
            parsed = JSON.parse(data);
          } catch {
            continue;
          }

          if (parsed.status === 'completed' && parsed.result) {
            void trackFunnelEvent('recipe_generated');
            return parsed.result;
          }
          if (parsed.status === 'error') {
            throw new Error(parsed.message ?? 'Generation failed');
          }
        }
      }

      throw new Error('Recipe generation ended before a recipe was ready');
    } finally {
      if (generationAbortRef.current === abortController) {
        generationAbortRef.current = null;
        generationIdRef.current = null;
      }
    }
  };

  const cancelGeneration = async () => {
    const abortController = generationAbortRef.current;
    const generationId = generationIdRef.current;
    if (!abortController || !generationId || isCanceling) return;

    setIsCanceling(true);
    const markerController = new AbortController();
    const markerTimeout = setTimeout(() => markerController.abort(), 3_000);
    try {
      const response = await fetch('/api/generate-recipe/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generationId }),
        keepalive: true,
        signal: markerController.signal,
      });
      if (!response.ok) throw new Error('Cancellation marker failed');
    } catch (error) {
      console.error('Cancel generation error:', error);
      toast.error('Generation stopped here, but the quota refund could not be confirmed.');
    } finally {
      clearTimeout(markerTimeout);
      abortController.abort();
      setIsCanceling(false);
    }
  };

  const generateRecipe = async (
    dietaryRestriction?: string,
    ingredientsOverride?: string,
    sourceOverride?: 'label' | 'pantry',
    pantrySelection?: { title: string; extraIngredient?: string }
  ) => {
    // State set in the same tick (stash handoff, example) hasn't rendered yet —
    // the override carries the value the closure can't see.
    const inputText = ingredientsOverride ?? ingredients;
    if (!inputText?.trim() && !dietaryRestriction) {
      toast.error('Please enter some ingredients');
      return;
    }

    // Snapshot the additives in the original product before we transform it —
    // skip for pantry mode (nothing to "leave behind" from fresh ingredients)
    const effectiveSource = sourceOverride ?? (ingredientsOverride ? 'label' : inputMode);
    if (!dietaryRestriction) {
      setDetectedAdditives(effectiveSource === 'pantry' ? [] : detectAdditives(inputText));

      if (effectiveSource === 'pantry') setOriginalNutrition(null);
    }
    if (!ingredientsOverride && !dietaryRestriction) {
      setIsDemoRun(false);
    }

    // The recipe on screen stays until its replacement is ready, so a limit,
    // error or cancel never takes away something the user hasn't saved.
    setIsGenerating(true);
    setLimitMessage(null);
    setShowSavePrompt(false);

    try {
      const generatedRecipe = await requestGeneratedRecipe({
        ingredients: inputText || recipe?.title,
        dietaryRestriction,
        // Auto-fired guest/demo runs default to label mode; pantry suggestions
        // explicitly override the source so the request keeps pantry semantics.
        source: effectiveSource,
        pantryTargetTitle: pantrySelection?.title,
        pantryExtraIngredient: pantrySelection?.extraIngredient,
      });

      setResultContext({ source: effectiveSource, originalIngredients: inputText,
        originalNutrition: effectiveSource === 'label' && !ingredientsOverride ? originalNutrition : null,
        detectedAdditives: effectiveSource === 'label' ? detectAdditives(inputText).map(a => a.name) : [] });
      setRecipe(generatedRecipe);
      setIsImportedRecipe(false);
      setImportSourceSnapshot(null);
      setImportReviewNotes('');
      setIsSaved(false);
      setSavedRecipeId(null);
      setNutrition(null);
      // Each customization starts again from the original ingredients, so earlier
      // tags such as "vegan" are only true of the recipe they were made for.
      setAppliedDietaryTags(dietaryRestriction ? [dietaryRestriction] : []);
      toast.success('Recipe generated successfully!');
      setShowSavePrompt(true);
    } catch (error: any) {
      if (error instanceof RecipeLimitError) {
        setLimitMessage(error.message);
      } else if (error?.name === 'AbortError') {
        toast('Generation canceled. Your ingredients are still here.', { icon: '↩' });
      } else {
        console.error('Generate recipe error:', error);
        toast.error(error?.message || 'Failed to generate recipe');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const generatePantryIdea = (title: string, extraIngredient?: string) => {
    generateRecipe(undefined, ingredients, 'pantry', { title, extraIngredient });
  };

  const saveRecipe = async () => {
    if (!recipe || isLoadingNutrition || isLoadingCost || isSaving || isGenerating || isExtracting || isImporting || isRegeneratingWithSubstitute || isAdaptingImport) return;

    setIsSaving(true);
    setShowSavePrompt(false); // Close the prompt dialog

    try {
      const response = await fetch('/api/recipes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: recipe?.title,
          originalIngredients: resultContext?.originalIngredients || ingredients || recipe.title,
          comparisonSnapshot,
          freshIngredients: recipe?.freshIngredients,
          instructions: recipe?.instructions,
          dietaryTags: appliedDietaryTags,
          prepTime: recipe?.prepTime,
          cookTime: recipe?.cookTime,
          servings: recipe?.servings,
          estimatedCostPerServing: recipe?.estimatedCostPerServing,
          storeBoughtCost: recipe?.storeBoughtCost,
          librarySource: isImportedRecipe ? 'imported' : 'generated',
          ...(isImportedRecipe && importSourceSnapshot ? {
            importSourceSnapshot: importSnapshot(importSourceSnapshot),
          } : {}),
        }),
      });

      if (!response?.ok) {
        const data = await response.json();
        throw new Error(data?.error ?? 'Failed to save recipe');
      }

      const data = await response.json();
      const recipeId = data?.recipe?.id;
      if (!recipeId) throw new Error('Saved recipe ID was missing');

      setIsSaved(true);
      setSavedRecipeId(recipeId);
      toast.success('Recipe saved successfully!');
    } catch (error) {
      console.error('Save recipe error:', error);
      toast.error('Failed to save recipe');
    } finally {
      setIsSaving(false);
    }
  };

  const importRecipe = async () => {
    if (!recipeUrl?.trim()) {
      toast.error('Please enter a recipe URL');
      return;
    }

    setIsImporting(true);
    setLimitMessage(null);

    try {
      const response = await fetch('/api/import-recipe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: recipeUrl }),
      });

      if (!response?.ok) {
        const data = await response.json();
        if (response.status === 403 && data?.message) throw new RecipeLimitError(data.message);
        throw new Error(data?.error ?? 'Failed to import recipe');
      }

      const data = await response.json();
      setResultContext({ source: 'dish', originalIngredients: data.recipe.originalIngredients || data.recipe.title, originalNutrition: null, detectedAdditives: [] });
      const imported: Recipe = {
        ...data.recipe,
        freshIngredients: importedRecipeLines(data.recipe.freshIngredients),
        instructions: importedRecipeLines(data.recipe.instructions),
        dietaryTags: data.recipe.dietaryTags ?? [],
      };
      setRecipe(imported);
      setImportSourceSnapshot(structuredClone(imported));
      setIsImportedRecipe(true);
      setImportReviewNotes(data.recipe.reviewNotes || '');
      setDetectedAdditives([]);
      setOriginalNutrition(null);
      setIsSaved(false);
      setSavedRecipeId(null);
      setNutrition(null);
      setIngredients(data.recipe.originalIngredients);
      
      // Set dietary tags if any
      setAppliedDietaryTags(data.recipe.dietaryTags ?? []);

      toast.success('Recipe imported successfully!');
      setShowSavePrompt(true); // Show save prompt after import
    } catch (error: any) {
      if (error instanceof RecipeLimitError) {
        setLimitMessage(error.message);
        return;
      }
      console.error('Import recipe error:', error);
      toast.error(error?.message || 'Failed to import recipe');
    } finally {
      setIsImporting(false);
    }
  };

  // Downscale big phone photos client-side: Vercel rejects request bodies
  // over ~4.5MB, and a 1600px JPEG is plenty for label OCR
  const compressImage = (file: File): Promise<File> =>
    new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1600;
        let { width, height } = img;
        if (Math.max(width, height) > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) =>
            resolve(
              blob && blob.size < file.size
                ? new File([blob], 'label.jpg', { type: 'image/jpeg' })
                : file
            ),
          'image/jpeg',
          0.85
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file); // browser can't decode it (e.g., HEIC in Chrome) — send as-is
      };
      img.src = url;
    });

  const acceptImageFile = async (file: File) => {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    // Validate file size (max 20MB pre-compression)
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Image size must be less than 20MB');
      return;
    }

    const upload = file.size > 1.5 * 1024 * 1024 ? await compressImage(file) : file;
    setSelectedImage(upload);

    // Create preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(upload);
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (file) await acceptImageFile(file);
  };

  const handleImageDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsPhotoDragging(false);
    if (isBusy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) await acceptImageFile(file);
  };

  const clearImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    setPhotoError(null);
  };

  const extractRecipeFromPhoto = async () => {
    if (!selectedImage) {
      toast.error('Please select an image first');
      return;
    }

    setIsExtracting(true);
    setLimitMessage(null);
    setShowSavePrompt(false);
    setPhotoError(null);

    try {
      const formData = new FormData();
      formData.append('image', selectedImage);

      const response = await fetch('/api/extract-recipe-from-photo', {
        method: 'POST',
        body: formData,
      });

      if (!response?.ok) {
        const data = await response.json();
        throw new Error(data?.error ?? 'Failed to extract recipe from photo');
      }

      const data = await response.json();
      setOriginalNutrition(data?.originalNutrition ?? null);
      
      // Check if this is an ingredient list or a complete recipe
      if (data.type === 'ingredient_list') {
        // For product labels, extract ingredients and immediately generate a recipe
        const extractedIngredients = data.ingredients.join(', ');
        setIngredients(extractedIngredients);
        // Snapshot the additives on this label for the transformation reveal
        setDetectedAdditives(detectAdditives(extractedIngredients));

        setIsDemoRun(false);
        clearImage(); // Clear the photo preview

        toast.success('Ingredients detected! Generating your fresh recipe...', { duration: 3000 });
        
        // Automatically generate a recipe with the extracted ingredients
        setIsExtracting(false); // Stop extraction loading
        setIsGenerating(true); // Start generation loading
        
        try {
          const generatedRecipe = await requestGeneratedRecipe({
            ingredients: extractedIngredients,
            source: 'label',
          });
          setResultContext({ source: 'label', originalIngredients: extractedIngredients,
            originalNutrition: data?.originalNutrition ?? null,
            detectedAdditives: detectAdditives(extractedIngredients).map(a => a.name) });
          setRecipe(generatedRecipe);
          setIsImportedRecipe(false);
          setImportSourceSnapshot(null);
          setImportReviewNotes('');
          setAppliedDietaryTags([]);
          setIsSaved(false);
          setSavedRecipeId(null);
          setNutrition(null);
          toast.success('Fresh recipe created from your photo!');
          setShowSavePrompt(true);
        } catch (genError: any) {
          if (genError instanceof RecipeLimitError) {
            setLimitMessage(genError.message);
          } else if (genError?.name === 'AbortError') {
            toast('Generation canceled. Your extracted ingredients are still here.', { icon: '↩' });
          } else {
            console.error('Generate recipe error:', genError);
            toast.error(genError?.message || 'Failed to generate recipe from extracted ingredients');
          }
        } finally {
          setIsGenerating(false);
        }
      } else {
        // For complete recipes, display the full recipe
        const extractedRecipe: Recipe = {
          title: data.title,
          freshIngredients: data.ingredients,
          instructions: data.instructions,
          prepTime: data.prepTime,
          cookTime: data.cookTime,
          servings: data.servings?.toString() || '4',
        };

        setResultContext({ source: 'dish', originalIngredients: data.ingredients.join(', '), originalNutrition: null, detectedAdditives: [] });
        setRecipe(extractedRecipe);
        setImportSourceSnapshot(structuredClone({ ...extractedRecipe, dietaryTags: data.dietaryTags ?? [] }));
        setIsImportedRecipe(true);
        setImportReviewNotes('');
        setIsDemoRun(false);
        setIsSaved(false);
        setSavedRecipeId(null);
        setNutrition(null);
        
        // Set ingredients for potential re-generation
        setIngredients(data.ingredients.join(', '));
        
        // Set dietary tags if any
        setAppliedDietaryTags(data.dietaryTags ?? []);

        toast.success('Recipe extracted successfully!');
        setShowSavePrompt(true); // Show save prompt after extracting complete recipe
      }
    } catch (error: any) {
      console.error('Extract recipe error:', error);
      // Keep the photo on screen and show inline recovery instead of a dead toast
      setPhotoError(
        error?.message || "We couldn't read that label. Try the tips below."
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const adaptImportedRecipe = async (action: ImportAction) => {
    if (!recipe || isAdaptingImport) return;
    const controller = new AbortController();
    importAdaptationAbortRef.current = controller;
    setIsAdaptingImport(true);
    try {
      const response = await fetch('/api/import-recipe/adapt', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({
          recipe: importSnapshot(recipe, appliedDietaryTags),
          action,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? 'The recipe could not be adapted.');
      setRecipe(data.recipe);
      setAppliedDietaryTags(data.recipe.dietaryTags ?? []);
      setImportReviewNotes([data.changeSummary, ...(data.reviewNotes ?? [])].filter(Boolean).join('\n'));
      setIsSaved(false); setSavedRecipeId(null); setNutrition(null);
      toast.success('Adapted draft ready to review. Nothing has been saved.');
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : 'The recipe could not be adapted.');
    } finally {
      if (importAdaptationAbortRef.current === controller) importAdaptationAbortRef.current = null;
      setIsAdaptingImport(false);
    }
  };

  const handleDeleteIngredient = (index: number) => {
    if (!recipe) return;
    if (isImportedRecipe) { void adaptImportedRecipe({ type: 'remove', original: recipe.freshIngredients[index] }); return; }
    
    const updatedIngredients = recipe.freshIngredients.filter((_, i) => i !== index);
    setRecipe({
      ...recipe,
      freshIngredients: updatedIngredients,
      estimatedCostPerServing: undefined,
      storeBoughtCost: undefined,
      costBasis: undefined,
    });
    setIsSaved(false);
    setSavedRecipeId(null);
    setNutrition(null);
  };

  const handleSubstituteIngredient = async (index: number, originalIngredient: string, newIngredient: string) => {
    if (!recipe) return;
    if (isImportedRecipe) { await adaptImportedRecipe({ type: 'substitute', original: originalIngredient, substitute: newIngredient }); return; }
    
    setIsRegeneratingWithSubstitute(true);
    setSubstitutionInfo({ original: originalIngredient, substitute: newIngredient });

    try {
      // Build the substitution context for regeneration
      const substitutionContext = `
        Original Recipe: ${recipe.title}
        
        Original Ingredients:
        ${recipe.freshIngredients.join('\n')}
        
        Original Instructions:
        ${recipe.instructions.map((inst, i) => `${i + 1}. ${inst}`).join('\n')}
        
        SUBSTITUTION REQUEST:
        Replace "${originalIngredient}" with "${newIngredient}"
        
        Please regenerate the entire recipe adapting all ingredients and instructions to work with the substitute.
      `;

      const response = await fetch('/api/generate-recipe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ingredients: substitutionContext,
          isSubstitutionRegeneration: true,
          originalRecipe: {
            title: recipe.title,
            ingredients: recipe.freshIngredients,
            instructions: recipe.instructions,
          },
          substitution: {
            original: originalIngredient,
            substitute: newIngredient,
          },
        }),
      });

      if (!response?.ok) {
        const data = await response.json().catch(() => null);
        if (response.status === 403 && data?.message) throw new RecipeLimitError(data.message);
        throw new Error('Failed to regenerate recipe with substitution');
      }

      const reader = response?.body?.getReader();
      const decoder = new TextDecoder();
      let partialRead = '';

      while (true) {
        const result = await reader?.read();
        if (result?.done) break;

        partialRead += decoder.decode(result?.value, { stream: true });
        const lines = partialRead?.split('\n') ?? [];
        partialRead = lines?.pop() ?? '';

        for (const line of lines) {
          if (line?.startsWith('data: ')) {
            const data = line?.slice(6);
            if (data === '[DONE]') {
              return;
            }
            try {
              const parsed = JSON.parse(data);
              if (parsed?.status === 'completed') {
                setRecipe(parsed?.result);
                setIsSaved(false);
                setSavedRecipeId(null);
                setNutrition(null);
                setShowSavePrompt(true);
                toast.success(`Recipe regenerated with ${newIngredient}!`, { duration: 4000 });
                return;
              } else if (parsed?.status === 'error') {
                throw new Error(parsed?.message ?? 'Regeneration failed');
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (error) {
      if (error instanceof RecipeLimitError) {
        setLimitMessage(error.message);
        return;
      }
      console.error('Substitute ingredient error:', error);
      toast.error('Failed to regenerate recipe with substitution');
    } finally {
      setIsRegeneratingWithSubstitute(false);
      setSubstitutionInfo(null);
    }
  };

  return (
    <fieldset disabled={isSaving} className="min-w-0 space-y-8 overflow-x-hidden">
      {(savedRecipeCount === 1 || recentIngredients.length > 0 || (daysSinceLastRecipe ?? 0) >= 3) && (
        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-bold text-gray-900">
            {(daysSinceLastRecipe ?? 0) >= 3 ? 'Welcome back — ready for something fresh?' : savedRecipeCount === 1 ? 'Make your second recipe' : 'Pick up where you left off'}
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Reuse a recent ingredient list or start with something new. Nothing is saved until you choose Save.
          </p>
          {recentIngredients.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Recently viewed ingredients</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {recentIngredients.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setIngredients(item);
                      setInputMode('label');
                      setActiveTab('generate');
                    }}
                    className="max-w-full truncate rounded-full border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-medium text-orange-800 hover:bg-orange-100"
                    title={item}
                  >
                    {item.length > 52 ? `${item.slice(0, 52)}…` : item}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      <section
        aria-labelledby="guided-demo-title"
        className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-orange-50 p-4 sm:p-6 shadow-sm"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
              60-second guided demo
            </p>
            <h2 id="guided-demo-title" className="mt-1 text-xl font-bold text-gray-900 sm:text-2xl">
              See processed ingredients become a cookable fresh recipe
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600">
              We’ll load a clearly labeled example, generate the recipe, show the detected-to-fresh
              comparison, and let you decide whether to save it. Nothing is saved automatically.
            </p>
          </div>
          <Button
            type="button"
            onClick={tryExample}
            disabled={isBusy}
            className="min-h-11 w-full shrink-0 bg-emerald-700 px-5 text-white hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 lg:w-auto"
          >
            <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
            {isBusy && isDemoRun ? 'Demo is running…' : 'Try the guided demo'}
          </Button>
        </div>
        <ol className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" aria-label="Demo steps">
          {['Load example', 'Generate recipe', 'Compare changes', 'Save or plan next'].map((step, index) => (
            <li
              key={step}
              className="flex min-h-11 items-center gap-2 rounded-lg border border-white bg-white/80 px-3 py-2 text-gray-700 shadow-sm"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Input Section */}
      <Card className="shadow-lg border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ChefHat className="h-5 w-5 text-emerald-600" />
            Generate or Import Recipes
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Scanning leads — it's the core "processed → fresh" experience */}
            <TabsList className="grid w-full h-auto grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 mb-4">
              <TabsTrigger value="photo">
                <Camera className="h-4 w-4 mr-2" />
                Scan a Label
              </TabsTrigger>
              <TabsTrigger value="barcode">
                <ScanBarcode className="h-4 w-4 mr-2" />
                Scan Barcode
              </TabsTrigger>
              <TabsTrigger value="generate">
                <Sparkles className="h-4 w-4 mr-2" />
                Type Ingredients
              </TabsTrigger>
              <TabsTrigger value="import">
                <LinkIcon className="h-4 w-4 mr-2" />
                Import from URL
              </TabsTrigger>
              <TabsTrigger value="voice">
                <Mic className="h-4 w-4 mr-2" />
                Voice Chat
              </TabsTrigger>
            </TabsList>

            {/* Generate Tab */}
            <TabsContent value="generate" className="space-y-4">
              {/* Input mode: food label vs pantry */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setInputMode('label')}
                  disabled={isGenerating}
                  aria-pressed={inputMode === 'label'}
                  className={`min-h-11 px-3 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 ${
                    inputMode === 'label'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  From a Food Label
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('pantry');
                    setOriginalNutrition(null);
                  }}
                  disabled={isGenerating}
                  aria-pressed={inputMode === 'pantry'}
                  className={`min-h-11 px-3 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 ${
                    inputMode === 'pantry'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  From My Pantry
                </button>
              </div>
              {inputMode === 'pantry' && (
                <PantryPhotoInventory
                  disabled={isGenerating}
                  onUseInventory={(inventoryText) => {
                    setIngredients(inventoryText);
                    setOriginalNutrition(null);
                    setDetectedAdditives([]);

                  }}
                />
              )}
              <Textarea
                aria-label={inputMode === 'pantry' ? 'Ingredients in your pantry or refrigerator' : 'Processed food ingredient list'}
                placeholder={
                  inputMode === 'pantry'
                    ? "What's in your fridge or pantry?\nExample: chicken thighs, spinach, rice, eggs, cheddar cheese, garlic..."
                    : 'Enter ingredients from your processed food package...\nExample: enriched flour, sugar, palm oil, artificial flavoring, etc.'
                }
                value={ingredients}
                onChange={(e) => setIngredients(e?.target?.value ?? '')}
                rows={6}
                className="resize-none"
                disabled={isGenerating}
              />
              {inputMode === 'label' && (
                <OriginalNutritionForm
                  value={originalNutrition}
                  onChange={(value) => {
                    setOriginalNutrition(value);
                    if (resultContext?.source === 'label' && resultContext.originalIngredients === ingredients) {
                      setResultContext({ ...resultContext, originalNutrition: value });
                      setIsSaved(false);
                    }
                  }}
                  disabled={isBusy}
                />
              )}
              {!ingredients?.trim() && inputMode === 'label' && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={tryExample}
                    disabled={isBusy}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    No label handy? Try the guided demo
                  </button>
                </div>
              )}
              {inputMode === 'pantry' && ingredients?.trim() && (
                <PantryIdeaCard
                  ingredients={ingredients}
                  onChoose={generatePantryIdea}
                  disabled={isGenerating}
                />
              )}
              <Button
                onClick={() => generateRecipe()}
                className="min-h-11 w-full bg-emerald-700 hover:bg-emerald-800 text-white focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                disabled={isGenerating || !ingredients?.trim()}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating Recipe...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    {inputMode === 'pantry' ? 'Cook From What I Have' : 'Generate Fresh Recipe'}
                  </>
                )}
              </Button>
            </TabsContent>

            {/* Voice Chat Tab */}
            <TabsContent value="voice" className="space-y-4">
              <VoiceChat
                onIngredientExtracted={(extractedIngredients) => {
                  setIngredients(extractedIngredients);
                  setOriginalNutrition(null);
                  setInputMode('pantry');
                  setActiveTab('generate');
                }}
              />
            </TabsContent>

            {/* Barcode Scanner Tab */}
            <TabsContent value="barcode" className="space-y-4">
              <BarcodeScanner
                onIngredientsExtracted={(extractedIngredients, _productName, nutritionFacts) => {
                  setIngredients(extractedIngredients);
                  setOriginalNutrition(nutritionFacts ?? null);
                  setInputMode('label');
                  setActiveTab('generate');
                }}
              />
            </TabsContent>

            {/* Import Tab */}
            <TabsContent value="import" className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">
                  Recipe URL
                </label>
                <Input
                  type="url"
                  placeholder="https://www.example.com/recipe"
                  value={recipeUrl}
                  onChange={(e) => setRecipeUrl(e?.target?.value ?? '')}
                  disabled={isImporting}
                />
                <p className="text-xs text-gray-500">
                  Paste a link from popular recipe websites like AllRecipes, Food Network, etc.
                </p>
              </div>
              <Button
                onClick={importRecipe}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={isImporting || !recipeUrl?.trim()}
              >
                {isImporting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Importing Recipe...
                  </>
                ) : (
                  <>
                    <LinkIcon className="mr-2 h-4 w-4" />
                    Import Recipe
                  </>
                )}
              </Button>
            </TabsContent>

            {/* Photo Tab */}
            <TabsContent value="photo" className="space-y-4">
              <div className="space-y-4">
                {/* Image Preview or Upload Area */}
                {!imagePreview ? (
                  <div
                    onDragEnter={(event) => {
                      event.preventDefault();
                      if (!isBusy) setIsPhotoDragging(true);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDragLeave={() => setIsPhotoDragging(false)}
                    onDrop={handleImageDrop}
                    className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                      isPhotoDragging
                        ? 'border-emerald-600 bg-emerald-50'
                        : 'border-gray-300 bg-white'
                    }`}
                  >
                    <Camera className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                      Snap to Recipe
                    </h3>
                    <p className="text-sm text-gray-500 mb-4">
                      Take a photo, choose a file, or drag and drop an ingredient label here.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 justify-center">
                      <Button
                        type="button"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => document.getElementById('photo-camera')?.click()}
                        disabled={isExtracting || isGenerating}
                      >
                        <Camera className="mr-2 h-4 w-4" />
                        Take Photo
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="border-emerald-600 text-emerald-600 hover:bg-emerald-50"
                        onClick={() => document.getElementById('photo-upload')?.click()}
                        disabled={isExtracting || isGenerating}
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Upload Photo
                      </Button>
                    </div>
                    {/* capture forces the camera on phones; the plain input allows gallery/files */}
                    <input
                      id="photo-camera"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                    <input
                      id="photo-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                    <p className="text-xs text-gray-400 mt-4">
                      Supports JPG, PNG, HEIC. Max size 20MB
                    </p>
                    {/* Nothing to scan right now? Don't dead-end the first visit —
                        one click shows the full additives-reveal on a demo label */}
                    <button
                      type="button"
                      onClick={tryExample}
                      disabled={isBusy}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" />
                      No label handy? See an example transformation
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative rounded-lg overflow-hidden border border-gray-200">
                      <img
                        src={imagePreview}
                        alt="Recipe preview"
                        className="w-full h-auto max-h-96 object-contain bg-gray-50"
                      />
                      <Button
                        variant="destructive"
                        size="icon"
                        className="absolute top-2 right-2"
                        onClick={clearImage}
                        disabled={isExtracting || isGenerating}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1"
                        onClick={() => document.getElementById('photo-recamera')?.click()}
                        disabled={isExtracting || isGenerating}
                      >
                        <Camera className="mr-2 h-4 w-4" />
                        Retake Photo
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1"
                        onClick={() => document.getElementById('photo-reupload')?.click()}
                        disabled={isExtracting || isGenerating}
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Different Photo
                      </Button>
                      <input
                        id="photo-recamera"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleImageSelect}
                        className="hidden"
                      />
                      <input
                        id="photo-reupload"
                        type="file"
                        accept="image/*"
                        onChange={handleImageSelect}
                        className="hidden"
                      />
                      <Button
                        onClick={extractRecipeFromPhoto}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        disabled={isExtracting || isGenerating}
                      >
                        {isExtracting ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Reading Ingredients...
                          </>
                        ) : isGenerating ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Creating Recipe...
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-2 h-4 w-4" />
                            Generate Recipe
                          </>
                        )}
                      </Button>
                    </div>

                    {/* Photo-fail recovery — never dead-end a scan */}
                    {photoError && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="font-medium text-amber-800">{photoError}</p>
                            <ul className="mt-2 text-sm text-amber-700 space-y-1 list-disc list-inside">
                              <li>Get close so the ingredient list fills the frame</li>
                              <li>Flatten the label and avoid glare or shadows</li>
                              <li>Make sure the small print is in focus</li>
                            </ul>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Button
                            type="button"
                            onClick={extractRecipeFromPhoto}
                            disabled={isExtracting || isGenerating}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Sparkles className="mr-2 h-4 w-4" />
                            Try This Photo Again
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setPhotoError(null);
                              clearImage();
                              setActiveTab('barcode');
                            }}
                            className="flex-1 border-emerald-600 text-emerald-600 hover:bg-emerald-50"
                          >
                            <ScanBarcode className="mr-2 h-4 w-4" />
                            Try Barcode Instead
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Honest elapsed feedback with a user-controlled cancel path. */}
      {isBusy && (!recipe || isGenerating || isExtracting) && (
        <Card className="shadow-lg border-0 bg-white" role="status" aria-live="polite">
          <CardContent className="py-10">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="relative">
                <div className="h-14 w-14 rounded-full border-4 border-emerald-100" />
                <Loader2 className="h-14 w-14 text-emerald-700 animate-spin motion-reduce:animate-none absolute inset-0" aria-hidden="true" />
                <Sparkles className="h-6 w-6 text-orange-600 absolute inset-0 m-auto" aria-hidden="true" />
              </div>
              <p className="text-lg font-medium text-gray-900">
                {loadingMessages[loadingStep]}
              </p>
              <p className="text-sm font-medium text-gray-700">
                Elapsed: {Math.floor(loadingElapsed / 60)}:{String(loadingElapsed % 60).padStart(2, '0')}
              </p>
              <p className="max-w-md text-sm text-gray-600">
                Generation time varies with recipe complexity. The elapsed clock is exact; no finish time is promised.
              </p>
              {isGenerating && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={cancelGeneration}
                  disabled={isCanceling}
                  className="min-h-11 border-gray-400 text-gray-800 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-800 focus-visible:ring-offset-2"
                >
                  <Ban className="mr-2 h-4 w-4" aria-hidden="true" />
                  {isCanceling ? 'Canceling…' : 'Cancel generation'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {limitMessage && (
        <section
          ref={limitRef}
          tabIndex={-1}
          role="alert"
          className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 focus:outline-none sm:p-5"
        >
          <p className="font-semibold text-emerald-950">{limitMessage}</p>
          {recipe && !isSaved ? (
            <p className="text-sm text-emerald-900">Your current recipe is still here. Saving it does not use another recipe.</p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            {recipe && !isSaved ? (
              <Button
                type="button"
                variant="outline"
                onClick={saveRecipe}
                disabled={isSaving || isLoadingNutrition || isLoadingCost}
                className="min-h-11 border-emerald-700 text-emerald-800 hover:bg-emerald-100"
              >
                <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save this recipe'}
              </Button>
            ) : null}
            <Link href="/pricing" className="inline-flex min-h-11 items-center justify-center rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              See Premium
            </Link>
          </div>
          <FreeHomemadeLink texts={[ingredients]} />
        </section>
      )}

      {/* Recipe Display */}
      {recipe && (
        <Card
          ref={resultRef}
          tabIndex={-1}
          aria-labelledby="generated-recipe-title"
          className="shadow-lg border-0 bg-white scroll-mt-4 focus:outline-none"
        >
          <CardHeader className="bg-gradient-to-r from-emerald-50 to-orange-50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle id="generated-recipe-title" className="min-w-0 break-words text-xl text-gray-900 sm:text-2xl">{recipe?.title}</CardTitle>
              <Button
                onClick={saveRecipe}
                variant="outline"
                disabled={isSaving || isGenerating || isExtracting || isImporting || isLoadingNutrition || isLoadingCost || isRegeneratingWithSubstitute || isAdaptingImport}
                className="min-h-11 w-full border-emerald-700 text-emerald-800 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 sm:w-auto"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    {isLoadingNutrition || isLoadingCost ? 'Finishing estimates…' : 'Save Recipe'}
                  </>
                )}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            {isImportedRecipe && (
              <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div>
                  <h3 className="font-semibold text-emerald-950">Adapt this imported recipe</h3>
                  <p className="text-sm text-emerald-900">Use each ingredient’s Substitute or Remove control below. The full ingredients, directions, quantities, and times are updated together for review. Nothing changes until an adaptation succeeds, and nothing is saved until you choose Save Recipe.</p>
                </div>
                {importReviewNotes ? <p role="status" className="whitespace-pre-line rounded-lg bg-white p-3 text-sm text-amber-900">{importReviewNotes}</p> : null}
                <div className="rounded-lg bg-white p-3 text-sm text-gray-700">
                  <p className="font-medium">Apply my saved preferences to this recipe only</p>
                  <p>Allergies to avoid: {foodPreferences?.allergies.join(', ') || 'none saved'}</p>
                  <p>Dislikes: {foodPreferences?.dislikedIngredients.join(', ') || 'none saved'}</p>
                  <p>Likes that may guide a substitute: {foodPreferences?.likedIngredients.join(', ') || 'none saved'}</p>
                  <Input className="mt-2" value={oneRecipeDiet} onChange={(event) => setOneRecipeDiet(event.target.value)} placeholder="Optional one-recipe request, e.g. vegetarian" disabled={isAdaptingImport} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void adaptImportedRecipe({ type: 'preferences', oneRecipeDiet })} disabled={isAdaptingImport || !foodPreferences}>
                    {isAdaptingImport ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Adapting…</> : 'Apply my preferences — this recipe only'}
                  </Button>
                  {isAdaptingImport ? <Button type="button" variant="outline" onClick={() => importAdaptationAbortRef.current?.abort()}>Cancel adaptation</Button> : null}
                  <Button type="button" variant="outline" disabled={isAdaptingImport || !importSourceSnapshot} onClick={() => {
                    if (!importSourceSnapshot) return;
                    setRecipe(structuredClone(importSourceSnapshot));
                    setAppliedDietaryTags(importSourceSnapshot.dietaryTags ?? []);
                    setNutrition(null); setIsSaved(false); setSavedRecipeId(null);
                    setImportReviewNotes('Restored the faithful imported source. Review it before saving.');
                  }}>Revert to imported source</Button>
                </div>
                <p className="text-xs text-emerald-900">Imported-recipe adaptations do not use another monthly recipe generation. Always review the adapted recipe and product labels; allergy checks are bounded safeguards, not a medical guarantee.</p>
              </section>
            )}
            {isDemoRun && (
              <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-950">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Demo result ready</p>
                  <p className="mt-1 text-sm leading-6">
                    Compare the detected label items with the generated fresh ingredients below. Save only if you want this example in your account.
                  </p>
                </div>
              </div>
            )}

            <RecipePresentation
              recipe={recipe}
              dietaryTags={appliedDietaryTags}
              comparison={comparisonSnapshot}
              isLoadingNutrition={isLoadingNutrition}
              onDeleteIngredient={isSaving ? undefined : handleDeleteIngredient}
              onSubstituteIngredient={isSaving ? undefined : handleSubstituteIngredient}
              isRegeneratingWithSubstitute={isRegeneratingWithSubstitute}
              substituteName={substitutionInfo?.substitute}
            />

            {/* Dietary Customization Buttons */}
            {!isImportedRecipe && <div className="pt-6 border-t">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Customize This Recipe</h3>
              
              <p className="-mt-2 mb-4 text-sm text-gray-600">
                Each customization makes a new recipe and uses one of your monthly recipes.
              </p>

              {/* Preset Dietary Options */}
              <div className="flex flex-wrap gap-3 mb-4">
                {dietaryButtons?.map?.((button) => (
                  <Button
                    key={button?.value}
                    onClick={() => generateRecipe(button?.value)}
                    variant="outline"
                    disabled={isGenerating}
                    className="border-orange-500 text-orange-600 hover:bg-orange-50"
                  >
                    {button?.label}
                  </Button>
                ))}
              </div>

              {/* Custom Customization Input */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">
                  Or type your own customization:
                </label>
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g., Make it spicier, Add more protein, Use less salt..."
                    value={customCustomization}
                    onChange={(e) => setCustomCustomization(e.target.value)}
                    disabled={isGenerating}
                    className="flex-1"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customCustomization.trim()) {
                        generateRecipe(customCustomization);
                      }
                    }}
                  />
                  <Button
                    onClick={() => {
                      if (customCustomization.trim()) {
                        generateRecipe(customCustomization);
                        setCustomCustomization('');
                      }
                    }}
                    disabled={isGenerating || !customCustomization.trim()}
                    className="bg-orange-600 hover:bg-orange-700 text-white"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Customizing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-2 h-4 w-4" />
                        Apply
                      </>
                    )}
                  </Button>
                </div>
                <p className="text-xs text-gray-500">
                  Describe any changes you&apos;d like to make to this recipe
                </p>
              </div>
            </div>}

            {resultContext?.source === 'label' ? <FreeHomemadeLink onlyMatch texts={[recipe.title]} /> : null}

            <section className="rounded-xl border border-orange-200 bg-orange-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <div>
                <h3 className="font-semibold text-orange-950">Cooking for a dog too?</h3>
                <p className="mt-1 text-sm text-orange-900">
                  Cheffo Doggo calculates dog-safe calories, portions, and weekly batch amounts from a dog&rsquo;s profile.
                </p>
              </div>
              <a
                href="https://cheffodoggo.com/?src=recipe-reborn"
                className="mt-3 inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 sm:mt-0"
              >
                Try Cheffo Doggo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </section>

            {isSaved && (
              <section aria-labelledby="recipe-next-steps" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <h3 id="recipe-next-steps" className="text-lg font-semibold text-emerald-950">
                  Recipe saved. Keep the plan moving.
                </h3>
                <p className="mt-1 text-sm text-emerald-900">
                  Choose the next step—nothing else is created automatically.
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <Link href="/collections" className="flex min-h-11 items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
                    <FolderPlus className="h-4 w-4 shrink-0" aria-hidden="true" /> Add to a collection
                  </Link>
                  <Link href="/meal-planner" className="flex min-h-11 items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
                    <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" /> Plan a meal
                  </Link>
                  {savedRecipeId && recipe ? (
                    <PantryCheckDialog
                      recipeId={savedRecipeId}
                      recipeTitle={recipe.title}
                      ingredients={recipe.freshIngredients}
                    />
                  ) : null}
                </div>
              </section>
            )}
          </CardContent>
        </Card>
      )}

      {/* Save Recipe Prompt Dialog */}
      <AlertDialog open={showSavePrompt} onOpenChange={setShowSavePrompt}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5 text-emerald-600" />
              Save Your Recipe?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Would you like to save &quot;{recipe?.title}&quot; to your recipe collection? You can access it anytime from your Recipes page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Save Later</AlertDialogCancel>
            <AlertDialogAction
              onClick={saveRecipe}
              disabled={isSaving || isLoadingNutrition || isLoadingCost || isRegeneratingWithSubstitute}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  {isLoadingNutrition || isLoadingCost ? 'Finishing estimates…' : 'Save Now'}
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </fieldset>
  );
}
