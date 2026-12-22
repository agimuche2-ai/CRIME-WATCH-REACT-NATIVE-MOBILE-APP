import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { AppButton, Card, FormField, ToggleRow } from '../components/UiPrimitives';
import { canUseBiometrics } from '../security/biometricHelper';
import { Colors, Typography } from '../theme';

export function ProfileSetupScreen() {
  const { user, saveProfile } = useCrimeWatch();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState(user?.email ?? '');
  const [safetyNote, setSafetyNote] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [canBiometric, setCanBiometric] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [intervalSec, setIntervalSec] = useState(20);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void canUseBiometrics().then((ok) => {
      setCanBiometric(ok);
      setBiometricEnabled(ok);
    });
  }, []);

  const handleSave = async () => {
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setValidationError('Please enter your full name.');
      return;
    }
    if (pin.length < 4) {
      setValidationError('Please create a 4 to 6 digit Safe PIN.');
      return;
    }
    if (pin !== confirmPin) {
      setValidationError('PIN entries do not match.');
      return;
    }
    setValidationError(null);
    setSaving(true);
    try {
      await saveProfile({
        displayName: trimmedName,
        phone: phone.trim(),
        recoveryEmail: recoveryEmail.trim(),
        safetyNote: safetyNote.trim(),
        newPin: pin,
        biometricEnabled: biometricEnabled && canBiometric,
        trackingIntervalSec: Math.round(intervalSec),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.column}>
            <View style={styles.headerRow}>
              <MaterialCommunityIcons name="shield-check" size={34} color={Colors.emeraldSafe} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Safety Profile Setup</Text>
                <Text style={styles.subtitle}>
                  Configure your recovery details & anti-theft PIN.
                </Text>
              </View>
            </View>

            <FormField
              label="Full Name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your full name"
              testID="setup_name_input"
            />
            <FormField
              label="Your Phone Number"
              value={phone}
              onChangeText={setPhone}
              placeholder="+1 555 010 9999"
              keyboardType="phone-pad"
              testID="setup_phone_input"
            />
            <FormField
              label="Recovery Email (for Theft Alerts)"
              value={recoveryEmail}
              onChangeText={setRecoveryEmail}
              placeholder="recovery@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              testID="setup_recovery_email_input"
            />
            <FormField
              label="Emergency Medical / Safety Note (Optional)"
              value={safetyNote}
              onChangeText={setSafetyNote}
              placeholder="Blood type, allergies, vehicle info..."
              multiline
              numberOfLines={3}
              testID="setup_safety_note_input"
            />

            <Card style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="lock-closed" size={18} color={Colors.amberWarning} />
                <Text style={styles.sectionTitle}>Anti-Theft & SOS Safe PIN</Text>
              </View>
              <Text style={styles.sectionHint}>
                Required to stop active SOS recording or disarm Anti-Theft Guard. Stored securely as a salted SHA-256 hash.
              </Text>
              <FormField
                label="Create 4–6 Digit PIN"
                value={pin}
                onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                testID="setup_pin_input"
              />
              <FormField
                label="Confirm PIN"
                value={confirmPin}
                onChangeText={(t) => setConfirmPin(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                testID="setup_confirm_pin_input"
              />
            </Card>

            <Card style={styles.sectionCard}>
              <ToggleRow
                label="Biometric Owner Check"
                subtitle={
                  canBiometric
                    ? Platform.OS === 'ios'
                      ? 'Use Face ID / Touch ID'
                      : 'Use device fingerprint / face unlock'
                    : 'Not enrolled on this device yet'
                }
                value={biometricEnabled && canBiometric}
                onValueChange={setBiometricEnabled}
                disabled={!canBiometric}
                icon={
                  <Ionicons
                    name={Platform.OS === 'ios' ? 'scan-outline' : 'finger-print'}
                    size={22}
                    color={Colors.emeraldSafe}
                  />
                }
                testID="setup_biometric_switch"
              />

              <View style={styles.sliderBlock}>
                <Text style={styles.sectionTitle}>
                  Live GPS Publish Interval: {Math.round(intervalSec)}s
                </Text>
                <Slider
                  minimumValue={10}
                  maximumValue={120}
                  step={5}
                  value={intervalSec}
                  onValueChange={setIntervalSec}
                  minimumTrackTintColor={Colors.emeraldSafe}
                  maximumTrackTintColor={Colors.slateBorder}
                  thumbTintColor={Colors.emeraldSafe}
                  testID="setup_interval_slider"
                />
              </View>
            </Card>

            {validationError ? (
              <Text style={styles.errorText}>{validationError}</Text>
            ) : null}

            <AppButton
              label="Activate Crime Watch"
              onPress={handleSave}
              loading={saving}
              testID="complete_setup_button"
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 540,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.offWhite,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  sectionCard: {
    gap: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
  },
  sectionHint: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  sliderBlock: {
    marginTop: 4,
    gap: 4,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.sosCrimson,
  },
});
