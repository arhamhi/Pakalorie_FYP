import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ArrowClockwiseIcon, WifiSlashIcon } from 'phosphor-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { FontFamily } from '../../constants/fonts';

/** Same dark-green hero palette as the Activity screen. */
export const HERO = { bg: '#00331F', muted: '#A9D9BF', bright: '#6CFFB0' };

const serif = (size: number, color: string) => ({
  fontFamily: FontFamily.instrumentSerif,
  fontSize: size,
  lineHeight: Math.round(size * 1.12),
  color,
});

/** "Today at a glance" strip: proves to the user that Ustad sees their data. */
export function TodayStrip({
  kcalLeft,
  protein,
  water,
  steps,
}: {
  kcalLeft: number;
  protein: number;
  water: number;
  steps: number | null;
}) {
  const over = kcalLeft < 0;
  const stats: { value: string; label: string; bright?: boolean; glow?: boolean }[] = [
    { value: Math.abs(kcalLeft).toLocaleString('en-US'), label: over ? 'kcal over' : 'kcal left', glow: true },
    { value: `${protein}g`, label: 'protein' },
    { value: `${water}/8`, label: 'water' },
  ];
  if (steps != null) {
    stats.push({
      value: steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(steps),
      label: 'steps',
      bright: true,
    });
  }
  return (
    <View
      accessible
      accessibilityLabel={`Today: ${stats.map((s) => `${s.value} ${s.label}`).join(', ')}`}
      style={{
        backgroundColor: HERO.bg,
        borderRadius: 24,
        paddingVertical: 14,
        paddingHorizontal: 18,
        flexDirection: 'row',
        justifyContent: 'space-between',
        boxShadow: '0 12px 30px rgba(0,109,61,0.4), 0 0 22px rgba(75,224,150,0.22)',
      }}
    >
      {stats.map((s) => (
        <View key={s.label}>
          <Text
            style={{
              ...serif(26, over && s.glow ? '#FFB4AB' : s.bright ? HERO.bright : '#FFFFFF'),
              ...(s.glow
                ? { textShadowColor: 'rgba(75,224,150,0.7)', textShadowRadius: 16, textShadowOffset: { width: 0, height: 0 } }
                : {}),
            }}
          >
            {s.value}
          </Text>
          <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 11, color: HERO.muted }}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Bubble({ role, text }: { role: 'user' | 'assistant'; text: string }) {
  const { colors, accent } = useTheme();
  const mine = role === 'user';
  return (
    <Animated.View
      entering={FadeInUp.duration(280)}
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '82%',
        backgroundColor: mine ? accent : colors.surface.secondary,
        borderRadius: 20,
        borderBottomRightRadius: mine ? 6 : 20,
        borderBottomLeftRadius: mine ? 20 : 6,
        paddingHorizontal: 15,
        paddingVertical: 11,
        marginBottom: 8,
        boxShadow: mine ? `0 8px 20px ${accent}55` : `0 6px 18px ${accent}24`,
      }}
    >
      <Text
        selectable
        style={{
          fontFamily: FontFamily.geistRegular,
          fontSize: 15,
          lineHeight: 22,
          color: mine ? '#FFFFFF' : colors.text.primary,
        }}
      >
        {text}
      </Text>
    </Animated.View>
  );
}

function Dot({ delay, color }: { delay: number; color: string }) {
  const v = useSharedValue(0.3);
  useEffect(() => {
    v.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(1, { duration: 380 }), withTiming(0.3, { duration: 380 })), -1),
    );
  }, [delay, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 3 }] }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

export function TypingDots() {
  const { colors, accent } = useTheme();
  return (
    <Animated.View
      entering={FadeInUp.duration(200)}
      accessibilityLabel="Ustad is typing"
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        gap: 5,
        backgroundColor: colors.surface.secondary,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 15,
        marginBottom: 8,
        boxShadow: `0 6px 18px ${accent}24`,
      }}
    >
      {[0, 160, 320].map((d) => (
        <Dot key={d} delay={d} color={accent} />
      ))}
    </Animated.View>
  );
}

export function ErrorBubble({ onRetry }: { onRetry: () => void }) {
  return (
    <Animated.View entering={FadeInUp.duration(220)} style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
      <TouchableOpacity
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Couldn't reach Ustad. Retry"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: '#FFF0F0',
          borderRadius: 20,
          borderBottomLeftRadius: 6,
          paddingHorizontal: 15,
          paddingVertical: 11,
          boxShadow: '0 6px 18px rgba(186,26,26,0.15)',
        }}
      >
        <WifiSlashIcon size={16} color="#BA1A1A" />
        <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 14, color: '#BA1A1A' }}>
          Couldn't reach Ustad.
        </Text>
        <ArrowClockwiseIcon size={14} color="#BA1A1A" weight="bold" />
        <Text style={{ fontFamily: FontFamily.geistSemiBold, fontSize: 14, color: '#BA1A1A' }}>Retry</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export function SuggestionChip({ text, onPress, delay = 0 }: { text: string; onPress: () => void; delay?: number }) {
  const { colors, accent } = useTheme();
  return (
    <Animated.View entering={FadeInUp.delay(delay).duration(260)}>
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        style={{
          backgroundColor: colors.surface.secondary,
          borderRadius: 999,
          paddingHorizontal: 14,
          paddingVertical: 9,
          boxShadow: `0 0 14px ${accent}38`,
        }}
      >
        <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 13, color: colors.text.primary }}>{text}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export function TimeLabel({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text
      style={{
        alignSelf: 'center',
        fontFamily: FontFamily.geistRegular,
        fontSize: 12,
        color: colors.text.tertiary,
        marginVertical: 8,
      }}
    >
      {text}
    </Text>
  );
}

/** "Today, 1:32 PM" / "Yesterday, 9:05 PM" / "Mon 8 Dec, 4:10 PM". */
export function formatWhen(iso: string, withTime = true): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86_400_000);
  const day =
    days === 0
      ? 'Today'
      : days === 1
        ? 'Yesterday'
        : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  return withTime ? `${day}, ${time}` : day;
}
