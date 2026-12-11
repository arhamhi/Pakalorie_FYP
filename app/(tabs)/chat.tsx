import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Keyboard, Platform } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChatCircleDotsIcon,
  ClockCounterClockwiseIcon,
  NotePencilIcon,
  PaperPlaneRightIcon,
} from 'phosphor-react-native';
import { useTheme } from '../../src/contexts/ThemeContext';
import { useAuth } from '../../src/contexts/AuthContext';
import { FontFamily } from '../../src/constants/fonts';
import {
  createChatSession,
  getChatSession,
  getLatestChatSession,
  updateChatSessionMessages,
  type ChatSession,
} from '../../src/lib/db';
import { chatWithUstad, type ChatMessage } from '../../src/lib/ai';
import { useCoachContext } from '../../src/hooks/useCoachContext';
import {
  Bubble,
  ErrorBubble,
  SuggestionChip,
  TimeLabel,
  TodayStrip,
  TypingDots,
  formatWhen,
} from '../../src/components/chat/ChatParts';
import type { Json } from '../../src/types/database';

/** Stored in chat_sessions.messages. `at` is missing on chats saved before P2 Final. */
interface Message {
  role: 'user' | 'assistant';
  text: string;
  at?: string;
}

type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

const getTimeOfDay = (): TimeOfDay => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
};

/** Prompts that fit the moment: time of day, what is left, water, goal, meals. */
function buildSuggestions(t: TimeOfDay, kcalLeft: number, water: number, goal: string | undefined, hasMeals: boolean) {
  const s: string[] = [];
  if (hasMeals) s.push('Aaj kya khaya maine?');
  if (t === 'morning') s.push('Nashta mein kya khana chahiye?');
  else if (t === 'afternoon') s.push('Office lunch kya healthy hai?');
  else if (t === 'evening') s.push('Light dinner suggestions?');
  else s.push('Late night cravings ko kaise handle karein?');
  if (kcalLeft > 800) s.push('Zyada protein wala khaana suggest karo');
  else if (kcalLeft > 300) s.push(`${Math.round(kcalLeft / 50) * 50} calories mein kya kha sakta hoon?`);
  else if (kcalLeft > 0) s.push('Light snack options batao');
  else s.push('Target cross ho gaya, ab kya karun?');
  if (water < 4) s.push('Pani peene ke fayde batao');
  if (goal === 'lose') s.push('Weight loss tips for this week');
  else if (goal === 'build') s.push('Muscle gain ke liye kya khaun?');
  s.push('Biryani kitni calories hoti hai?');
  s.push('Paratha ki jagah kya khaun?');
  return s;
}

const INPUT_BOTTOM = 100; // clears the floating tab bar
const INPUT_HEIGHT = 56;

