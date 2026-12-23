import { identifyDish } from '../lib/recipe-variety';
import assert from 'node:assert/strict';
import { US_COOKING_MEASURES } from '../shared/cooking-measurements';
import { AI_CHAT_URL, MODEL_FAST, MODEL_SMART } from '../lib/ai';
import { generateValidatedPlan, MealPlanProviderError, MealPlanSafetyError } from '../lib/meal-plan-generation';
import { DAYS, validateMeal, validateMealPlan, type DayName } from '../lib/meal-plan-validation';

type Options = Parameters<typeof generateValidatedPlan>[0];
type ModelCall = { kind: 'plan' | 'repair'; model: string; prompt: string; day?: DayName };
type Reply = (call: ModelCall, index: number, signal?: AbortSignal | null) => Response | Promise<Response>;

const options: Options = {
  weekStartDate: '2026-09-28', dietaryPreferences: [], mealTypes: ['dinner'],
  servings: 2, allergies: ['fish'], dislikedIngredients: [],
};
const titles = [
  'Chicken broccoli bowl', 'Lentil tomato stew', 'Turkey sweet potato skillet',
  'Ginger tofu stir fry', 'Pork green bean supper', 'Black bean stuffed peppers',
  'Beef mushroom barley soup',
];

function meal(title: string) {
  return {
    title, ingredients: ['1 cup brown rice', '2 cups broccoli', '1 tablespoon olive oil'],
    instructions: `Cook the rice. Steam broccoli until tender and combine with olive oil. Plate as ${title}.`,
    prepTime: '5 min', cookTime: '25 min', servings: 2,
    dietaryTags: [], estimatedCalories: 450,
  };
}

function validPlan() {
  return DAYS.map((day, index) => ({ day, dinner: meal(titles[index]) }));
}

function invalidSlots(...days: DayName[]) {
  return validPlan().map((entry) => days.includes(entry.day)
    ? { ...entry, dinner: { ...entry.dinner, instructions: '' } }
    : entry);
}

function completion(value: unknown, finishReason = 'stop') {
  return contentCompletion(JSON.stringify(value), finishReason);
}

function contentCompletion(content: string, finishReason = 'stop') {
  return Response.json({ choices: [{ message: { content }, finish_reason: finishReason }] });
}

function validateResult(result: Awaited<ReturnType<typeof generateValidatedPlan>>, validationOptions = options) {
  // Independently revalidate the returned, normalized plan as the provider shape.
  const flattened = result.plan.map(({ day, meals }) => ({ day, ...meals }));
  const checked = validateMealPlan(flattened, validationOptions);
  assert.equal(checked.success, true, 'Generation returned an invalid or unsafe plan.');
  assert.equal(result.plan.length, 7);
  return result.plan;
}

