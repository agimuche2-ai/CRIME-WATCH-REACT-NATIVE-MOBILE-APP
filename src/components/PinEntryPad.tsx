import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Typography } from '../theme';

interface PinEntryPadProps {
  pinLength: number;
  maxLength?: number;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  submitLabel?: string;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export function PinEntryPad({
  pinLength,
  maxLength = 6,
  onDigit,
  onBackspace,
  onSubmit,
  submitLabel = 'Unlock',
}: PinEntryPadProps) {
  const dotsCount = Math.max(maxLength, 4);
  const canSubmit = pinLength >= 4;

  const handleDigit = (digit: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onDigit(digit);
  };

  const handleBackspace = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onBackspace();
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onSubmit();
  };

  return (
    <View style={styles.container}>
      <View style={styles.dotsRow}>
        {Array.from({ length: dotsCount }).map((_, idx) => (
          <View
            key={idx}
            style={[
              styles.dot,
              {
                backgroundColor: idx < pinLength ? Colors.emeraldSafe : Colors.slateBorder,
              },
            ]}
          />
        ))}
      </View>

      {ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((digit) => (
            <Pressable
              key={digit}
              onPress={() => handleDigit(digit)}
              style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
              testID={`pin_key_${digit}`}
            >
              <Text style={styles.keyText}>{digit}</Text>
            </Pressable>
          ))}
        </View>
      ))}

      <View style={styles.row}>
        <Pressable
          onPress={handleBackspace}
          style={({ pressed }) => [styles.key, styles.keyAlt, pressed && styles.keyPressed]}
          testID="pin_key_backspace"
        >
          <Ionicons name="backspace-outline" size={24} color={Colors.slateSubtle} />
        </Pressable>

        <Pressable
          onPress={() => handleDigit('0')}
          style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
          testID="pin_key_0"
        >
          <Text style={styles.keyText}>0</Text>
        </Pressable>

        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.key,
            canSubmit ? styles.keySubmitActive : styles.keyAlt,
            pressed && canSubmit && styles.keyPressed,
          ]}
          testID="pin_key_submit"
        >
          <Text style={[styles.submitText, { color: canSubmit ? Colors.midnightNavy : Colors.slateSubtle }]}>
            {submitLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 4,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  row: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'center',
  },
  key: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: Colors.elevatedSlate,
    borderWidth: 1,
    borderColor: Colors.slateBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyAlt: {
    backgroundColor: Colors.deepSlate,
  },
  keySubmitActive: {
    backgroundColor: Colors.emeraldSafe,
    borderColor: Colors.emeraldBright,
  },
  keyPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  keyText: {
    ...Typography.headlineMedium,
    color: Colors.offWhite,
  },
  submitText: {
    ...Typography.labelSmall,
    fontWeight: '700',
  },
});
