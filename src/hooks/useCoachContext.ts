import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { getActivityInRange, getFoodLogsInRange, getHydration } from '../lib/db';
import { aggregateCalories, buildDateRange, normalizeSeries, todayKey } from '../lib/analytics';
import { ACTIVITIES, computeCompensation, mergeBurned } from '../lib/compensation';
import { useHealthSync } from './useHealthSync';
import type { CoachContext } from '../lib/ai';
import type { FoodLog } from '../types/database';

/**
 * What Ustad knows about the user's day: the same numbers Home shows.
 *
 * The queries use Home's exact keys and functions, so both screens share one
 * cache (logging a meal anywhere invalidates ['foodLogs'] and both update), and
 * the kcal-left figure goes through the same `computeCompensation` as Home's
 * Budget card. Everything is re-read when the chat screen comes into focus.
 */
export function useCoachContext() {
  const { user, profile } = useAuth();
  const uid = user?.id;
  const today = todayKey();
  const trendDates = buildDateRange(7);
  const trendStart = trendDates[0];
  const trendEnd = trendDates[trendDates.length - 1];

  const foodLogs = useQuery({
    queryKey: ['foodLogs', uid, today],
    queryFn: async (): Promise<FoodLog[]> => (uid ? getFoodLogsInRange(uid, today) : []),
    enabled: !!uid,
  });
  const hydration = useQuery({
    queryKey: ['hydration', uid, today],
    queryFn: async () => (uid ? getHydration(uid, today) : null),
    enabled: !!uid,
  });
  const trend = useQuery({
    queryKey: ['trends7d', uid],
    queryFn: async (): Promise<FoodLog[]> => (uid ? getFoodLogsInRange(uid, trendStart, trendEnd) : []),
    enabled: !!uid,
  });
  const activity = useQuery({
    queryKey: ['activity', uid, trendStart, trendEnd],
    queryFn: async () => (uid ? getActivityInRange(uid, trendStart, trendEnd) : []),
    enabled: !!uid,
  });
  const health = useHealthSync();

  const refetchFood = foodLogs.refetch;
  const refetchWater = hydration.refetch;
  const refetchTrend = trend.refetch;
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      refetchFood();
      refetchWater();
      refetchTrend();
    }, [uid, refetchFood, refetchWater, refetchTrend]),
  );

  const logs = foodLogs.data ?? [];
  const eaten = logs.reduce((sum, l) => sum + l.calories, 0);
  const macros = {
    protein: Math.round(logs.reduce((sum, l) => sum + (l.protein || 0), 0)),
    carbs: Math.round(logs.reduce((sum, l) => sum + (l.carbs || 0), 0)),
    fat: Math.round(logs.reduce((sum, l) => sum + (l.fat || 0), 0)),
  };

  // Same compensation inputs as Home (app/(tabs)/index.tsx).
  const days = normalizeSeries(aggregateCalories(trend.data || []), trendDates, (date) => ({
    date,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    meals: 0,
  }));
  const todaysManual = (activity.data || []).filter((a) => a.log_date === today);
  const manualBurned = (activity.data || []).reduce<Record<string, number>>((acc, a) => {
    acc[a.log_date] = (acc[a.log_date] || 0) + a.kcal;
    return acc;
  }, {});
  const healthToday = health.snapshot?.days.find((d) => d.date === today);
  const burnedByDay = mergeBurned(manualBurned, health.snapshot?.days ?? []);
  const comp = computeCompensation(
    profile?.daily_target_kcal || 2000,
    days
      .filter((d) => d.date !== today)
      .map((d) => ({ date: d.date, eaten: d.calories, logged: d.meals > 0, burned: burnedByDay[d.date] || 0 })),
    burnedByDay[today] || 0,
  );

  const workouts = health.snapshot?.workouts.length
    ? health.snapshot.workouts.map((w) => `${w.title}, ${w.minutes} min`)
    : todaysManual.map((a) => `${ACTIVITIES.find((x) => x.key === a.activity)?.label ?? a.activity}, ${a.minutes} min`);

  const context: CoachContext = {
    userName: profile?.display_name || undefined,
    remainingCalories: Math.round(comp.target - eaten),
    targetCalories: comp.target,
    todaysMacros: macros,
    goal: profile?.goal_type || undefined,
    waterCount: hydration.data?.count || 0,
    // Oldest first reads naturally: breakfast, lunch, dinner.
    meals: foodLogs.isFetched
      ? [...logs].reverse().map((l) => `${l.name} (${l.meal_type}, ${Math.round(l.calories)} kcal)`)
      : undefined,
    steps: healthToday?.steps,
    burnedCalories: comp.burnedToday || undefined,
    workouts,
  };

  return {
    context,
    ready: !!uid && foodLogs.isFetched,
    steps: healthToday?.steps ?? null,
  };
}
