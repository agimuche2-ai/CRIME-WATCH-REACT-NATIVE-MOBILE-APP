import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Typography } from '../theme';

interface RadarShieldButtonProps {
  active: boolean;
  accentColor: string;
  statusLabel: string;
  subLabel: string;
  onPress: () => void;
}

const SIZE = 224;
const CORE_SIZE = 142;

export function RadarShieldButton({
  active,
  accentColor,
  statusLabel,
  subLabel,
  onPress,
}: RadarShieldButtonProps) {
  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse1.setValue(0);
      pulse2.setValue(0);
      return;
    }

    const duration = 2000;
    const anim1 = Animated.loop(
      Animated.timing(pulse1, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      })
    );
    const anim2 = Animated.loop(
      Animated.sequence([
        Animated.delay(duration / 2),
        Animated.timing(pulse2, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    anim1.start();
    anim2.start();

    return () => {
      anim1.stop();
      anim2.stop();
    };
  }, [active, pulse1, pulse2]);

  const ring1Scale = pulse1.interpolate({ inputRange: [0, 1], outputRange: [1, 1.56] });
  const ring1Opacity = pulse1.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });

  const ring2Scale = pulse2.interpolate({ inputRange: [0, 1], outputRange: [1, 1.56] });
  const ring2Opacity = pulse2.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.wrapper, pressed && { transform: [{ scale: 0.97 }] }]}
      accessibilityRole="button"
      accessibilityLabel={statusLabel}
      testID="toggle_protection_button"
    >
      {/* Ambient / static outer rings */}
      <View
        style={[
          styles.staticRing,
          {
            width: SIZE * 0.94,
            height: SIZE * 0.94,
            borderRadius: (SIZE * 0.94) / 2,
            borderColor: `${accentColor}${active ? '26' : '22'}`,
          },
        ]}
      />
      <View
        style={[
          styles.staticRing,
          {
            width: SIZE * 0.8,
            height: SIZE * 0.8,
            borderRadius: (SIZE * 0.8) / 2,
            borderColor: `${accentColor}${active ? '38' : '38'}`,
            borderWidth: 1.5,
          },
        ]}
      />

      {/* Animated pulse rings when active */}
      {active && (
        <>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: accentColor,
                opacity: ring1Opacity,
                transform: [{ scale: ring1Scale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: accentColor,
                opacity: ring2Opacity,
                transform: [{ scale: ring2Scale }],
              },
            ]}
          />
        </>
      )}

      {/* Inner core */}
      <View
        style={[
          styles.core,
          {
            backgroundColor: active ? `${accentColor}30` : '#152236',
            borderColor: active ? accentColor : `${accentColor}75`,
            borderWidth: active ? 2.5 : 1.5,
          },
        ]}
      >
        <MaterialCommunityIcons name="shield-check" size={44} color={accentColor} />
        <Text style={styles.statusLabel}>{statusLabel}</Text>
        <Text style={[styles.subLabel, { color: accentColor }]}>{subLabel}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  staticRing: {
    position: 'absolute',
    borderWidth: 1,
  },
  pulseRing: {
    position: 'absolute',
    width: CORE_SIZE,
    height: CORE_SIZE,
    borderRadius: CORE_SIZE / 2,
    borderWidth: 2,
  },
  core: {
    width: CORE_SIZE,
    height: CORE_SIZE,
    borderRadius: CORE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  statusLabel: {
    ...Typography.titleMedium,
    fontWeight: '700',
    color: Colors.offWhite,
    marginTop: 6,
    textAlign: 'center',
  },
  subLabel: {
    ...Typography.labelSmall,
    fontSize: 9.5,
    marginTop: 2,
    textAlign: 'center',
  },
});
