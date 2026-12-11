/**
 * Calorie compensation (P2 Mid) — the only place the adjusted daily target is
 * computed.
 *
 *   target(today) = base + carryOver + burnedToday
 *
 * carryOver: for each of the last COMPENSATION_DAYS days that have food logged
 * (days with no logs are ignored; the user probably did not track them), the
 * surplus is `eaten - (base + burned that day)`. The summed surplus is spread
 * over the same number of days and subtracted from today's target, so eating
 * 600 kcal over spreads to -200 today. Under-eating adds allowance the same
 * way. The adjustment is capped at ±CAP_FRACTION of the base target.
 *
 * The divisor is always COMPENSATION_DAYS (3), NOT the number of days used: each
 * day's surplus is repaid at 1/3 per day while it stays in the 3-day window, so it
 * is fully repaid after 3 days. With only one logged day the adjustment is
 * therefore gentler (one third), by design.
 *
 * Burned calories come from Health Connect on days it has data, otherwise from
 * manual logs (MET x weight x time). See `mergeBurned`.
 */

export const COMPENSATION_DAYS = 3;
export const CAP_FRACTION = 0.15;
/** Safe minimum: compensation never pushes the target below this (or below the
 * user's own base target, if that is already lower). */
export const MIN_TARGET_KCAL = 1200;

export interface DayTotals {
  date: string; // YYYY-MM-DD local
  eaten: number;
  logged: boolean;
  burned: number;
}

export interface Compensation {
  base: number;
  carryOver: number; // negative = eat less today, positive = extra allowance
  burnedToday: number;
  target: number;
  capped: boolean;
  /** True when the safe minimum stopped the target from dropping further. */
  floored: boolean;
  daysUsed: number;
}

export const ACTIVITIES = [
  { key: 'walking', label: 'Walking', met: 3.5 },
  { key: 'running', label: 'Running', met: 9.8 },
  { key: 'cycling', label: 'Cycling', met: 7.5 },
  { key: 'gym', label: 'Gym', met: 5 },
  { key: 'swimming', label: 'Swimming', met: 7 },
  { key: 'sports', label: 'Cricket / football', met: 6 },
] as const;

export type ActivityKey = (typeof ACTIVITIES)[number]['key'];

/** kcal = MET x weight(kg) x hours. Falls back to 70 kg if weight is unknown. */
export function estimateBurn(key: ActivityKey, minutes: number, weightKg?: number | null): number {
  const met = ACTIVITIES.find((a) => a.key === key)?.met ?? 3.5;
  return Math.round(met * (weightKg && weightKg > 0 ? weightKg : 70) * (minutes / 60));
}

/** Synced calories REPLACE manual logs for the same day (adding them would count
 * one walk twice). Days without synced data keep the manual total. */
export function mergeBurned(
  manual: Record<string, number>,
  synced: { date: string; kcal: number }[],
): Record<string, number> {
  const out = { ...manual };
  synced.forEach((d) => {
    if (d.kcal > 0) out[d.date] = d.kcal;
  });
  return out;
}

/** `previous` = the days before today, any order. Today's burn is `burnedToday`. */
export function computeCompensation(
  base: number,
  previous: DayTotals[],
  burnedToday: number,
): Compensation {
  const used = [...previous]
    .filter((d) => d.logged)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, COMPENSATION_DAYS);

  const surplus = used.reduce((sum, d) => sum + (d.eaten - (base + d.burned)), 0);
  let carryOver = used.length ? -surplus / COMPENSATION_DAYS : 0;
  const cap = base * CAP_FRACTION;
  const capped = Math.abs(carryOver) > cap;
  carryOver = Math.round(Math.max(-cap, Math.min(cap, carryOver)));

  // Safe minimum: never go below MIN_TARGET_KCAL (or below the user's own base).
  const floor = Math.min(base, MIN_TARGET_KCAL);
  const target = Math.max(Math.round(base + carryOver + burnedToday), floor);
  const floored = base + carryOver + burnedToday < floor;
  if (floored) carryOver = target - base - burnedToday;

  return { base, carryOver, burnedToday, target, capped, floored, daysUsed: used.length };
}

/** One-line honest explanation for the UI. */
export function explainCompensation(c: Compensation, synced = false): string {
  const parts: string[] = [];
  if (c.carryOver !== 0) {
    parts.push(
      `${c.carryOver > 0 ? '+' : ''}${c.carryOver} kcal carried over from your last ${c.daysUsed} logged day${c.daysUsed === 1 ? '' : 's'}${c.capped ? ' (capped at 15%)' : ''}${c.floored ? `, held at the ${MIN_TARGET_KCAL} kcal safe minimum` : ''}`,
    );
  }
  if (c.burnedToday > 0) {
    parts.push(`+${c.burnedToday} kcal ${synced ? 'burned (synced)' : 'from logged activity'}`);
  }
  return parts.length ? `${c.base} base ${parts.join(', ')}.` : '';
}
