import React, { useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { CaretLeftIcon, CaretRightIcon, ChatsCircleIcon } from 'phosphor-react-native';
import { useTheme } from '../../src/contexts/ThemeContext';
import { useAuth } from '../../src/contexts/AuthContext';
import { FontFamily } from '../../src/constants/fonts';
import { listChatSessions } from '../../src/lib/db';
import { formatWhen } from '../../src/components/chat/ChatParts';

interface StoredMessage {
  role: 'user' | 'assistant';
  text: string;
  at?: string;
}

/** Past Ustad conversations (last 30 days), newest first. Tap one to reopen it. */
export default function ChatHistoryScreen() {
  const { colors, accent, accentDeep } = useTheme();
  const { user } = useAuth();
  const { current } = useLocalSearchParams<{ current?: string }>();

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['chatSessions', user?.id],
    queryFn: () => (user ? listChatSessions(user.id) : Promise.resolve([])),
    enabled: !!user,
  });
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const muted = { fontFamily: FontFamily.geistRegular, fontSize: 13, color: colors.text.tertiary };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.primary }}
      contentContainerStyle={{ padding: 20, paddingTop: 60, paddingBottom: 130, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={accentDeep} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}>
          <CaretLeftIcon size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 17, color: colors.text.primary }}>Past chats</Text>
        <View style={{ width: 24 }} />
      </View>

      <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 40, lineHeight: 44, color: colors.text.primary, marginTop: 8, marginBottom: 6 }}>
        Your talks{'\n'}with Ustad
      </Text>

      {isLoading && <ActivityIndicator color={accentDeep} style={{ marginTop: 40 }} />}

      {!isLoading && !data?.length && (
        <View style={{ backgroundColor: colors.surface.secondary, borderRadius: 24, padding: 22, alignItems: 'center', gap: 10, boxShadow: `0 10px 30px ${accent}30` }}>
          <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: '#DDF3E7', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 18px ${accent}70` }}>
            <ChatsCircleIcon size={28} color={accentDeep} weight="duotone" />
          </View>
          <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 16, color: colors.text.primary }}>Start your first chat</Text>
          <Text style={{ ...muted, textAlign: 'center' }}>Your conversations with Ustad show up here for 30 days.</Text>
        </View>
      )}

      {data?.map((s, i) => {
        const msgs = (s.messages as unknown as StoredMessage[]) || [];
        const title = msgs.find((m) => m.role === 'user')?.text ?? 'Chat with Ustad';
        const last = msgs[msgs.length - 1];
        const when = last?.at ?? s.created_at;
        const isCurrent = s.id === current;
        return (
          <Animated.View key={s.id} entering={FadeInUp.delay(i * 50).duration(260)}>
            <TouchableOpacity
              onPress={() => router.navigate({ pathname: '/(tabs)/chat', params: { session: s.id } })}
              accessibilityRole="button"
              accessibilityLabel={`Open chat: ${title}`}
              style={{
                backgroundColor: colors.surface.secondary,
                borderRadius: 22,
                paddingVertical: 15,
                paddingHorizontal: 18,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderWidth: isCurrent ? 1.5 : 0,
                borderColor: accent,
                boxShadow: isCurrent ? `0 0 20px ${accent}55` : `0 8px 24px ${accent}26`,
              }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: FontFamily.geistMedium, fontSize: 15, color: colors.text.primary }}>
                    {title}
                  </Text>
                  {isCurrent && (
                    <View style={{ backgroundColor: '#DDF3E7', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                      <Text style={{ fontFamily: FontFamily.geistMedium, fontSize: 11, color: '#006D3D' }}>Current</Text>
                    </View>
                  )}
                </View>
                {last?.role === 'assistant' && (
                  <Text numberOfLines={1} style={{ ...muted, color: colors.text.secondary }}>
                    {last.text}
                  </Text>
                )}
                <Text style={muted}>
                  {when ? formatWhen(when, false) : ''}, {msgs.length} message{msgs.length === 1 ? '' : 's'}
                </Text>
              </View>
              <CaretRightIcon size={18} color={colors.text.tertiary} />
            </TouchableOpacity>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}
