import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { todayKey } from '../lib/analytics';
import { saveSyncedWeight } from '../lib/db';
import {
  connectHealth,
  disconnectHealth,
  getHealthStatus,
  readHealthSnapshot,
  type HealthSnapshot,
  type HealthStatus,
} from '../lib/health';

interface HealthState {
  status: HealthStatus;
  snapshot: HealthSnapshot | null;
}

/** Health Connect status + today's data, shared by Home and the Activity screen.
 * Re-reads whenever either screen comes into focus. */
export function useHealthSync() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const uid = user?.id;

  const query = useQuery({
    queryKey: ['health', uid, todayKey()],
    enabled: !!uid,
    queryFn: async (): Promise<HealthState> => {
      const status = await getHealthStatus(uid!);
      if (status !== 'connected') return { status, snapshot: null };
      const snapshot = await readHealthSnapshot(profile?.current_weight_kg);
      // Copy weight into the app's own log so Trends picks it up. A failed
      // write must not hide the health data that was just read.
      Promise.all(snapshot.weights.map((w) => saveSyncedWeight(uid!, w.date, w.kg, w.at))).catch(
        (error) => console.warn('Could not save synced weight', error),
      );
      return { status, snapshot };
    },
  });

  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      if (uid) refetch();
    }, [uid, refetch]),
  );

  const run = async <T,>(action: () => Promise<T>): Promise<T> => {
    setBusy(true);
    try {
      return await action();
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['health', uid] });
      setBusy(false);
    }
  };

  return {
    status: query.data?.status ?? null,
    snapshot: query.data?.snapshot ?? null,
    error: query.error,
    refreshing: query.isFetching,
    busy,
    refresh: () => refetch(),
    connect: () => run(async () => (uid ? connectHealth(uid) : false)),
    disconnect: () => run(async () => (uid ? disconnectHealth(uid) : undefined)),
  };
}
