import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BarbellIcon,
  BicycleIcon,
  CaretLeftIcon,
  ClockIcon,
  FireIcon,
  HeartbeatIcon,
  PersonSimpleRunIcon,
  PersonSimpleSwimIcon,
  PersonSimpleWalkIcon,
} from 'phosphor-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { FontFamily } from '../../constants/fonts';
import { HEALTH_GOALS, type HealthSnapshot, type WeightPoint, type WorkoutKind } from '../../lib/health';

const HERO = { bg: '#00331F', muted: '#A9D9BF', bar: '#1F8A57', bright: '#6CFFB0' };
const BAR_AREA = 140;

const WORKOUT_ICONS: Record<WorkoutKind, typeof BarbellIcon> = {
  walk: PersonSimpleWalkIcon,
  run: PersonSimpleRunIcon,
  cycle: BicycleIcon,
  gym: BarbellIcon,
  swim: PersonSimpleSwimIcon,
  other: HeartbeatIcon,
};

interface Props {
  snapshot: HealthSnapshot;
  refreshing: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onDisconnect: () => void;
}

export function ActivityView({ snapshot, refreshing, onBack, onRefresh, onDisconnect }: Props) {
  const { colors, accentDeep } = useTheme();
  const today = snapshot.days[snapshot.days.length - 1];
  const maxSteps = Math.max(HEALTH_GOALS.steps, ...snapshot.days.map((d) => d.steps));
  const minutes = snapshot.workouts.reduce((sum, w) => sum + w.minutes, 0);
  const goalPct = Math.round((today.steps / HEALTH_GOALS.steps) * 100);

  const serif = (size: number, color: string = colors.text.primary) => ({
    fontFamily: FontFamily.instrumentSerif,
    fontSize: size,
    lineHeight: Math.round(size * 1.12),
    color,
  });
  const body = { fontFamily: FontFamily.geistMedium, fontSize: 15, color: colors.text.primary };
  const muted = { fontFamily: FontFamily.geistRegular, fontSize: 13, color: colors.text.tertiary };
  const card = { backgroundColor: colors.surface.secondary, borderRadius: 24, padding: 18 };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.primary }}
      contentContainerStyle={{ padding: 20, paddingTop: 60, paddingBottom: 130, gap: 20 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentDeep} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}>
          <CaretLeftIcon size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={{ ...body, fontSize: 17 }}>Activity</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.surface.secondary,
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 6,
            boxShadow: '0 0 16px rgba(27,173,102,0.35)',
          }}
        >
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#1BAD66', boxShadow: '0 0 8px 2px rgba(27,173,102,0.8)' }} />
          <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 12, color: accentDeep }}>Synced</Text>
        </View>
      </View>

      {/* Steps hero + 7-day chart */}
      <View
        style={{
          backgroundColor: HERO.bg,
          borderRadius: 30,
          padding: 22,
          boxShadow: '0 14px 36px rgba(0,109,61,0.45), 0 0 24px rgba(75,224,150,0.25)',
        }}
      >
        <Text style={{ ...muted, color: HERO.muted }}>Steps today</Text>
        <Text
          style={{
            ...serif(64, '#FFFFFF'),
            marginTop: 4,
            textShadowColor: 'rgba(75,224,150,0.7)',
            textShadowRadius: 24,
            textShadowOffset: { width: 0, height: 0 },
          }}
        >
          {today.steps.toLocaleString('en-US')}
        </Text>
        <Text style={{ ...muted, color: HERO.muted }}>
          {goalPct}% of your {HEALTH_GOALS.steps.toLocaleString('en-US')} goal
        </Text>
        <View style={{ flexDirection: 'row', marginTop: 22 }}>
          {snapshot.days.map((day) => {
            const isToday = day.date === today.date;
            const [y, m, d] = day.date.split('-').map(Number);
            return (
              <View
                key={day.date}
                style={{ flex: 1, alignItems: 'center', gap: 10 }}
                accessible
                accessibilityLabel={`${day.date}: ${day.steps} steps`}
              >
                <View style={{ height: BAR_AREA, justifyContent: 'flex-end' }}>
                  <View
                    style={{
                      width: 14,
                      borderRadius: 7,
                      height: Math.max(6, (day.steps / maxSteps) * BAR_AREA),
                      backgroundColor: isToday ? HERO.bright : HERO.bar,
                      boxShadow: isToday
                        ? '0 0 8px #6CFFB0, 0 0 22px rgba(108,255,176,0.85)'
                        : '0 0 10px rgba(75,224,150,0.45)',
                    }}
                  />
                </View>
                <Text style={{ ...muted, fontSize: 11, color: isToday ? HERO.bright : HERO.muted }}>
                  {'SMTWTFS'[new Date(y, m - 1, d).getDay()]}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 16 }}>
        <StatCard
          value={today.kcal}
          label={today.estimated ? 'kcal burned (from steps)' : 'kcal burned'}
          icon={<FireIcon size={22} color="#C6403F" weight="duotone" />}
          chip="#FFE5E5"
          glow="255,107,107"
        />
        <StatCard
          value={minutes}
          label="workout minutes"
          icon={<ClockIcon size={22} color="#8A6D00" weight="duotone" />}
          chip="#FFF1C9"
          glow="255,193,7"
        />
      </View>

      <View style={{ gap: 12 }}>
        <Text style={{ ...body, marginLeft: 4 }}>Workouts</Text>
        {snapshot.workouts.length === 0 && (
          <View style={card}>
            <Text style={muted}>No workouts recorded today.</Text>
          </View>
        )}
        {snapshot.workouts.map((w) => {
          const Icon = WORKOUT_ICONS[w.kind];
          return (
            <View
              key={w.id}
              style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 14, boxShadow: '0 8px 26px rgba(27,173,102,0.2)' }}
            >
              <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#DDF3E7', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 16px rgba(27,173,102,0.45)' }}>
                <Icon size={22} color="#006D3D" weight="duotone" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={body} numberOfLines={1}>{w.title}</Text>
                <Text style={muted}>
                  {new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}, {w.minutes} min
                </Text>
              </View>
              {w.kcal != null && (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={serif(22)}>{w.kcal}</Text>
                  <Text style={muted}>kcal</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>

      <WeightCard weights={snapshot.weights} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6 }}>
        <Text style={muted}>
          Health Connect, synced {new Date(snapshot.syncedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        </Text>
        <TouchableOpacity onPress={onDisconnect} accessibilityRole="button" hitSlop={12}>
          <Text style={{ ...muted, color: '#BA1A1A' }}>Disconnect</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function StatCard({ value, label, icon, chip, glow }: { value: number; label: string; icon: React.ReactNode; chip: string; glow: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface.secondary, borderRadius: 24, padding: 18, boxShadow: `0 10px 30px rgba(${glow},0.3)` }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: chip, alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 16px rgba(${glow},0.5)` }}>
        {icon}
      </View>
      <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 36, lineHeight: 40, color: colors.text.primary, marginTop: 14 }}>
        {value}
      </Text>
      <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 13, color: colors.text.tertiary }}>{label}</Text>
    </View>
  );
}

function WeightCard({ weights }: { weights: WeightPoint[] }) {
  const { colors, accentDeep } = useTheme();
  const [width, setWidth] = useState(0);
  const latest = weights[weights.length - 1];
  const muted = { fontFamily: FontFamily.geistRegular, fontSize: 13, color: colors.text.tertiary };
  const cardStyle = {
    backgroundColor: colors.surface.secondary,
    borderRadius: 24,
    padding: 22,
    boxShadow: '0 10px 32px rgba(27,173,102,0.25)',
  };

  if (!latest) {
    return (
      <View style={cardStyle}>
        <Text style={muted}>No weight recorded in Health Connect in the last 30 days.</Text>
      </View>
    );
  }

  const change = Math.round((latest.kg - weights[0].kg) * 10) / 10;
  const ChangeIcon = change > 0 ? ArrowUpIcon : ArrowDownIcon;
  const H = 60;
  const PAD = 8;
  const min = Math.min(...weights.map((w) => w.kg));
  const range = Math.max(...weights.map((w) => w.kg)) - min || 1;
  const points = weights.map((w, i) => ({
    x: PAD + (i / Math.max(1, weights.length - 1)) * (width - PAD * 2),
    y: PAD + (1 - (w.kg - min) / range) * (H - PAD * 2),
  }));
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const end = points[points.length - 1];

  return (
    <View style={cardStyle}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View>
          <Text style={muted}>Weight</Text>
          <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 36, lineHeight: 42, color: colors.text.primary }}>
            {latest.kg} kg
          </Text>
        </View>
        {change !== 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#DDF3E7', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
            <ChangeIcon size={13} color={accentDeep} weight="bold" />
            <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 12, color: '#006D3D' }}>{Math.abs(change)} kg</Text>
          </View>
        )}
      </View>
      {weights.length > 1 && (
        <View style={{ marginTop: 16, height: H }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <Svg width={width} height={H}>
              {[12, 8].map((w) => (
                <Path key={w} d={path} stroke="#1BAD66" strokeWidth={w} strokeOpacity={0.15} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              ))}
              <Path d={path} stroke="#1BAD66" strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <Circle cx={end.x} cy={end.y} r={8} fill="#6CFFB0" fillOpacity={0.4} />
              <Circle cx={end.x} cy={end.y} r={5} fill="#6CFFB0" stroke="#1BAD66" strokeWidth={2} />
            </Svg>
          )}
        </View>
      )}
    </View>
  );
}
