import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CaretLeftIcon, FireIcon, LockSimpleIcon, PersonSimpleWalkIcon, ScalesIcon } from 'phosphor-react-native';
import { FontFamily } from '../../constants/fonts';
import type { HealthStatus } from '../../lib/health';
import { ActivityRings, RING_COLORS } from './ActivityRings';

const MUTED = '#A9D9BF';
const TRACK = '#0B5C39';

const FEATURES = [
  { Icon: PersonSimpleWalkIcon, color: '#4BE096', label: 'Steps and workouts' },
  { Icon: FireIcon, color: '#FF8F8F', label: 'Calories burned' },
  { Icon: ScalesIcon, color: '#FFC107', label: 'Weight trend' },
];

const NOTES: Partial<Record<HealthStatus, string>> = {
  unsupported: 'Health sync needs the Pakalorie Android app build. It does not work in Expo Go or on iPhone.',
  unavailable: 'Health Connect is not set up on this phone. Install or update it from the Play Store, then come back.',
};

interface Props {
  status: HealthStatus;
  busy: boolean;
  message?: string | null;
  onConnect: () => void;
  onBack: () => void;
}

export function ConnectView({ status, busy, message, onConnect, onBack }: Props) {
  const note = NOTES[status] ?? message;
  const canConnect = status === 'disconnected';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#00331F' }}
      contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: 60, paddingBottom: 130 }}
    >
      <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}>
        <CaretLeftIcon size={24} color="#FFFFFF" />
      </TouchableOpacity>

      <View style={{ alignItems: 'center', marginTop: 24 }}>
        <ActivityRings
          size={170}
          stroke={14}
          rings={[
            { progress: 0.75, color: '#4BE096', track: TRACK },
            { progress: 0.65, color: RING_COLORS.kcal, track: TRACK },
            { progress: 0.8, color: RING_COLORS.minutes, track: TRACK },
          ]}
        />
        <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 40, lineHeight: 44, color: '#FFFFFF', textAlign: 'center', marginTop: 24 }}>
          Move more,{'\n'}eat smarter
        </Text>
        <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 15, lineHeight: 22, color: MUTED, textAlign: 'center', marginTop: 10 }}>
          Your calorie budget grows as you move. No typing.
        </Text>
      </View>

      <View style={{ gap: 12, marginTop: 28 }}>
        {FEATURES.map(({ Icon, color, label }) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: TRACK, borderRadius: 18, padding: 16 }}>
            <Icon size={22} color={color} weight="duotone" />
            <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 15, color: '#FFFFFF' }}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 'auto', paddingTop: 28, gap: 14 }}>
        {note ? (
          <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 14, lineHeight: 20, color: '#FFE08A', textAlign: 'center' }}>
            {note}
          </Text>
        ) : null}
        {canConnect && (
          <TouchableOpacity
            onPress={onConnect}
            disabled={busy}
            accessibilityRole="button"
            style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingVertical: 16, alignItems: 'center', boxShadow: '0 0 24px rgba(108,255,176,0.55)' }}
          >
            {busy ? (
              <ActivityIndicator color="#00331F" />
            ) : (
              <Text style={{ fontFamily: FontFamily.geistSemiBold, fontSize: 16, color: '#00331F' }}>Connect Health Connect</Text>
            )}
          </TouchableOpacity>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
          <LockSimpleIcon size={14} color={MUTED} />
          <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 12, color: MUTED }}>Read only. Disconnect any time.</Text>
        </View>
      </View>
    </ScrollView>
  );
}
