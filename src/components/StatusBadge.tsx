import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Radii, Typography } from '../theme';

interface StatusBadgeProps {
  label: string;
  accentColor: string;
  containerColor: string;
  style?: ViewStyle;
}

export function StatusBadge({ label, accentColor, containerColor, style }: StatusBadgeProps) {
  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: containerColor,
          borderColor: `${accentColor}80`,
        },
        style,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: accentColor }]} />
      <Text style={[styles.label, { color: accentColor }]} numberOfLines={1}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  label: {
    ...Typography.labelSmall,
    fontSize: 10.5,
  },
});
