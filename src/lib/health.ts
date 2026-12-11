/**
 * Health Data Sync (P2 Final) — read-only access to Android Health Connect.
 *
 * Health Connect is where Google Fit, Samsung Health and watches write their
 * data. It only exists in a custom Android build: in Expo Go, on iOS and on web
 * every call here reports `unsupported` and the UI hides itself.
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildDateRange, dateKey, dayBounds } from './analytics';

export type HealthStatus = 'unsupported' | 'unavailable' | 'disconnected' | 'connected';

export interface HealthDay {
  date: string; // YYYY-MM-DD local
  steps: number;
  kcal: number;
  /** True when no calorie data was recorded and `kcal` was derived from steps. */
  estimated: boolean;
}

export type WorkoutKind = 'walk' | 'run' | 'cycle' | 'gym' | 'swim' | 'other';

export interface Workout {
  id: string;
  kind: WorkoutKind;
  title: string;
  startedAt: string;
  minutes: number;
  kcal: number | null;
}

export interface WeightPoint {
  date: string;
  kg: number;
  at: string;
}

export interface HealthSnapshot {
  /** Last 7 local days, oldest first; the last entry is today. */
  days: HealthDay[];
  workouts: Workout[]; // today only
  weights: WeightPoint[]; // last 30 days, one per day, oldest first
  syncedAt: number;
}

export const HEALTH_GOALS = { steps: 10000, kcal: 400, minutes: 30 } as const;

const PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'Weight' },
] as const;

type HealthConnect = typeof import('react-native-health-connect');

// Loaded lazily: the native module is missing in Expo Go and importing it there
// would crash the whole app.
function loadModule(): HealthConnect | null {
  if (Platform.OS !== 'android') return null;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  try {
    return require('react-native-health-connect') as HealthConnect;
  } catch {
    return null;
  }
}

// Opt-in is stored per account, so a second user on the same phone does not
// silently inherit the first user's health data.
const optInKey = (uid: string) => `@pakalorie_health_connected_${uid}`;

async function grantedTypes(hc: HealthConnect): Promise<Set<string>> {
  const granted = await hc.getGrantedPermissions();
  return new Set(
    granted.filter((p) => p.accessType === 'read').map((p) => p.recordType as string),
  );
}

export async function getHealthStatus(uid: string): Promise<HealthStatus> {
  const hc = loadModule();
  if (!hc) return 'unsupported';
  if ((await hc.getSdkStatus()) !== hc.SdkAvailabilityStatus.SDK_AVAILABLE) return 'unavailable';
  await hc.initialize();
  if ((await AsyncStorage.getItem(optInKey(uid))) !== 'true') return 'disconnected';
  return (await grantedTypes(hc)).size > 0 ? 'connected' : 'disconnected';
}

/** Shows the system permission sheet. Returns false if nothing was granted. */
export async function connectHealth(uid: string): Promise<boolean> {
  const hc = loadModule();
  if (!hc) return false;
  await hc.initialize();
  await hc.requestPermission([...PERMISSIONS]);
  const ok = (await grantedTypes(hc)).size > 0;
  if (ok) await AsyncStorage.setItem(optInKey(uid), 'true');
  return ok;
}

export async function disconnectHealth(uid: string): Promise<void> {
  await AsyncStorage.removeItem(optInKey(uid));
  // Android applies the revoke on next app start; the opt-in flag above stops
  // reads immediately.
  await loadModule()?.revokeAllPermissions();
}

export function openHealthSettings(): void {
  loadModule()?.openHealthConnectSettings();
}

const between = (startTime: string, endTime: string) => ({
  operator: 'between' as const,
  startTime,
  endTime,
});

/** Rough kcal from steps: about 35 kcal per 1000 steps at 70 kg. */
export const estimateKcalFromSteps = (steps: number, weightKg?: number | null): number =>
  Math.round(steps * (weightKg && weightKg > 0 ? weightKg : 70) * 0.0005);

function describeWorkout(hc: HealthConnect, type: number): { kind: WorkoutKind; title: string } {
  const T = hc.ExerciseType;
  if (type === T.WALKING) return { kind: 'walk', title: 'Walk' };
  if (type === T.RUNNING || type === T.RUNNING_TREADMILL) return { kind: 'run', title: 'Run' };
  if (type === T.BIKING || type === T.BIKING_STATIONARY) return { kind: 'cycle', title: 'Cycling' };
  if (type === T.STRENGTH_TRAINING || type === T.WEIGHTLIFTING) return { kind: 'gym', title: 'Gym' };
  if (type === T.SWIMMING_POOL) return { kind: 'swim', title: 'Swim' };
  if (type === T.CRICKET) return { kind: 'other', title: 'Cricket' };
  return { kind: 'other', title: 'Workout' };
}

export async function readHealthSnapshot(weightKg?: number | null): Promise<HealthSnapshot> {
  const hc = loadModule();
  if (!hc) throw new Error('Health Connect is not available on this device.');
  await hc.initialize();
  const allowed = await grantedTypes(hc);

  const activeKcal = async (start: string, end: string): Promise<number> => {
    if (!allowed.has('ActiveCaloriesBurned')) return 0;
    const res = await hc.aggregateRecord({
      recordType: 'ActiveCaloriesBurned',
      timeRangeFilter: between(start, end),
    });
    return Math.round(res.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0);
  };

  const dates = buildDateRange(7);
  const days = await Promise.all(
    dates.map(async (date): Promise<HealthDay> => {
      const { start, end } = dayBounds(date);
      const steps = allowed.has('Steps')
        ? (await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter: between(start, end) }))
            .COUNT_TOTAL ?? 0
        : 0;
      const recorded = await activeKcal(start, end);
      const estimated = recorded === 0 && steps > 0;
      return {
        date,
        steps,
        kcal: estimated ? estimateKcalFromSteps(steps, weightKg) : recorded,
        estimated,
      };
    }),
  );

  let workouts: Workout[] = [];
  if (allowed.has('ExerciseSession')) {
    const { start, end } = dayBounds(dates[dates.length - 1]);
    const { records } = await hc.readRecords('ExerciseSession', {
      timeRangeFilter: between(start, end),
      ascendingOrder: false,
    });
    workouts = await Promise.all(
      records.map(async (r, i): Promise<Workout> => {
        const { kind, title } = describeWorkout(hc, r.exerciseType);
        const kcal = await activeKcal(r.startTime, r.endTime);
        return {
          id: r.metadata?.id ?? `${r.startTime}-${i}`,
          kind,
          title: r.title || title,
          startedAt: r.startTime,
          minutes: Math.round((Date.parse(r.endTime) - Date.parse(r.startTime)) / 60000),
          kcal: kcal > 0 ? kcal : null,
        };
      }),
    );
  }

  let weights: WeightPoint[] = [];
  if (allowed.has('Weight')) {
    const month = buildDateRange(30);
    const { start, end } = dayBounds(month[0], month[month.length - 1]);
    const { records } = await hc.readRecords('Weight', {
      timeRangeFilter: between(start, end),
      ascendingOrder: true,
    });
    // Ascending order, so the last reading of each day wins.
    const byDay = new Map<string, WeightPoint>();
    records.forEach((r) => {
      const date = dateKey(r.time);
      byDay.set(date, { date, kg: Math.round(r.weight.inKilograms * 10) / 10, at: r.time });
    });
    weights = [...byDay.values()];
  }

  return { days, workouts, weights, syncedAt: Date.now() };
}
