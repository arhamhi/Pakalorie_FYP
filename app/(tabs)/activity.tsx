import React, { useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '../../src/contexts/ThemeContext';
import { Type } from '../../src/constants/fonts';
import { useHealthSync } from '../../src/hooks/useHealthSync';
import { openHealthSettings } from '../../src/lib/health';
import { ActivityView } from '../../src/components/health/ActivityView';
import { ConnectView } from '../../src/components/health/ConnectView';

export default function ActivityScreen() {
  const { colors, accentDeep } = useTheme();
  const health = useHealthSync();
  const [message, setMessage] = useState<string | null>(null);
  const goHome = () => router.push('/(tabs)');

  const connect = async () => {
    setMessage(null);
    try {
      if (!(await health.connect())) {
        setMessage('No permission was granted. You can allow it in Health Connect settings.');
        openHealthSettings();
      }
    } catch (error) {
      console.warn('Health Connect permission request failed', error);
      setMessage('Could not connect to Health Connect. Try again.');
    }
  };

  const confirmDisconnect = () => {
    Alert.alert('Disconnect health data?', 'Pakalorie will stop reading steps, calories, workouts and weight.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => health.disconnect() },
    ]);
  };

  if (health.error) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface.primary, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
        <Text style={{ ...Type.bodyLg, color: colors.text.secondary, textAlign: 'center' }}>
          Couldn't read your health data.
        </Text>
        <TouchableOpacity onPress={health.refresh} accessibilityRole="button">
          <Text style={{ ...Type.headingSm, color: accentDeep }}>Try again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={goHome} accessibilityRole="button">
          <Text style={{ ...Type.bodyMd, color: colors.text.tertiary }}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!health.status) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface.primary, justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={accentDeep} />
      </View>
    );
  }

  if (health.status === 'connected' && health.snapshot) {
    return (
      <ActivityView
        snapshot={health.snapshot}
        refreshing={health.refreshing}
        onBack={goHome}
        onRefresh={health.refresh}
        onDisconnect={confirmDisconnect}
      />
    );
  }

  return (
    <ConnectView
      status={health.status}
      busy={health.busy}
      message={message}
      onConnect={connect}
      onBack={goHome}
    />
  );
}
