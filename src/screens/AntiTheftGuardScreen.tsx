import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import * as Location from 'expo-location';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { PinEntryPad } from '../components/PinEntryPad';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton, Card, ToggleRow } from '../components/UiPrimitives';
import { canUseBiometrics, verifyOwnerBiometric } from '../security/biometricHelper';
import {
  buildAlertMessage,
  buildEmailSubject,
  selectLatestEvidenceBundle,
} from '../util/alertMessageBuilder';
import {
  sendBroadcastEmailWithMedia,
  sendWhatsAppWithMedia,
} from '../util/emergencyIntents';
import { formatCoords } from '../util/format';
import { Colors, Typography } from '../theme';

export function AntiTheftGuardScreen() {
  const {
    profile,
    contacts,
    agencies,
    evidenceClips,
    runtime,
    checkpointRadiusMeters,
    antiTheftFailedAttempts,
    immediateSosOnFailedAuth,
    setImmediateSosOnFailedAuth,
    setCheckpointRadius,
    startProtection,
    stopActiveSession,
    verifyPinAndUnlock,
    recordFailedOwnerVerification,
    triggerManualTheftAlert,
    showMessage,
  } = useCrimeWatch();

  const [pinInput, setPinInput] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [canBiometric, setCanBiometric] = useState(false);

  useEffect(() => {
    void canUseBiometrics().then(setCanBiometric);
  }, []);

  const isArmed = runtime.running && runtime.mode === 'ANTI_THEFT';
  const isTheftAlert = isArmed && runtime.status === 'THEFT_SUSPECTED';

  const handleArm = async () => {
    const loc = await Location.requestForegroundPermissionsAsync().catch(() => ({ granted: false }));
    if (!loc.granted) {
      showMessage('Location permission is required for 3-checkpoint theft detection.');
      return;
    }
    await startProtection('ANTI_THEFT', false);
    showMessage('Anti-Theft Guard armed');
  };

  const handleSubmitPin = async () => {
    const ok = await verifyPinAndUnlock(pinInput);
    setPinInput('');
    if (ok) {
      setFeedbackMsg(null);
      await stopActiveSession();
      showMessage('Anti-Theft Guard disarmed safely');
    } else {
      setFeedbackMsg('Invalid owner PIN. Failed attempt logged.');
    }
  };

  const handleBiometricDisarm = async () => {
    await verifyOwnerBiometric({
      promptMessage: 'Disarm Anti-Theft Guard',
      onSuccess: () => {
        setFeedbackMsg(null);
        void stopActiveSession();
        showMessage('Verified — Anti-Theft Guard disarmed');
      },
      onFailedAttempt: () => {
        void recordFailedOwnerVerification();
        setFeedbackMsg(
          immediateSosOnFailedAuth
            ? 'Biometric failed — launching Discreet SOS!'
            : 'Biometric verification failed — logged.'
        );
      },
      onError: (msg) => setFeedbackMsg(msg),
    });
  };

  const handleEmailAlert = async () => {
    const emails = Array.from(
      new Set(
        [
          ...agencies.filter((a) => a.alertEnabled).map((a) => a.email),
          ...contacts.filter((c) => c.liveLocationEnabled).map((c) => c.email),
          profile?.recoveryEmail ?? '',
        ].filter(Boolean)
      )
    );
    const subject = buildEmailSubject(profile, runtime);
    const body = buildAlertMessage(
      profile,
      runtime,
      evidenceClips,
      0,
      `Anti-Theft alert (${antiTheftFailedAttempts} failed auth, ${runtime.checkpointCount}/3 checkpoints)`
    );
    const uris = selectLatestEvidenceBundle(evidenceClips).map((c) => c.uri);
    await sendBroadcastEmailWithMedia(emails, subject, body, uris);
  };

  const handleWhatsAppAlert = async () => {
    const phones = Array.from(
      new Set(
        [
          ...agencies.filter((a) => a.alertEnabled).map((a) => a.phone),
          ...contacts.filter((c) => c.liveLocationEnabled).map((c) => c.phone),
        ].filter(Boolean)
      )
    );
    const body = buildAlertMessage(
      profile,
      runtime,
      evidenceClips,
      0,
      `Anti-Theft alert (${antiTheftFailedAttempts} failed auth, ${runtime.checkpointCount}/3 checkpoints)`
    );
    const uris = selectLatestEvidenceBundle(evidenceClips).map((c) => c.uri);
    await sendWhatsAppWithMedia(phones[0], body, uris);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.column}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Anti-Theft Guard</Text>
            <Text style={styles.subtitle}>
              3-checkpoint drift & owner verification lock
            </Text>
          </View>
          <StatusBadge
            label={isTheftAlert ? 'Theft Alert' : isArmed ? 'Armed' : 'Disarmed'}
            accentColor={
              isTheftAlert
                ? Colors.sosCrimson
                : isArmed
                ? Colors.amberWarning
                : Colors.emeraldSafe
            }
            containerColor={
              isTheftAlert
                ? Colors.sosContainer
                : isArmed
                ? Colors.amberContainer
                : Colors.emeraldContainer
            }
          />
        </View>

        {/* 3-Checkpoint Progress */}
        <Card
          backgroundColor={isTheftAlert ? Colors.sosContainer : Colors.deepSlate}
          borderColor={isTheftAlert ? Colors.sosCrimson : Colors.slateBorder}
          style={styles.sectionCard}
        >
          <View style={styles.rowCenter}>
            <MaterialCommunityIcons
              name={isTheftAlert ? 'alarm-light' : 'crosshairs-gps'}
              size={20}
              color={isTheftAlert ? Colors.sosCrimson : Colors.amberWarning}
            />
            <Text style={styles.sectionTitle}>
              Unverified Movement Checkpoints ({Math.min(runtime.checkpointCount, 3)}/3)
            </Text>
          </View>

          <View style={styles.checkpointsRow}>
            {[0, 1, 2].map((idx) => {
              const reached = runtime.checkpointCount > idx;
              return (
                <View
                  key={idx}
                  style={[
                    styles.checkpointPill,
                    {
                      backgroundColor: reached ? `${Colors.sosCrimson}33` : Colors.elevatedSlate,
                      borderColor: reached ? Colors.sosCrimson : Colors.slateBorder,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.checkpointDot,
                      { backgroundColor: reached ? Colors.sosCrimson : Colors.slateBorder },
                    ]}
                  />
                  <Text
                    style={[
                      styles.checkpointText,
                      { color: reached ? Colors.sosCrimson : Colors.slateSubtle },
                    ]}
                  >
                    Point {idx + 1}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.metaRow}>
            <Text
              style={[
                styles.metaText,
                { color: antiTheftFailedAttempts > 0 ? Colors.sosCrimson : Colors.slateSubtle },
              ]}
            >
              Failed Verifications: {antiTheftFailedAttempts} / {immediateSosOnFailedAuth ? 1 : 3}
            </Text>
            <Text style={styles.coordsText}>{formatCoords(runtime.lat, runtime.lng)}</Text>
          </View>
        </Card>

        {!isArmed ? (
          <>
            <Card style={styles.sectionCard}>
              <View style={styles.rowCenter}>
                <MaterialCommunityIcons
                  name="cellphone-lock"
                  size={20}
                  color={Colors.amberWarning}
                />
                <Text style={styles.sectionTitle}>Checkpoint Sensitivity</Text>
              </View>
              <Text style={styles.bodyText}>
                Record a new unverified checkpoint each time the phone moves{' '}
                {Math.round(checkpointRadiusMeters)} meters without owner PIN/biometric confirmation.
              </Text>
              <Slider
                minimumValue={20}
                maximumValue={250}
                step={5}
                value={checkpointRadiusMeters}
                onValueChange={setCheckpointRadius}
                minimumTrackTintColor={Colors.amberWarning}
                maximumTrackTintColor={Colors.slateBorder}
                thumbTintColor={Colors.amberWarning}
                testID="checkpoint_radius_slider"
              />
              <Text style={styles.bodyText}>
                Recovery Email: {profile?.recoveryEmail || 'Not configured'}
              </Text>
            </Card>

            <Card style={styles.sectionCard}>
              <ToggleRow
                label="Immediate SOS on 1st Failed Auth"
                subtitle={
                  immediateSosOnFailedAuth
                    ? 'First wrong biometric or PIN immediately activates Discreet SOS (photo, video & audio).'
                    : 'Triggers Discreet SOS theft alert after 3 failed biometric or PIN attempts.'
                }
                value={immediateSosOnFailedAuth}
                onValueChange={(v) => void setImmediateSosOnFailedAuth(v)}
                icon={
                  <Ionicons
                    name={Platform.OS === 'ios' ? 'scan-outline' : 'finger-print'}
                    size={22}
                    color={immediateSosOnFailedAuth ? Colors.sosCrimson : Colors.amberWarning}
                  />
                }
                testID="immediate_sos_auth_switch"
              />
            </Card>

            <AppButton
              label="Arm Anti-Theft Guard"
              variant="amber"
              icon={<Ionicons name="lock-closed" size={18} color={Colors.midnightNavy} />}
              onPress={() => void handleArm()}
              testID="arm_anti_theft_button"
            />

            <Card
              backgroundColor={`${Colors.elevatedSlate}99`}
              borderColor={Colors.slateBorder}
              style={styles.infoCard}
            >
              <Ionicons name="checkmark-circle" size={18} color={Colors.emeraldSafe} />
              <Text style={styles.bodyText}>
                Privacy-compliant security: Uses native Face ID / Touch ID / BiometricPrompt callbacks and in-app Safe PIN verification alongside GPS checkpoint tracking.
              </Text>
            </Card>
          </>
        ) : (
          <Card borderColor={`${Colors.amberWarning}99`} style={styles.challengeCard}>
            <Text style={styles.challengeTitle}>Owner Verification to Disarm</Text>
            <Text style={[styles.bodyText, { textAlign: 'center' }]}>
              {immediateSosOnFailedAuth
                ? '1st failed biometric/PIN or 3 unverified location checkpoints immediately activates Discreet SOS and alerts your trusted circle.'
                : '3 failed attempts or 3 unverified location checkpoints trigger a THEFT_SUSPECTED alert for your trusted contacts & agencies.'}
            </Text>

            {feedbackMsg ? <Text style={styles.feedbackText}>{feedbackMsg}</Text> : null}

            <PinEntryPad
              pinLength={pinInput.length}
              maxLength={6}
              onDigit={(d) => setPinInput((p) => (p.length < 6 ? p + d : p))}
              onBackspace={() => setPinInput((p) => p.slice(0, -1))}
              onSubmit={() => void handleSubmitPin()}
              submitLabel="Disarm"
            />

            {profile?.biometricEnabled && canBiometric ? (
              <AppButton
                label="Verify Owner Biometric"
                variant="outline"
                borderColor={Colors.emeraldSafe}
                textColor={Colors.emeraldSafe}
                icon={
                  <Ionicons
                    name={Platform.OS === 'ios' ? 'scan-outline' : 'finger-print'}
                    size={18}
                    color={Colors.emeraldSafe}
                  />
                }
                onPress={() => void handleBiometricDisarm()}
                style={{ width: '100%' }}
                testID="biometric_disarm_button"
              />
            ) : null}

            <View style={styles.actionRow}>
              <AppButton
                label="Flag Theft"
                variant="outline"
                compact
                borderColor={Colors.sosCrimson}
                textColor={Colors.sosCrimson}
                icon={<Ionicons name="warning" size={16} color={Colors.sosCrimson} />}
                onPress={() =>
                  void triggerManualTheftAlert('Owner manually flagged theft alert')
                }
                style={{ flex: 1 }}
                testID="manual_theft_alert_button"
              />
              <AppButton
                label="Email Alert"
                variant="outline"
                compact
                icon={<Ionicons name="mail-outline" size={16} color={Colors.offWhite} />}
                onPress={() => void handleEmailAlert()}
                style={{ flex: 1 }}
                testID="email_recovery_button"
              />
            </View>

            <AppButton
              label="WhatsApp Alert + Evidence"
              variant="outline"
              compact
              borderColor={Colors.emeraldSafe}
              textColor={Colors.emeraldSafe}
              icon={<Ionicons name="logo-whatsapp" size={16} color={Colors.emeraldSafe} />}
              onPress={() => void handleWhatsAppAlert()}
              style={{ width: '100%' }}
              testID="whatsapp_recovery_button"
            />
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 600,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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
    gap: 11,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
    flexShrink: 1,
  },
  checkpointsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  checkpointPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  checkpointDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  checkpointText: {
    ...Typography.labelSmall,
    fontSize: 10.5,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaText: {
    ...Typography.labelMedium,
    fontSize: 11,
  },
  coordsText: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
    fontSize: 10.5,
  },
  bodyText: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    flexShrink: 1,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  challengeCard: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 20,
  },
  challengeTitle: {
    ...Typography.titleMedium,
    color: Colors.offWhite,
  },
  feedbackText: {
    ...Typography.bodySmall,
    color: Colors.sosCrimson,
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
});