export default function ChatScreen() {
  const { colors, accent, accentDeep } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ session?: string }>();
  const scrollRef = useRef<ScrollView>(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const coach = useCoachContext();
  const ctx = coach.context;

  // The input is absolutely positioned (to clear the floating tab bar), so
  // KeyboardAvoidingView can't shift it: track the keyboard ourselves.
  const inputBottom = useSharedValue(INPUT_BOTTOM);
  const inputBarStyle = useAnimatedStyle(() => ({ bottom: inputBottom.value }));
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      inputBottom.value = withTiming(e.endCoordinates.height + 12, { duration: 220 });
      setKeyboardHeight(e.endCoordinates.height);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      inputBottom.value = withTiming(INPUT_BOTTOM, { duration: 220 });
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [inputBottom]);

  // A past chat when opened from the Past chats screen, else the newest one.
  const sessionKey = ['chatSession', user?.id, params.session ?? 'latest'];
  const { data: session } = useQuery({
    queryKey: sessionKey,
    queryFn: async (): Promise<ChatSession | null> => {
      if (!user) return null;
      const found = params.session
        ? await getChatSession(user.id, params.session)
        : await getLatestChatSession(user.id);
      return found ?? (await createChatSession(user.id));
    },
    enabled: !!user,
  });

  // Load messages only when a different session is opened, so a background
  // refetch can never overwrite a reply that is still arriving.
  useEffect(() => {
    if (!session) return;
    setMessages(((session.messages as unknown as Message[]) || []).filter((m) => m?.text));
    setFailedText(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);

  const lastRole = messages[messages.length - 1]?.role;
  const asked = useMemo(
    () => new Set(messages.filter((m) => m.role === 'user').map((m) => m.text.toLowerCase())),
    [messages],
  );
  // Reshuffle only when the conversation moves on, not on every render.
  const suggestions = useMemo(() => {
    const all = buildSuggestions(
      getTimeOfDay(),
      ctx.remainingCalories ?? 0,
      ctx.waterCount ?? 0,
      ctx.goal,
      !!ctx.meals?.length,
    ).filter((s) => !asked.has(s.toLowerCase()));
    const [first, ...rest] = all;
    return first ? [first, ...rest.sort(() => Math.random() - 0.5)] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, coach.ready]);

  const persist = async (finalMessages: Message[]) => {
    if (!session || !user) return;
    try {
      await updateChatSessionMessages(user.id, session.id, finalMessages as unknown as Json);
      queryClient.setQueryData(sessionKey, { ...session, messages: finalMessages as unknown as Json });
      queryClient.invalidateQueries({ queryKey: ['chatSessions', user.id] });
    } catch (persistError) {
      console.warn('[chat] failed to persist session:', persistError);
    }
  };

  const send = async (text: string, retry = false) => {
    if (isTyping) return;
    // On retry the user's message is already on screen.
    const base: Message[] = retry ? messages : [...messages, { role: 'user', text, at: new Date().toISOString() }];
    const history: ChatMessage[] = base.slice(0, -1).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));
    setMessages(base);
    setInput('');
    setFailedText(null);
    setIsTyping(true);

    let finalMessages = base;
    try {
      const replies = await chatWithUstad(text, ctx, history);
      // Drop the bubbles in one at a time, like someone texting back.
      for (let i = 0; i < replies.length; i++) {
        if (i > 0) await new Promise((resolve) => setTimeout(resolve, 900));
        finalMessages = [...finalMessages, { role: 'assistant', text: replies[i], at: new Date().toISOString() }];
        setMessages(finalMessages);
      }
    } catch (error) {
      console.warn('[chat] Ustad request failed:', error);
      setFailedText(text);
      return; // nothing to save: the error is not part of the conversation
    } finally {
      setIsTyping(false);
    }
    await persist(finalMessages);
  };

  const handleSend = () => {
    const text = input.trim();
    if (text && !isTyping) send(text);
  };

  const handleNewChat = async () => {
    if (!user || isTyping) return;
    try {
      const fresh = await createChatSession(user.id);
      queryClient.setQueryData(['chatSession', user.id, fresh.id], fresh);
      router.setParams({ session: fresh.id });
    } catch (error) {
      console.warn('[chat] failed to start a new session:', error);
    }
  };

  const openHistory = () =>
    router.push({ pathname: '/(tabs)/chat-history', params: session ? { current: session.id } : {} });

  const iconButton = {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface.secondary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    boxShadow: `0 4px 14px ${accent}22`,
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface.primary }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 58, paddingBottom: 12 }}>
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: 16,
            backgroundColor: '#DDF3E7',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 18px ${accent}80`,
          }}
        >
          <ChatCircleDotsIcon size={26} color={accentDeep} weight="duotone" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 30, lineHeight: 33, color: colors.text.primary }}>
            Ustad
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent, boxShadow: `0 0 8px 2px ${accent}CC` }} />
            <Text style={{ fontFamily: FontFamily.geistRegular, fontSize: 12, color: colors.text.tertiary }}>
              Knows your day
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={openHistory} style={iconButton} accessibilityRole="button" accessibilityLabel="Past chats">
          <ClockCounterClockwiseIcon size={21} color={colors.text.secondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleNewChat} style={iconButton} accessibilityRole="button" accessibilityLabel="New chat">
          <NotePencilIcon size={21} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      <View style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
        <TodayStrip
          kcalLeft={ctx.remainingCalories ?? 0}
          protein={ctx.todaysMacros?.protein ?? 0}
          water={ctx.waterCount ?? 0}
          steps={coach.steps}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 14,
          paddingBottom: (keyboardHeight ? keyboardHeight + 12 : INPUT_BOTTOM) + INPUT_HEIGHT + 20,
        }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 && !isTyping && (
          <View style={{ alignItems: 'center', paddingTop: 22 }}>
            <Text style={{ fontFamily: FontFamily.instrumentSerif, fontSize: 32, lineHeight: 36, color: colors.text.primary }}>
              Chat with Ustad
            </Text>
            <Text
              style={{
                fontFamily: FontFamily.geistRegular,
                fontSize: 15,
                lineHeight: 22,
                color: colors.text.secondary,
                textAlign: 'center',
                marginTop: 8,
                paddingHorizontal: 16,
              }}
            >
              Ask about calories, desi food swaps, or what to eat next. Ustad sees today's meals, water and activity.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 24 }}>
              {suggestions.slice(0, 4).map((s, i) => (
                <SuggestionChip key={s} text={s} delay={i * 70} onPress={() => send(s)} />
              ))}
            </View>
          </View>
        )}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const showTime =
            !!m.at && (!prev?.at || new Date(m.at).getTime() - new Date(prev.at).getTime() > 60 * 60 * 1000);
          return (
            <React.Fragment key={i}>
              {showTime && <TimeLabel text={formatWhen(m.at!)} />}
              <Bubble role={m.role} text={m.text} />
            </React.Fragment>
          );
        })}

        {isTyping && <TypingDots />}
        {failedText && !isTyping && <ErrorBubble onRetry={() => send(failedText, true)} />}

        {lastRole === 'assistant' && !isTyping && !failedText && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {suggestions.slice(0, 2).map((s, i) => (
              <SuggestionChip key={s} text={s} delay={150 + i * 80} onPress={() => send(s)} />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Input */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 20,
            right: 20,
            height: INPUT_HEIGHT,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surface.secondary,
            borderRadius: 999,
            paddingLeft: 20,
            paddingRight: 8,
            boxShadow: `0 10px 28px ${accent}40`,
          },
          inputBarStyle,
        ]}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask Ustad anything"
          placeholderTextColor={colors.text.tertiary}
          style={{ flex: 1, fontFamily: FontFamily.geistRegular, fontSize: 16, color: colors.text.primary, paddingVertical: 8 }}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          maxLength={1000}
        />
        <TouchableOpacity
          onPress={handleSend}
          disabled={!input.trim() || isTyping}
          accessibilityRole="button"
          accessibilityLabel="Send"
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: input.trim() ? accent : colors.surface.tertiary,
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: input.trim() ? `0 0 16px ${accent}B3` : undefined,
          }}
        >
          <PaperPlaneRightIcon size={20} color={input.trim() ? '#FFFFFF' : colors.text.tertiary} weight="fill" />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}
