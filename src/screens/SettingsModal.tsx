import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { AppButton, DialogModal, FormField, ToggleRow } from '../components/UiPrimitives';
import { canUseBiometrics } from '../security/biometricHelper';
import { Colors, Typography } from '../theme';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

export function SettingsModal({ visible, onClose }: SettingsModalProps) {
  const {
    profile,
    voiceEnabled,
    voicePhrase,
    immediateSosOnFailedAuth,
    saveProfile,
    signOut,
  } = useCrimeWatch();

  const [canBiometric, setCanBiometric] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [safetyNote, setSafetyNote] = useState('');
  const [newPin, setNewPin] = useState('');
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [intervalSec, setIntervalSec] = useState(20);
  const [vEnabled, setVEnabled] = useState(false);
  const [vPhrase, setVPhrase] = useState('help me');
  const [immSos, setImmSos] = useState(true);

  useEffect(() => {
    if (!visible) return;
    void canUseBiometrics().then(setCanBiometric);
    setDisplayName(profile?.displayName ?? '');
    setPhone(profile?.phone ?? '');
    setRecoveryEmail(profile?.recoveryEmail ?? '');
    setSafetyNote(profile?.safetyNote ?? '');
    setNewPin('');
    setBiometricEnabled(profile?.biometricEnabled ?? false);
    setIntervalSec(profile?.trackingIntervalSec ?? 20);
    setVEnabled(voiceEnabled);
    setVPhrase(voicePhrase || 'help me');
    setImmSos(immediateSosOnFailedAuth);
  }, [visible, profile, voiceEnabled, voicePhrase, immediateSosOnFailedAuth]);

  const handleSave = async () => {
    await saveProfile({
      displayName: displayName.trim() || 'Crime Watch User',
      phone: phone.trim(),
      recoveryEmail: recoveryEmail.trim(),
      safetyNote: safetyNote.trim(),
      newPin: newPin.length >= 4 ? newPin : null,
      biometricEnabled: biometricEnabled && canBiometric,
      trackingIntervalSec: Math.round(intervalSec),
      voiceTriggerEnabled: vEnabled,
      voiceTriggerPhrase: vPhrase.trim().toLowerCase() || 'help me',
      immediateSosOnFailedAuth: immSos,
    });
    onClose();
  };

  const handleSignOut = async () => {
    onClose();
    await signOut();
  };

  return (
    <DialogModal
      visible={visible}
      title="Profile & Security Settings"
      onClose={onClose}
      footer={
        <>
          <AppButton label="Close" variant="ghost" compact onPress={onClose} />
          <AppButton label="Save" compact onPress={handleSave} testID="save_settings_button" />
        </>
      }
    >
      <FormField label="Full Name" value={displayName} onChangeText={setDisplayName} />
      <FormField
        label="Phone Number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      <FormField
        label="Recovery Email"
        value={recoveryEmail}
        onChangeText={setRecoveryEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <FormField
        label="Emergency Safety Note"
        value={safetyNote}
        onChangeText={setSafetyNote}
        multiline
        numberOfLines={2}
      />
      <FormField
        label="New Safe PIN (leave blank to keep)"
        value={newPin}
        onChangeText={(t) => setNewPin(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        placeholder="4–6 digits"
      />

      <ToggleRow
        label="Biometric Check"
        subtitle={canBiometric ? undefined : 'Not enrolled on device'}
        value={biometricEnabled && canBiometric}
        onValueChange={setBiometricEnabled}
        disabled={!canBiometric}
      />

      <ToggleRow
        label="Voice SOS Trigger"
        value={vEnabled}
        onValueChange={setVEnabled}
        testID="settings_voice_switch"
      />

      <FormField
        label="Custom Voice Trigger Phrase"
        value={vPhrase}
        onChangeText={(t) => setVPhrase(t.slice(0, 60))}
        testID="settings_voice_phrase_input"
      />

      <ToggleRow
        label="Immediate SOS on Failed Auth"
        value={immSos}
        onValueChange={setImmSos}
        testID="settings_immediate_sos_switch"
      />

      <View style={styles.sliderRow}>
        <Text style={styles.sliderLabel}>GPS Interval: {Math.round(intervalSec)}s</Text>
        <Slider
          minimumValue={10}
          maximumValue={120}
          step={5}
          value={intervalSec}
          onValueChange={setIntervalSec}
          minimumTrackTintColor={Colors.emeraldSafe}
          maximumTrackTintColor={Colors.slateBorder}
          thumbTintColor={Colors.emeraldSafe}
        />
      </View>

      <AppButton
        label="Sign Out"
        variant="outline"
        borderColor={`${Colors.sosCrimson}80`}
        textColor={Colors.sosCrimson}
        onPress={handleSignOut}
        testID="sign_out_button"
      />
    </DialogModal>
  );
}

const styles = StyleSheet.create({
  sliderRow: {
    gap: 2,
    marginTop: 4,
  },
  sliderLabel: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
  },
});
