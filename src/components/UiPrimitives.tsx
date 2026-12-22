import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Colors, Radii, Typography } from '../theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  borderColor?: string;
  backgroundColor?: string;
  onPress?: () => void;
  testID?: string;
}

export function Card({
  children,
  style,
  borderColor = Colors.slateBorder,
  backgroundColor = Colors.deepSlate,
  onPress,
  testID,
}: CardProps) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor, borderColor },
          pressed && { opacity: 0.84 },
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[styles.card, { backgroundColor, borderColor }, style]}>
      {children}
    </View>
  );
}

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'danger' | 'amber' | 'outline' | 'ghost';
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textColor?: string;
  borderColor?: string;
  testID?: string;
  compact?: boolean;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
  textColor,
  borderColor,
  testID,
  compact = false,
}: AppButtonProps) {
  const bg =
    variant === 'primary'
      ? Colors.emeraldSafe
      : variant === 'danger'
      ? Colors.sosCrimson
      : variant === 'amber'
      ? Colors.amberWarning
      : 'transparent';

  const resolvedBorder =
    borderColor ??
    (variant === 'outline'
      ? Colors.slateBorder
      : variant === 'ghost'
      ? 'transparent'
      : 'transparent');

  const resolvedText =
    textColor ??
    (variant === 'primary' || variant === 'amber'
      ? Colors.midnightNavy
      : variant === 'danger'
      ? Colors.pureWhite
      : Colors.offWhite);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: bg,
          borderColor: resolvedBorder,
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={resolvedText} size="small" />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <View style={styles.buttonIcon}>{icon}</View> : null}
          <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: resolvedText }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

interface FormFieldProps extends TextInputProps {
  label: string;
  containerStyle?: ViewStyle;
}

export function FormField({ label, containerStyle, style, ...rest }: FormFieldProps) {
  return (
    <View style={[styles.fieldWrapper, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={Colors.slateMuted}
        selectionColor={Colors.emeraldSafe}
        {...rest}
        style={[
          styles.input,
          rest.multiline && styles.inputMultiline,
          style,
        ]}
      />
    </View>
  );
}

interface ToggleRowProps {
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  testID?: string;
}

export function ToggleRow({
  label,
  subtitle,
  value,
  onValueChange,
  disabled = false,
  icon,
  testID,
}: ToggleRowProps) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleLeft}>
        {icon ? <View style={styles.toggleIcon}>{icon}</View> : null}
        <View style={styles.toggleTextCol}>
          <Text style={styles.toggleLabel}>{label}</Text>
          {subtitle ? <Text style={styles.toggleSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: Colors.slateBorder, true: `${Colors.emeraldSafe}80` }}
        thumbColor={value ? Colors.emeraldSafe : Colors.slateSubtle}
        ios_backgroundColor={Colors.slateBorder}
      />
    </View>
  );
}

interface DialogModalProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function DialogModal({ visible, title, onClose, children, footer }: DialogModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.modalFooter}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 15,
  },
  button: {
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: {
    minHeight: 40,
    borderRadius: 11,
    paddingHorizontal: 12,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    ...Typography.titleSmall,
    fontWeight: '700',
  },
  buttonTextCompact: {
    fontSize: 13,
  },
  fieldWrapper: {
    width: '100%',
    gap: 5,
  },
  fieldLabel: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
  },
  input: {
    backgroundColor: Colors.midnightNavy,
    borderColor: Colors.slateBorder,
    borderWidth: 1,
    borderRadius: 12,
    color: Colors.offWhite,
    paddingHorizontal: 13,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    ...Typography.bodyMedium,
  },
  inputMultiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleIcon: {
    marginRight: 10,
  },
  toggleTextCol: {
    flex: 1,
  },
  toggleLabel: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
  },
  toggleSubtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 13, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    backgroundColor: Colors.deepSlate,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.slateBorder,
    padding: 20,
  },
  modalTitle: {
    ...Typography.headlineSmall,
    color: Colors.offWhite,
    marginBottom: 12,
  },
  modalBody: {
    flexGrow: 0,
  },
  modalBodyContent: {
    gap: 12,
    paddingBottom: 6,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.outlineSubtle,
  },
});