async function withModel(reply: Reply, check: (calls: ModelCall[]) => Promise<void>) {
  const originalFetch = globalThis.fetch;
  const calls: ModelCall[] = [];
  let mockFailure: unknown;
  globalThis.fetch = async (input, init) => {
    try {
      assert.equal(String(input), AI_CHAT_URL, 'Only the expected AI request may be made.');
      assert.equal(init?.method, 'POST');
      assert.equal(typeof init.body, 'string');
      const body = JSON.parse(init.body as string) as {
        model: string; messages: Array<{ role: string; content: string }>;
      };
      const prompt = body.messages.find((message) => message.role === 'user')?.content ?? '';
      const repair = prompt.includes('Replace one rejected meal-plan entry');
      const day = repair ? prompt.match(/\bDay:\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)?.[1] as DayName | undefined : undefined;
      if (repair) assert.ok(day, 'A repair request must identify its requested day.');
      const call: ModelCall = { kind: repair ? 'repair' : 'plan', model: body.model, prompt, ...(day ? { day } : {}) };
      calls.push(call);
      return await reply(call, calls.length - 1, init.signal);
    } catch (error) {
      // A production retry must not hide a broken test fixture/assertion.
      if (error instanceof assert.AssertionError) mockFailure = error;
      throw error;
    }
  };
  try {
    await check(calls);
    if (mockFailure) throw mockFailure;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

let cases = 0;
async function test(name: string, run: () => Promise<void>) {
  await run();
  cases += 1;
  console.log(`PASS ${name}`);
}

async function main() {
  await test('Metric cooking quantities repair only the rejected meal while legacy previews stay saveable', () => withModel(call => {
    assert.ok(call.prompt.includes(US_COOKING_MEASURES));
    if (call.kind === 'plan') {
      const plan = validPlan(); plan[2].dinner.ingredients = ['200g chicken breast'];
      assert.equal(validateMeal(plan[2].dinner, options).success, true, 'Legacy save validation must remain compatible');
      return completion(plan);
    }
    assert.equal(call.day, 'wednesday');
    assert.ok(call.prompt.includes('metric_units'));
    return completion({ ...meal('Chicken sweet potato skillet'), ingredients: ['7 oz chicken breast', '1 cup diced sweet potato'] });
  }, async calls => {
    const result = await generateValidatedPlan(options);
    assert.equal(validateMealPlan(result.plan.map(({day,meals})=>({day,...meals})),{...options,usMeasures:true}).success,true);
    assert.equal(calls.length,2);
  }));
  await test('Metric quantities in instructions are rejected after allergy checks', async () => {
    const candidate={...meal('Chicken skillet'),instructions:'Add 100 ml water and simmer.'};
    const invalid=validateMeal(candidate,{...options,usMeasures:true});
    assert.equal(invalid.success,false);
    if(!invalid.success) assert.equal(invalid.error.code,'metric_units');
    const unsafe=validateMeal({...candidate,ingredients:['200g salmon']},{...options,usMeasures:true});
    assert.equal(unsafe.success,false);
    if(!unsafe.success) assert.equal(unsafe.error.code,'allergen_detected');
  });
  await test('Valid plan needs no repair', () => withModel(() => completion(validPlan()), async (calls) => {
    validateResult(await generateValidatedPlan(options));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kind, 'plan');
  }));

  await test('A dish from a previous generation is replaced before the plan is returned', () => withModel(
    call => call.kind === 'plan' ? completion(validPlan()) : completion(meal('Herbed pumpkin polenta')),
    async calls => {
      const recent = identifyDish(meal(titles[0]));
      const result = await generateValidatedPlan({ ...options, recentRecipes: [recent] });
      assert.equal(result.plan[0].meals.dinner?.title, 'Herbed pumpkin polenta');
      assert.equal(calls.length, 2);
      assert.ok(calls.every(call => call.prompt.includes(recent.title)));
    },
  ));

  const brokenRepairs: Array<[string, () => Response]> = [
    ['malformed replacement JSON', () => contentCompletion('{"title":"Incomplete",')],
    ['empty replacement content', () => contentCompletion('')],
    // Complete JSON with a truncation marker must still be rejected.
    ['truncated replacement content', () => completion(meal('Truncated answer must not survive'), 'length')],
  ];
  for (const [label, brokenReply] of brokenRepairs) {
    await test(`${label} recovers through a safe repair`, () => withModel((call) => {
      if (call.kind === 'plan') return completion(invalidSlots('wednesday'));
      assert.equal(call.day, 'wednesday');
      return call.model === MODEL_FAST ? brokenReply() : completion(meal('Squash risotto'));
    }, async (calls) => {
      const result = validateResult(await generateValidatedPlan(options));
      assert.equal(result[2].meals.dinner?.title, 'Squash risotto');
      assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
      assert.equal(calls.filter((call) => call.kind === 'repair' && call.model === MODEL_FAST).length, 1);
      assert.equal(calls.filter((call) => call.kind === 'repair' && call.model === MODEL_SMART).length, 1);
    }));
  }

  const initialFailures: Array<[string, () => Response | Promise<Response>]> = [
    ['429', () => new Response('', { status: 429 })],
    ['502', () => new Response('', { status: 502 })],
    ['transport rejection', () => Promise.reject(new TypeError('Synthetic network interruption'))],
    ['malformed response envelope', () => new Response('not-json', { status: 200 })],
    ['malformed plan JSON', () => contentCompletion('[{"day":"monday"')],
    ['empty plan content', () => contentCompletion('')],
    ['truncated plan content', () => completion(validPlan(), 'length')],
  ];
  for (const [label, failure] of initialFailures) {
    await test(`Initial ${label} retries within the two-plan budget`, () => withModel((call, index) => {
      assert.equal(call.kind, 'plan');
      return index === 0 ? failure() : completion(validPlan());
    }, async (calls) => {
      validateResult(await generateValidatedPlan(options));
      assert.equal(calls.length, 2);
    }));
  }

  for (const phase of ['initial', 'repair'] as const) {
    await test(`${phase} authentication 401 fails fast`, () => withModel((call) => {
      if (phase === 'repair' && call.kind === 'plan') return completion(invalidSlots('monday'));
      return new Response('', { status: 401 });
    }, async (calls) => {
      await assert.rejects(() => generateValidatedPlan(options));
      assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
      assert.equal(calls.filter((call) => call.kind === 'repair').length, phase === 'repair' ? 1 : 0);
    }));
  }

  await test('Repeated provider errors stop after two plan attempts', () => withModel(
    () => new Response('', { status: 502 }),
    async (calls) => {
      await assert.rejects(() => generateValidatedPlan(options), (error: unknown) => error instanceof MealPlanProviderError);
      assert.equal(calls.length, 2);
    },
  ));

  await test('Repeated malformed repairs fail closed without an unbounded retry loop', () => withModel(
    (call) => call.kind === 'plan'
      ? completion(invalidSlots('wednesday'))
      : contentCompletion('{"title":'),
    async (calls) => {
      await assert.rejects(() => generateValidatedPlan(options), (error: unknown) => error instanceof MealPlanProviderError);
      assert.equal(calls.filter((call) => call.kind === 'plan').length, 2);
      assert.ok(calls.length <= 6);
    },
  ));

  await test('Provider deadline signal aborts requests and exhausts bounded retries', async () => {
    const originalTimeout = AbortSignal.timeout;
    const budgets: number[] = [];
    // Accelerate the real signal mechanism; no 120-second wall-clock wait.
    AbortSignal.timeout = (milliseconds: number) => {
      budgets.push(milliseconds);
      const controller = new AbortController();
      queueMicrotask(() => controller.abort(new DOMException('Synthetic deadline', 'TimeoutError')));
      return controller.signal;
    };
    try {
      await withModel((_call, _index, signal) => {
        assert.ok(signal, 'Every provider request needs its deadline signal.');
        return new Promise<Response>((_resolve, reject) => {
          if (signal.aborted) reject(signal.reason);
          else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      }, async (calls) => {
        await assert.rejects(() => generateValidatedPlan(options), (error: unknown) => error instanceof MealPlanProviderError);
        assert.equal(calls.length, 2);
        assert.equal(budgets.length, 2);
        assert.ok(budgets.every((milliseconds) => milliseconds > 0 && milliseconds <= 120_000));
      });
    } finally {
      AbortSignal.timeout = originalTimeout;
    }
  });

  await test('Repeated unsafe meals fail closed within a bounded request budget', () => withModel((call) => {
    const unsafeMeal = (title: string) => ({ ...meal(title), ingredients: ['8 oz salmon', '1 cup rice'] });
    if (call.kind === 'plan') return completion(DAYS.map((day, index) => ({ day, dinner: unsafeMeal(titles[index]) })));
    return completion(unsafeMeal(`Unsafe salmon ${call.day}`));
  }, async (calls) => {
    await assert.rejects(() => generateValidatedPlan(options), (error: unknown) => error instanceof MealPlanSafetyError);
    assert.ok(calls.filter((call) => call.kind === 'plan').length <= 2);
    assert.ok(calls.length <= 30, 'Two plan attempts and two repair passes per seven slots are the maximum.');
  }));

  await test('Successful fast repairs survive another slot failing and recovering', () => withModel((call) => {
    if (call.kind === 'plan') return completion(invalidSlots('wednesday', 'friday'));
    if (call.day === 'wednesday') {
      assert.equal(call.model, MODEL_FAST, 'A successful repaired slot should not be regenerated.');
      return completion(meal('Squash risotto'));
    }
    assert.equal(call.day, 'friday');
    return call.model === MODEL_FAST
      ? contentCompletion('{"title":')
      : completion(meal('Cabbage chickpea skillet'));
  }, async (calls) => {
    const plan = validateResult(await generateValidatedPlan(options));
    assert.equal(plan[2].meals.dinner?.title, 'Squash risotto');
    assert.equal(plan[4].meals.dinner?.title, 'Cabbage chickpea skillet');
    assert.equal(plan[0].meals.dinner?.title, titles[0], 'Unrejected meals must be preserved.');
    assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
    assert.equal(calls.filter((call) => call.kind === 'repair').length, 3);
  }));

  await test('Expanded exclusions reach both phases without weakening validation', async () => {
    const aliasOptions: Options = { ...options, allergies: ['shellfish'], dislikedIngredients: ['scrambled eggs'] };
    const initial = validPlan();
    initial[2].dinner = { ...meal('Rice supper'), ingredients: ['8 oz shrimp', '1 cup rice'] };
    const unsafeRepair = { ...meal('Egg breakfast'), ingredients: ['2 scrambled eggs', '1 slice toast'] };
    const allergyGuard = validateMeal(initial[2].dinner, aliasOptions);
    const dislikeGuard = validateMeal(unsafeRepair, aliasOptions);
    assert.equal(allergyGuard.success, false, 'The existing expanded allergy guard must stay active.');
    assert.equal(dislikeGuard.success, false, 'The existing expanded dislike guard must stay active.');
    if (!allergyGuard.success) assert.equal(allergyGuard.error.code, 'allergen_detected');
    if (!dislikeGuard.success) assert.equal(dislikeGuard.error.code, 'disliked_ingredient');
    await withModel((call) => {
      const exclusions = call.prompt.match(/Validation also excludes these ingredient names and aliases: ([^\n]+?)\. Use alternatives;/)?.[1]
        .split(',').map((term) => term.trim());
      assert.ok(exclusions, `${call.kind} prompt is missing the validator's expanded exclusions.`);
      for (const term of ['shellfish', 'shrimp', 'scrambled eggs', 'scrambled egg']) {
        assert.ok(exclusions.includes(term), `${call.kind} prompt omitted the blocked alias ${term}.`);
      }
      if (call.kind === 'plan') return completion(initial);
      assert.equal(call.day, 'wednesday');
      return completion(call.model === MODEL_FAST ? unsafeRepair : meal('Squash risotto'));
    }, async (calls) => {
      const plan = validateResult(await generateValidatedPlan(aliasOptions), aliasOptions);
      assert.equal(plan[2].meals.dinner?.title, 'Squash risotto');
      assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
      assert.deepEqual(calls.filter((call) => call.kind === 'repair').map((call) => call.model), [MODEL_FAST, MODEL_SMART]);
    });
  });

  await test('Later duplicate repairs exclude the earlier chosen replacement', () => withModel((call) => {
    if (call.kind === 'plan') {
      const duplicated = validPlan();
      duplicated[1].dinner = meal(titles[0]);
      duplicated[2].dinner = meal(titles[0]);
      return completion(duplicated);
    }
    assert.equal(call.model, MODEL_FAST);
    if (call.day === 'tuesday') return completion(meal('Squash risotto'));
    assert.equal(call.day, 'wednesday');
    const excludedTitles = call.prompt.match(/Do not reuse or lightly rename any of these recipe titles: ([^\n]+)/)?.[1] ?? '';
    assert.ok(excludedTitles.includes('Squash risotto'), 'The second replacement must know the first replacement title.');
    return completion(meal('Lemon chickpea salad'));
  }, async (calls) => {
    const plan = validateResult(await generateValidatedPlan(options));
    assert.equal(plan[1].meals.dinner?.title, 'Squash risotto');
    assert.equal(plan[2].meals.dinner?.title, 'Lemon chickpea salad');
    assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
    assert.equal(calls.filter((call) => call.kind === 'repair').length, 2);
  }));

  let inFlight = 0;
  let peakInFlight = 0;
  await test('Seven needed repairs never exceed four concurrent provider requests', () => withModel(async (call) => {
    if (call.kind === 'plan') return completion(invalidSlots(...DAYS));
    assert.equal(call.model, MODEL_FAST);
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 5));
      return completion(meal(titles[DAYS.indexOf(call.day!)]));
    } finally {
      inFlight -= 1;
    }
  }, async (calls) => {
    validateResult(await generateValidatedPlan(options));
    assert.equal(calls.filter((call) => call.kind === 'repair').length, 7);
    assert.ok(peakInFlight <= 4, `Observed ${peakInFlight} concurrent repair requests.`);
    assert.equal(inFlight, 0);
  }));

  await test('Safety diagnostics expose slots and codes without recipe content', () => withModel((call) => {
    const unsafe = { ...meal('Private rejected title'), ingredients: ['2 cups salmon'] };
    return completion(call.kind === 'plan' ? DAYS.map(day => ({ day, dinner: unsafe })) : unsafe);
  }, async () => {
    await assert.rejects(generateValidatedPlan(options), error => {
      assert.ok(error instanceof MealPlanSafetyError);
      assert.equal(error.phase, 'smart_repair');
      assert.equal(error.failures.length, 7);
      assert.ok(error.failures.every(failure => failure.code === 'allergen_detected' && failure.mealType === 'dinner'));
      assert.doesNotMatch(JSON.stringify(error), /salmon|Private rejected title/);
      return true;
    });
  }));

  await test('Missing day diagnostics survive without unnecessary slot repairs', () => withModel(() => completion(validPlan().slice(0, 6)), async calls => {
    await assert.rejects(generateValidatedPlan(options), error => {
      assert.ok(error instanceof MealPlanSafetyError);
      assert.equal(error.phase, 'initial');
      assert.ok(error.failures.some(failure => failure.code === 'wrong_day_count'));
      assert.ok(error.failures.some(failure => failure.code === 'missing_day'));
      return true;
    });
    assert.equal(calls.length, 2);
    assert.ok(calls.every(call => call.kind === 'plan'));
  }));

  await test('Repair HTTP failures are counted separately from content rejection', () => withModel(call => call.kind === 'plan'
    ? completion(invalidSlots('wednesday')) : new Response(null, { status: 502 }), async () => {
    await assert.rejects(generateValidatedPlan(options), error => {
      assert.ok(error instanceof MealPlanProviderError);
      assert.equal(error.failureKind, 'repair_unavailable');
      return true;
    });
  }));

  await test('Replacement instructions identify only that slot rejection', () => withModel(call => {
    if (call.kind === 'plan') {
      const plan = validPlan();
      plan[0].dinner.ingredients = ['2 cups salmon'];
      plan[2].dinner = meal(titles[1]);
      return completion(plan);
    }
    const codes = call.prompt.match(/Rejected checks for this slot: ([^.]+)\./)?.[1];
    if (call.day === 'monday') { assert.equal(codes, 'allergen_detected'); return completion(meal('Quinoa pumpkin bake')); }
    assert.equal(call.day, 'wednesday');
    assert.equal(codes, 'duplicate_meal');
    return completion(meal('White bean cabbage skillet'));
  }, async () => { validateResult(await generateValidatedPlan(options)); }));

  await test('Unreadable final plan clears stale validation diagnostics', () => withModel(call => {
    if (call.kind === 'plan' && call.prompt.includes('Your previous response was rejected')) return contentCompletion('[{"day":"monday"');
    return completion(validPlan().slice(0, 6));
  }, async () => {
    await assert.rejects(generateValidatedPlan(options), error => {
      assert.ok(error instanceof MealPlanProviderError);
      assert.equal(error.failureKind, 'malformed');
      return true;
    });
  }));

  await test('Olives dislike: repeated olive oil repairs see the rejected lines and the dislike stays enforced', async () => {
    const oliveOptions: Options = { ...options, dislikedIngredients: ['Olives'] };
    const withOil = (title: string, oil: string) => ({ ...meal(title), ingredients: ['1 cup brown rice', '2 cups broccoli', oil], instructions: `Cook the rice. Steam broccoli and toss with the oil. Plate as ${title}.` });
    const oliveDays: DayName[] = ['monday', 'tuesday', 'thursday', 'saturday', 'sunday'];
    const fastTitles = ['Herb chicken orzo', 'Paprika pork rice', 'Lentil carrot pie', 'Beef zucchini kebabs', 'Turkey potato tray'];
    const smartTitles = ['Squash risotto', 'Cabbage chickpea skillet', 'White bean cabbage skillet', 'Quinoa pumpkin bake', 'Lemon chickpea salad'];
    // The validator must keep rejecting olive oil for an olives dislike.
    const guard = validateMeal(withOil('Oily bowl', '1 tablespoon olive oil'), oliveOptions);
    assert.equal(guard.success, false);
    if (!guard.success) assert.equal(guard.error.code, 'disliked_ingredient');
    assert.equal(validateMeal(withOil('Canola bowl', '1 tablespoon canola oil'), oliveOptions).success, true);
    await withModel((call) => {
      assert.match(call.prompt, /Because olive is excluded, olive oil is also rejected: never use olive oil; use a permitted cooking fat/);
      if (call.kind === 'plan') {
        return completion(DAYS.map((day, index) => ({ day, dinner: withOil(titles[index], oliveDays.includes(day) ? '1 tablespoon olive oil' : '1 tablespoon canola oil') })));
      }
      assert.ok(call.day && oliveDays.includes(call.day));
      assert.match(call.prompt, /untrusted recipe data/);
      assert.match(call.prompt, /Rejection reasons: \["The meal contains a disliked ingredient\."\]/);
      const flagged = call.prompt.match(/Ingredient lines that matched an excluded food: (\[[^\n]*?\])\./)?.[1];
      assert.ok(flagged, 'Repair must name the concrete rejected ingredient line.');
      if (call.model === MODEL_FAST) {
        assert.deepEqual(JSON.parse(flagged), ['1 tablespoon olive oil']);
        // Reproduce the production failure: the fast repair repeats olive oil.
        return completion(withOil(fastTitles[oliveDays.indexOf(call.day)], '2 teaspoons olive oil'));
      }
      // Smart repair sees the fast repair's own rejected line, not the original.
      assert.deepEqual(JSON.parse(flagged), ['2 teaspoons olive oil']);
      assert.match(call.prompt, /Rejected ingredient lines: \["1 cup brown rice","2 cups broccoli","2 teaspoons olive oil"\]/);
      return completion(withOil(smartTitles[oliveDays.indexOf(call.day)], '1 tablespoon avocado oil'));
    }, async (calls) => {
      const plan = validateResult(await generateValidatedPlan(oliveOptions), oliveOptions);
      assert.ok(plan.every(({ meals }) => !/olive/i.test(JSON.stringify(meals.dinner))));
      assert.equal(calls.filter((call) => call.kind === 'plan').length, 1);
      assert.equal(calls.filter((call) => call.kind === 'repair' && call.model === MODEL_FAST).length, 5);
      assert.equal(calls.filter((call) => call.kind === 'repair' && call.model === MODEL_SMART).length, 5);
    });
  });

  await test('Olive oil instruction is absent without an olive exclusion', () => withModel((call) => {
    assert.doesNotMatch(call.prompt, /olive oil is also rejected/);
    return completion(validPlan());
  }, async () => { validateResult(await generateValidatedPlan(options)); }));

  console.log(`Meal-plan generation: ${cases} isolated cases passed; mocked provider only, no database or live API.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
