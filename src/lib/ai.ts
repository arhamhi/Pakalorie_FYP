/**
 * Ustad chat, the Home advice line, Create Custom Meal and the scan fallback.
 * These used to call Gemini from the phone with a client-side key. They now
 * call the backend (`/ai/*`), which runs Claude with the server's key, so the
 * app needs no AI key at all. Function names and shapes are unchanged.
 */
import { ApiError, fetchWithTimeout, inferMimeType, unwrapEnvelope } from './api';

const AI_TIMEOUT_MS = 30_000;
const VISION_TIMEOUT_MS = 45_000;
const FALLBACK_ADVICE = 'Lage raho, consistency is key!';

export interface FoodIdentificationResult {
  name: string;
  nameUrdu?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  servingSize: string;
  confidence: number;
  alternatives?: {
    name: string;
    // The /ai/identify fallback supplies a calorie estimate; the /recognize
    // path supplies a confidence score instead. Either (or neither) may be present.
    calories?: number;
    confidence?: number;
  }[];
  notes?: string;
}

/** Chat turn as stored by the chat screen. `model` = Ustad's reply. */
export interface ChatMessage {
  role: 'user' | 'model';
  parts: { text: string }[];
}

interface NutritionEstimateWire {
  name: string;
  name_urdu?: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number | null;
  serving_size: string;
  confidence: number;
  alternatives?: { name: string; calories?: number | null }[];
  notes?: string | null;
}

function fromWire(data: NutritionEstimateWire): FoodIdentificationResult {
  return {
    name: data.name || 'Unknown Food',
    nameUrdu: data.name_urdu ?? undefined,
    calories: Math.round(Math.max(0, data.calories || 0)),
    protein: Math.round(Math.max(0, data.protein || 0)),
    carbs: Math.round(Math.max(0, data.carbs || 0)),
    fat: Math.round(Math.max(0, data.fat || 0)),
    fiber: data.fiber == null ? undefined : Math.round(data.fiber),
    servingSize: data.serving_size || '1 serving',
    confidence: Math.min(1, Math.max(0, data.confidence || 0)),
    alternatives: data.alternatives?.map((alt) => ({
      name: alt.name,
      calories: alt.calories ?? undefined,
    })),
    notes: data.notes ?? undefined,
  };
}

async function postJson<T>(path: string, body: unknown, timeoutMs = AI_TIMEOUT_MS): Promise<T> {
  const response = await fetchWithTimeout(
    path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    timeoutMs,
  );
  return unwrapEnvelope<T>(response, path);
}

/** One-shot photo -> nutrition estimate (not DB-grounded). The scan screen
 * only uses this when the /recognize + /calories pipeline fails. */
export async function identifyFood(imageUri: string): Promise<FoodIdentificationResult> {
  const mime = inferMimeType(imageUri);
  const form = new FormData();
  form.append('image', {
    uri: imageUri,
    name: `scan.${mime.split('/')[1]}`,
    type: mime,
    // RN's FormData file part is not typed like the DOM's.
  } as unknown as Blob);
  const response = await fetchWithTimeout(
    '/ai/identify',
    { method: 'POST', body: form },
    VISION_TIMEOUT_MS,
  );
  return fromWire(await unwrapEnvelope<NutritionEstimateWire>(response, '/ai/identify'));
}

export interface CoachContext {
  userName?: string;
  remainingCalories?: number;
  targetCalories?: number;
  todaysMacros?: { protein: number; carbs: number; fat: number };
  goal?: string;
  waterCount?: number;
  /** "Chicken Karahi (lunch, 450 kcal)", one per logged meal today. */
  meals?: string[];
  steps?: number;
  burnedCalories?: number;
  /** "Gym, 45 min" */
  workouts?: string[];
}

/** The same facts as one short line. Sent in front of the user's message so the
 * coach knows them even on a server that predates the meals/steps/workouts
 * fields (pydantic drops unknown fields). The chat screen never shows it and it
 * is never stored in the history. Remove once the server has the new fields
 * everywhere. */
export function todayNote(c: CoachContext): string {
  // `meals` is undefined until today's logs have loaded: say nothing rather
  // than claim "none logged".
  const parts: string[] = [];
  if (c.meals) parts.push(`meals: ${c.meals.length ? c.meals.join('; ') : 'none logged yet'}`);
  if (c.targetCalories != null) parts.push(`target ${Math.round(c.targetCalories)} kcal`);
  if (c.steps != null) parts.push(`${c.steps} steps`);
  if (c.burnedCalories) parts.push(`${Math.round(c.burnedCalories)} kcal burned`);
  if (c.workouts?.length) parts.push(`workouts: ${c.workouts.join('; ')}`);
  return `[Today: ${parts.join(', ')}]`;
}

/** Ustad's reply as 1-3 short chat bubbles, in order. Throws when the server
 * cannot be reached, so the chat screen can offer a retry. */
export async function chatWithUstad(
  message: string,
  context: CoachContext,
  history: ChatMessage[] = [],
): Promise<string[]> {
  const data = await postJson<{ replies?: string[]; reply: string }>('/ai/chat', {
    message: `${todayNote(context)}\n${message}`.slice(0, 2000),
    context: {
      user_name: context.userName,
      remaining_calories: context.remainingCalories,
      target_calories: context.targetCalories,
      protein: context.todaysMacros?.protein,
      carbs: context.todaysMacros?.carbs,
      fat: context.todaysMacros?.fat,
      goal: context.goal,
      water_count: context.waterCount,
      meals: context.meals?.slice(0, 20),
      steps: context.steps,
      burned_calories: context.burnedCalories,
      workouts: context.workouts?.slice(0, 10),
      local_time: new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' }),
    },
    // Last 20 turns are plenty for context and keep the request small.
    history: history.slice(-20).map((turn) => ({
      role: turn.role === 'model' ? 'assistant' : 'user',
      text: turn.parts.map((p) => p.text).join('').slice(0, 4000),
    })),
  });
  const replies = (data.replies ?? [data.reply]).map((r) => r?.trim()).filter(Boolean);
  if (!replies.length) throw new ApiError('Ustad sent an empty reply', 502);
  return replies;
}

export async function generateMealFromDescription(
  name: string,
  description?: string,
): Promise<FoodIdentificationResult> {
  try {
    const data = await postJson<NutritionEstimateWire>('/ai/meal-estimate', {
      name,
      description: description?.trim() || undefined,
    });
    return fromWire(data);
  } catch (error) {
    console.error('Meal generation error:', error);
    throw error instanceof ApiError ? error : new Error('Could not estimate this meal.');
  }
}

export async function getUstadAdvice(context: {
  remainingCalories: number;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
  goal: string;
  waterCount: number;
}): Promise<string> {
  try {
    const data = await postJson<{ text: string }>('/ai/advice', {
      remaining_calories: context.remainingCalories,
      time_of_day: context.timeOfDay,
      goal: context.goal,
      water_count: context.waterCount,
    });
    return data.text?.trim() || FALLBACK_ADVICE;
  } catch {
    return FALLBACK_ADVICE;
  }
}
