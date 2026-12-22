import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Camera } from 'expo-camera';
import * as Notifications from 'expo-notifications';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { RadarShieldButton } from '../components/RadarShieldButton';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton, Card, ToggleRow } from '../components/UiPrimitives';
import { SESSION_MODE_LABELS } from '../types/models';
import {
  buildAlertMessage,
  buildEmailSubject,
  selectLatestEvidenceBundle,
} from '../util/alertMessageBuilder';
import { shareAlertBundle, dialPhone } from '../util/emergencyIntents';
import { formatCoords, formatTimeMs } from '../util/format';
import { Colors, Radii, Typography } from '../theme';

interface ShieldDashboardScreenProps {
  onOpenDiscreetSos: () => void;
  onOpenAntiTheft: () => void;
  onOpenContacts: () => void;
  onOpenSettings: () => void;
}

export function ShieldDashboardScreen({
  onOpenDiscreetSos,
  onOpenAntiTheft,
  onOpenContacts,
  onOpenSettings,
}: ShieldDashboardScreenProps) {
  const {
    profile,
    contacts,
    agencies,
    evidenceClips,
    runtime,
    isOnline,
    pendingSyncCount,
    isSyncing,
    voiceEnabled,
    voicePhrase,
    voiceState,
    setVoiceTriggerEnabled,
    simulateVoiceTrigger,
    triggerManualSync,
    startProtection,
    stopActiveSession,
    showMessage,
  } = useCrimeWatch();

  const [missingTools, setMissingTools] = useState<string[]>([]);
  const [sosCountdown, setSosCountdown] = useState(0);

  const checkPermissions = useCallback(async () => {
    const missing: string[] = [];
    try {
      const loc = await Location.getForegroundPermissionsAsync();
      if (!loc.granted) missing.push('Location');
    } catch {
      missing.push('Location');
    }
    try {
      const cam = await Camera.getCameraPermissionsAsync();
      if (!cam.granted) missing.push('Camera');
      const mic = await Camera.getMicrophonePermissionsAsync();
      if (!mic.granted) missing.push('Microphone');
    } catch {
      missing.push('Camera', 'Microphone');
    }
    try {
      const notif = await Notifications.getPermissionsAsync();
      if (!notif.granted) missing.push('Notifications');
    } catch {
      // Optional on simulators
    }
    setMissingTools(missing);
    return missing;
  }, []);

  const requestAllPermissions = useCallback(async () => {
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch {}
    try {
      await Camera.requestCameraPermissionsAsync();
    } catch {}
    try {
      await Camera.requestMicrophonePermissionsAsync();
    } catch {}
    try {
      await Notifications.requestPermissionsAsync();
    } catch {}
    return checkPermissions();
  }, [checkPermissions]);

  useEffect(() => {
    void checkPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkPermissions();
      }
    });
    return () => sub.remove();
  }, [checkPermissions]);

  useEffect(() => {
    if (sosCountdown <= 0) return;
    const t = setTimeout(() => {
      if (sosCountdown === 1) {
        setSosCountdown(0);
        void (async () => {
          await requestAllPermissions();
          await startProtection('DISCREET_SOS', true);
          onOpenDiscreetSos();
        })();
      } else {
        setSosCountdown((c) => c - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [sosCountdown, onOpenDiscreetSos, requestAllPermissions, startProtection]);

  const activeContactsCount = contacts.filter((c) => c.liveLocationEnabled).length;
  const activeAgenciesCount = agencies.filter((a) => a.alertEnabled).length;
  const isAtRisk = missingTools.length > 0;

  const statusColor =
    runtime.running && (runtime.status === 'THEFT_SUSPECTED' || runtime.mode === 'DISCREET_SOS')
      ? Colors.sosCrimson
      : isAtRisk && !runtime.running
      ? Colors.sosCrimson
      : runtime.running && runtime.mode === 'ANTI_THEFT'
      ? Colors.amberWarning
      : runtime.running
      ? Colors.emeraldSafe
      : Colors.slateSubtle;

  const statusContainer =
    runtime.running && (runtime.status === 'THEFT_SUSPECTED' || runtime.mode === 'DISCREET_SOS')
      ? Colors.sosContainer
      : isAtRisk && !runtime.running
      ? Colors.sosContainer
      : runtime.running && runtime.mode === 'ANTI_THEFT'
      ? Colors.amberContainer
      : runtime.running
      ? Colors.emeraldContainer
      : Colors.elevatedSlate;

  const badgeLabel =
    runtime.status === 'THEFT_SUSPECTED' && runtime.running
      ? 'Theft Alert'
      : runtime.running
      ? SESSION_MODE_LABELS[runtime.mode]
      : isAtRisk
      ? 'At Risk'
      : 'Standby';

  const handleShieldPress = async () => {
    if (runtime.running && runtime.mode === 'DISCREET_SOS') {
      onOpenDiscreetSos();
      return;
    }
    if (runtime.running && runtime.mode === 'ANTI_THEFT') {
      onOpenAntiTheft();
      return;
    }
    if (runtime.running) {
      await stopActiveSession();
      showMessage('Active Protection stopped');
      return;
    }
    const loc = await Location.requestForegroundPermissionsAsync().catch(() => ({ granted: false }));
    if (!loc.granted) {
      showMessage('Location permission is required for live GPS tracking.');
      void checkPermissions();
      return;
    }
    await startProtection('PROTECTION', false);
    void checkPermissions();
  };

  const handleDispatchAlert = async () => {
    const subject = buildEmailSubject(profile, runtime);
    const body = buildAlertMessage(profile, runtime, evidenceClips);
    const uris = selectLatestEvidenceBundle(evidenceClips).map((c) => c.uri);
    await shareAlertBundle(subject, body, uris);
  };

  const handleCallEmergency = async () => {
    const target =
      agencies.find((a) => a.alertEnabled)?.phone ||
      contacts[0]?.phone ||
      '911';
    await dialPhone(target);
  };

  const firstName = (profile?.displayName ?? '').split(' ')[0] || 'Guardian';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.column}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View>
            <Text style={styles.appTitle}>Crime Watch</Text>
            <Text style={styles.greeting}>Hello, {firstName}</Text>
          </View>
          <View style={styles.topBarRight}>
            <StatusBadge
              label={badgeLabel}
              accentColor={statusColor}
              containerColor={statusContainer}
            />
            <Pressable
              onPress={onOpenSettings}
              style={styles.iconBtn}
              accessibilityLabel="Settings and Profile"
              testID="open_settings_button"
            >
              <Ionicons name="settings-outline" size={22} color={Colors.slateSubtle} />
            </Pressable>
          </View>
        </View>

        {/* Connectivity & Offline Sync Strip */}
        <Pressable
          onPress={triggerManualSync}
          style={[
            styles.syncStrip,
            {
              backgroundColor: isOnline ? `${Colors.emeraldContainer}A0` : `${Colors.amberContainer}DD`,
              borderColor: isOnline ? `${Colors.emeraldSafe}66` : Colors.amberWarning,
            },
          ]}
          testID="sync_status_strip"
        >
          <Ionicons
            name={isOnline ? 'cloud-done-outline' : 'cloud-offline-outline'}
            size={16}
            color={isOnline ? Colors.emeraldSafe : Colors.amberWarning}
          />
          <Text style={styles.syncText} numberOfLines={1}>
            {isSyncing
              ? 'Syncing offline safety queue to cloud...'
              : !isOnline
              ? `OFFLINE MODE · Recording locally (${pendingSyncCount} queued)`
              : pendingSyncCount > 0
              ? `ONLINE · ${pendingSyncCount} queued — tap to sync`
              : 'CLOUD LIVE · Offline backup ready'}
          </Text>
          {pendingSyncCount > 0 && isOnline ? (
            <Ionicons name="sync" size={16} color={Colors.emeraldSafe} />
          ) : null}
        </Pressable>

        {/* AT RISK Missing Permissions Banner */}
        {isAtRisk ? (
          <Card
            backgroundColor={Colors.sosContainer}
            borderColor={Colors.sosCrimson}
            style={styles.bannerCard}
            testID="at_risk_permission_banner"
          >
            <View style={styles.bannerTitleRow}>
              <Ionicons name="warning" size={20} color={Colors.sosCrimson} />
              <Text style={styles.bannerTitleCrimson}>AT RISK · Permissions Missing</Text>
            </View>
            <Text style={styles.bannerBody}>
              Grant {missingTools.join(', ')} so live GPS tracking, SOS photo/video/audio capture, and voice trigger work when you need help.
            </Text>
            <View style={styles.bannerActions}>
              <AppButton
                label="Grant Now"
                variant="danger"
                compact
                onPress={async () => {
                  const remaining = await requestAllPermissions();
                  if (remaining.length > 0) {
                    showMessage(`Missing: ${remaining.join(', ')}. Enable in Settings.`);
                  } else {
                    showMessage('All protection permissions granted!');
                  }
                }}
                testID="grant_permissions_button"
              />
              <AppButton
                label="App Settings"
                variant="outline"
                compact
                borderColor={`${Colors.sosCrimson}B0`}
                textColor={Colors.pureWhite}
                onPress={() => void Linking.openSettings()}
              />
            </View>
          </Card>
        ) : null}

        {/* Active Theft Alert Banner */}
        {runtime.running && runtime.status === 'THEFT_SUSPECTED' ? (
          <Card backgroundColor={Colors.sosContainer} borderColor={Colors.sosCrimson}>
            <View style={styles.theftRow}>
              <MaterialCommunityIcons name="alarm-light" size={28} color={Colors.sosCrimson} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitleCrimson}>THEFT ALERT ACTIVE</Text>
                <Text style={styles.bannerBody}>{runtime.statusMessage}</Text>
              </View>
            </View>
          </Card>
        ) : null}

        {/* SOS Countdown Banner */}
        {sosCountdown > 0 ? (
          <Card backgroundColor={Colors.sosContainer} borderColor={Colors.sosCrimson}>
            <View style={styles.countdownRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.countdownTitle}>
                  Launching Discreet SOS in {sosCountdown}s
                </Text>
                <Text style={styles.bannerBody}>
                  Location, photo, video & audio will activate
                </Text>
              </View>
              <AppButton
                label="Cancel"
                variant="outline"
                compact
                borderColor={Colors.sosCrimson}
                textColor={Colors.sosCrimson}
                onPress={() => setSosCountdown(0)}
                testID="cancel_sos_countdown_button"
              />
            </View>
          </Card>
        ) : null}

        {/* Central Shield Button */}
        <View style={styles.shieldCenter}>
          <RadarShieldButton
            active={runtime.running}
            accentColor={runtime.running ? statusColor : Colors.emeraldSafe}
            statusLabel={runtime.running ? 'PROTECTED' : 'TAP TO ARM'}
            subLabel={
              runtime.running
                ? runtime.mode === 'DISCREET_SOS'
                  ? 'TAP FOR SOS SCREEN'
                  : 'TAP TO STOP'
                : 'LIVE GPS TRACKING'
            }
            onPress={() => void handleShieldPress()}
          />
        </View>

        {/* Hands-Free Voice SOS Card */}
        <Card
          backgroundColor={voiceState.listening ? `${Colors.emeraldContainer}99` : Colors.deepSlate}
          borderColor={voiceState.listening ? Colors.emeraldSafe : Colors.slateBorder}
          style={styles.voiceCard}
        >
          <ToggleRow
            label="Voice SOS Trigger"
            subtitle={
              voiceEnabled
                ? `${voiceState.status} · Phrase "${voicePhrase}"`
                : 'Off — enable to arm voice distress trigger'
            }
            value={voiceEnabled}
            onValueChange={(on) => void setVoiceTriggerEnabled(on, voicePhrase)}
            icon={
              <Ionicons
                name={voiceState.listening ? 'mic' : 'mic-outline'}
                size={22}
                color={voiceState.listening ? Colors.emeraldSafe : Colors.slateSubtle}
              />
            }
            testID="voice_trigger_switch"
          />
          {voiceEnabled ? (
            <View style={styles.voiceFooter}>
              <Text style={styles.voiceHint} numberOfLines={1}>
                {voiceState.heardText
                  ? `Heard: "${voiceState.heardText}"`
                  : 'Built-in: "help me", "emergency", "sos", "call police"'}
              </Text>
              <Pressable onPress={simulateVoiceTrigger}>
                <Text style={styles.voiceTestLink}>Test Trigger</Text>
              </Pressable>
            </View>
          ) : null}
        </Card>

        {/* Live Telemetry Card */}
        <Card style={styles.telemetryCard}>
          <View style={styles.telemetryRow}>
            <TelemetryItem
              icon="crosshairs-gps"
              label="COORDINATES"
              value={formatCoords(runtime.lat, runtime.lng)}
              tint={runtime.running ? Colors.emeraldSafe : Colors.slateSubtle}
              flex={1.45}
            />
            <TelemetryItem
              icon="battery-high"
              label="BATTERY"
              value={`${runtime.batteryPercent}%`}
              tint={runtime.batteryPercent < 20 ? Colors.sosCrimson : Colors.emeraldSafe}
              flex={0.65}
            />
          </View>
          {runtime.locationAddress ? (
            <TelemetryItem
              icon="map-marker"
              label="ADDRESS"
              value={runtime.locationAddress}
              tint={Colors.emeraldSafe}
            />
          ) : null}
          <View style={styles.telemetryRow}>
            <TelemetryItem
              icon="account-group"
              label="TRUSTED CIRCLE"
              value={`${activeContactsCount} loved ones · ${activeAgenciesCount} agencies`}
              tint={Colors.infoBlue}
              flex={1.3}
            />
            <TelemetryItem
              icon="clock-check-outline"
              label="LAST SYNC"
              value={formatTimeMs(runtime.lastUploadMs)}
              tint={Colors.slateSubtle}
              flex={0.8}
            />
          </View>
        </Card>

        {/* Primary Discreet SOS Trigger */}
        <AppButton
          label={
            runtime.running && runtime.mode === 'DISCREET_SOS'
              ? 'Open Discreet SOS Console'
              : 'Activate Discreet Emergency SOS'
          }
          variant="danger"
          icon={<Ionicons name="eye-off" size={20} color={Colors.pureWhite} />}
          onPress={() => {
            if (runtime.running && runtime.mode === 'DISCREET_SOS') {
              onOpenDiscreetSos();
            } else if (sosCountdown === 0) {
              setSosCountdown(3);
            }
          }}
          style={styles.sosBtn}
          testID="trigger_sos_button"
        />

        {/* Quick Action Grid */}
        <View style={styles.quickRow}>
          <QuickActionCard
            icon="cellphone-lock"
            title="Anti-Theft Guard"
            subtitle={
              runtime.running && runtime.mode === 'ANTI_THEFT'
                ? `Armed · ${runtime.checkpointCount}/3 checkpoints`
                : 'Biometric & drift SOS'
            }
            accent={Colors.amberWarning}
            onPress={onOpenAntiTheft}
            testID="card_anti_theft"
          />
          <QuickActionCard
            icon="share-variant"
            title="Dispatch Alert"
            subtitle="Address, media & situation"
            accent={Colors.infoBlue}
            onPress={() => void handleDispatchAlert()}
            testID="card_share_location"
          />
        </View>
        <View style={styles.quickRow}>
          <QuickActionCard
            icon="account-group"
            title="Trusted Circle"
            subtitle={`${activeContactsCount} contacts · ${activeAgenciesCount} agencies`}
            accent={Colors.emeraldSafe}
            onPress={onOpenContacts}
            testID="card_trusted_circle"
          />
          <QuickActionCard
            icon="phone-alert"
            title="Call Emergency"
            subtitle={agencies.find((a) => a.alertEnabled)?.name ?? 'Tap to dial agency'}
            accent={Colors.sosCrimson}
            onPress={() => void handleCallEmergency()}
            testID="card_call_emergency"
          />
        </View>
      </View>
    </ScrollView>
  );
}

function TelemetryItem({
  icon,
  label,
  value,
  tint,
  flex,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
  tint: string;
  flex?: number;
}) {
  return (
    <View style={[styles.telItem, flex !== undefined ? { flex } : undefined]}>
      <MaterialCommunityIcons name={icon} size={18} color={tint} />
      <View style={{ flex: 1 }}>
        <Text style={styles.telLabel}>{label}</Text>
        <Text style={styles.telValue} numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function QuickActionCard({
  icon,
  title,
  subtitle,
  accent,
  onPress,
  testID,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  subtitle: string;
  accent: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Card onPress={onPress} style={styles.quickCard} testID={testID}>
      <MaterialCommunityIcons name={icon} size={26} color={accent} />
      <View>
        <Text style={styles.quickTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.quickSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 28,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 600,
    gap: 13,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  appTitle: {
    ...Typography.headlineMedium,
    color: Colors.offWhite,
  },
  greeting: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 8,
    borderRadius: Radii.pill,
  },
  syncStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncText: {
    ...Typography.labelSmall,
    color: Colors.offWhite,
    flex: 1,
    fontSize: 10.5,
  },
  bannerCard: {
    gap: 8,
  },
  bannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerTitleCrimson: {
    ...Typography.titleSmall,
    color: Colors.sosCrimson,
    fontWeight: '700',
  },
  bannerBody: {
    ...Typography.bodySmall,
    color: Colors.offWhite,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  theftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countdownTitle: {
    ...Typography.titleMedium,
    color: Colors.offWhite,
  },
  shieldCenter: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  voiceCard: {
    gap: 8,
  },
  voiceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.outlineSubtle,
  },
  voiceHint: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    flex: 1,
    fontSize: 10,
  },
  voiceTestLink: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
    fontWeight: '700',
  },
  telemetryCard: {
    gap: 12,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  telItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  telLabel: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    fontSize: 9.5,
  },
  telValue: {
    ...Typography.labelMedium,
    color: Colors.offWhite,
    fontSize: 11.5,
  },
  sosBtn: {
    minHeight: 56,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickCard: {
    flex: 1,
    minHeight: 108,
    justifyContent: 'space-between',
    padding: 14,
  },
  quickTitle: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
    marginTop: 8,
  },
  quickSubtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    marginTop: 2,
  },
});
