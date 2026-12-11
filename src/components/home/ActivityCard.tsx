import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CaretRightIcon } from 'phosphor-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { FontFamily } from '../../constants/fonts';
import { HEALTH_GOALS, type HealthSnapshot } from '../../lib/health';
import { ActivityRings, RING_COLORS } from '../health/ActivityRings';

/** Home summary of synced activity. Without a snapshot it invites the user to
 * connect. */
export function ActivityCard({ snapshot, onPress }: { snapshot: HealthSnapshot | null; onPress: () => void }) {
  const { colors, accentDeep } = useTheme();
  const today = snapshot?.days[snapshot.days.length - 1];
  const steps = today?.steps ?? 0;
  const kcal = today?.kcal ?? 0;
  const minutes = snapshot?.workouts.reduce((sum, w) => sum + w.minutes, 0) ?? 0;
  const muted = { fontFamily: FontFamily.geistRegular, fontSize: 13, color: colors.text.tertiary };

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={snapshot ? "Today's activity details" : 'Connect health data'}
      style={{
        backgroundColor: colors.surface.secondary,
        borderRadius: 24,
        padding: 20,
        marginBottom: 20,
        boxShadow: '0 10px 32px rgba(27,173,102,0.28)',
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: FontFamily.geistBold, fontSize: 18, color: colors.text.primary }}>
          {snapshot ? "Today's activity" : 'Connect health data'}
        </Text>
        <CaretRightIcon size={20} color={accentDeep} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 16 }}>
        <ActivityRings
          size={104}
          stroke={10}
          rings={[
            { progress: steps / HEALTH_GOALS.steps, color: RING_COLORS.steps, track: '#DDF3E7' },
            { progress: kcal / HEALTH_GOALS.kcal, color: RING_COLORS.kcal, track: '#FFE5E5' },
            { progress: minutes / HEALTH_GOALS.minutes, color: RING_COLORS.minutes, track: '#FFF1C9' },
          ]}
        />
        {snapshot ? (
          <View style={{ gap: 6 }}>
            {[
              { value: steps.toLocaleString('en-US'), label: 'steps', color: '#1BAD66' },
              { value: String(kcal), label: 'kcal burned', color: '#E5504F' },
              { value: String(minutes), label: 'workout min', color: '#B8860B' },
            ].map((row) => (
              <View key={row.label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 24, color: row.color }}>{row.value}</Text>
                <Text style={muted}>{row.label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ ...muted, flex: 1, lineHeight: 19 }}>
            Sync steps and calories burned so your daily budget updates by itself.
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}
