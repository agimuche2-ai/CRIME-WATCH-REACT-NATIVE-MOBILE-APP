import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CameraView } from 'expo-camera';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCrimeWatch } from '../context/CrimeWatchContext';
import { PinEntryPad } from '../components/PinEntryPad';
import { AppButton, DialogModal } from '../components/UiPrimitives';
import { saveCapturedPhoto, saveCapturedVideo } from '../media/evidenceStorage';
import { canUseBiometrics, verifyOwnerBiometric } from '../security/biometricHelper';
import { protectionService } from '../services/protectionService';
import { CameraFacing } from '../types/models';
import {
  assumeSituation,
  buildAlertMessage,
  buildEmailSubject,
  selectLatestEvidenceBundle,
} from '../util/alertMessageBuilder';
import {
  dialPhone,
  sendBroadcastEmailWithMedia,
  sendBroadcastSms,
  sendLocationSms,
  sendWhatsAppWithMedia,
  shareAlertBundle,
} from '../util/emergencyIntents';
import { formatBytes, formatCoords, formatDuration } from '../util/format';
import { Colors, Radii, Typography } from '../theme';

interface DiscreetSosScreenProps {
  onExit: () => void;
}

export function DiscreetSosScreen({ onExit }: DiscreetSosScreenProps) {
  const {
    profile,
    contacts,
    agencies,
    evidenceClips,
    runtime,
    stopActiveSession,
    verifyPinAndUnlock,
    recordFailedOwnerVerification,
    logVideoClipEvent,
    logPhotoClipEvent,
    updateCameraState,
    showMessage,
  } = useCrimeWatch();

  const cameraRef = useRef<CameraView | null>(null);
  const recordingStartRef = useRef<number>(0);
  const autoCaptureDoneRef = useRef(false);
  const isRecordingRef = useRef(false);

  const [hasCameraPerm, setHasCameraPerm] = useState(false);
  const [hasAudioPerm, setHasAudioPerm] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('FRONT');
  const [isVideoRecording, setIsVideoRecording] = useState(false);
  const [photosCaptured, setPhotosCaptured] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lowProfileOverlay, setLowProfileOverlay] = useState(false);
  const [showDispatchDialog, setShowDispatchDialog] = useState(false);
  const [showPinExitDialog, setShowPinExitDialog] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [canBiometric, setCanBiometric] = useState(false);

  // Permissions & biometric capability
  useEffect(() => {
    void canUseBiometrics().then(setCanBiometric);
    void (async () => {
      try {
        const cam = await Camera.requestCameraPermissionsAsync();
        setHasCameraPerm(cam.granted);
      } catch {
        setHasCameraPerm(false);
      }
      try {
        const mic = await Camera.requestMicrophonePermissionsAsync();
        setHasAudioPerm(mic.granted);
      } catch {
        setHasAudioPerm(false);
      }
    })();
  }, []);

  // Intercept Android hardware back button — require owner PIN
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowPinExitDialog(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  // Elapsed timer
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Clean up recording on unmount
  useEffect(() => {
    return () => {
      if (isRecordingRef.current) {
        try {
          cameraRef.current?.stopRecording();
        } catch {}
      }
    };
  }, []);

  const takeSnapshotPhoto = useCallback(async () => {
    if (!cameraRef.current || !hasCameraPerm) return;
    try {
      const pic = await cameraRef.current.takePictureAsync({ quality: 0.72 });
      if (pic?.uri) {
        const saved = saveCapturedPhoto(pic.uri, cameraFacing);
        if (saved) {
          setPhotosCaptured((n) => n + 1);
          await logPhotoClipEvent(saved.fileName, cameraFacing);
        }
      }
    } catch {
      // Camera may be busy transitioning
    }
  }, [cameraFacing, hasCameraPerm, logPhotoClipEvent]);

  const startVideoRecording = useCallback(async () => {
    if (!cameraRef.current || !hasCameraPerm || isRecordingRef.current) return;
    try {
      isRecordingRef.current = true;
      setIsVideoRecording(true);
      recordingStartRef.current = Date.now();
      await updateCameraState(cameraFacing, true);

      const video = await cameraRef.current.recordAsync({ maxDuration: 120 });
      const dur = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
      isRecordingRef.current = false;
      setIsVideoRecording(false);
      await updateCameraState(cameraFacing, false);

      if (video?.uri) {
        const saved = saveCapturedVideo(video.uri, cameraFacing);
        if (saved) {
          await logVideoClipEvent(saved.fileName, cameraFacing, dur);
        }
      }
    } catch {
      isRecordingRef.current = false;
      setIsVideoRecording(false);
      await updateCameraState(cameraFacing, false);
    }
  }, [cameraFacing, hasCameraPerm, logVideoClipEvent, updateCameraState]);

  const stopVideoRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    try {
      cameraRef.current?.stopRecording();
    } catch {
      isRecordingRef.current = false;
      setIsVideoRecording(false);
    }
  }, []);

  // Auto-snapshot when camera initializes
  useEffect(() => {
    if (cameraReady && hasCameraPerm && !autoCaptureDoneRef.current) {
      autoCaptureDoneRef.current = true;
      void takeSnapshotPhoto();
    }
  }, [cameraReady, hasCameraPerm, takeSnapshotPhoto]);

  const handleToggleCamera = () => {
    if (isRecordingRef.current) {
      stopVideoRecording();
    }
    setCameraFacing((prev) => (prev === 'BACK' ? 'FRONT' : 'BACK'));
  };

  const handleToggleAudio = async () => {
    if (runtime.audioRecordingActive) {
      await protectionService.stopAndLogAudioClip();
      showMessage('Audio clip saved to evidence');
    } else {
      await protectionService.startAudioCaptureIfPermitted();
      showMessage('Audio evidence recording started');
    }
  };

  const handleSubmitExitPin = async () => {
    const ok = await verifyPinAndUnlock(pinInput);
    setPinInput('');
    if (ok) {
      stopVideoRecording();
      setShowPinExitDialog(false);
      setPinError(null);
      await stopActiveSession();
      onExit();
    } else {
      setPinError('Incorrect PIN. Attempt logged.');
    }
  };

  const handleBiometricExit = async () => {
    await verifyOwnerBiometric({
      promptMessage: 'End SOS Session',
      onSuccess: () => {
        stopVideoRecording();
        setShowPinExitDialog(false);
        void stopActiveSession();
        onExit();
      },
      onFailedAttempt: () => {
        void recordFailedOwnerVerification();
        setPinError('Biometric mismatch logged.');
      },
      onError: (msg) => setPinError(msg),
    });
  };

  const timerText = formatDuration(elapsedSeconds);
  const evidenceBundle = useMemo(
    () => selectLatestEvidenceBundle(evidenceClips),
    [evidenceClips]
  );
  const evidenceUris = useMemo(() => evidenceBundle.map((c) => c.uri), [evidenceBundle]);
  const alertSubject = useMemo(() => buildEmailSubject(profile, runtime), [profile, runtime]);
  const alertMessage = useMemo(
    () => buildAlertMessage(profile, runtime, evidenceClips, photosCaptured),
    [profile, runtime, evidenceClips, photosCaptured]
  );

  const activeContacts = contacts.filter((c) => c.liveLocationEnabled);
  const activeAgencies = agencies.filter((a) => a.alertEnabled);
  const allPhones = Array.from(
    new Set([...activeAgencies.map((a) => a.phone), ...activeContacts.map((c) => c.phone)].filter(Boolean))
  );
  const allEmails = Array.from(
    new Set(
      [
        ...activeAgencies.map((a) => a.email),
        ...activeContacts.map((c) => c.email),
        profile?.recoveryEmail ?? '',
      ].filter(Boolean)
    )
  );

  return (
    <View style={styles.root}>
      {/* Live Camera Preview */}
      {hasCameraPerm ? (
        <CameraView
          ref={cameraRef}
          style={[styles.camera, { opacity: lowProfileOverlay ? 0.04 : 0.78 }]}
          facing={cameraFacing === 'FRONT' ? 'front' : 'back'}
          mode={isVideoRecording ? 'video' : 'picture'}
          mute={!hasAudioPerm}
          onCameraReady={() => setCameraReady(true)}
        />
      ) : (
        <View style={styles.noCamBg}>
          <Ionicons name="videocam-off-outline" size={44} color={Colors.discreetOnSurface} />
          <Text style={styles.noCamText}>
            Camera permission unavailable — audio & GPS tracking active
          </Text>
        </View>
      )}

      {/* Ultra-low-profile Stealth Overlay */}
      {lowProfileOverlay ? (
        <Pressable
          onPress={() => setLowProfileOverlay(false)}
          style={styles.stealthOverlay}
          testID="discreet_dim_overlay"
        >
          <Text style={styles.stealthTimer}>{timerText}</Text>
          <Text style={styles.stealthHint}>
            SOS recording active · Tap to show controls
          </Text>
        </Pressable>
      ) : (
        <SafeAreaView edges={['top', 'bottom']} style={styles.hudContainer}>
          {/* Top SOS Status Bar */}
          <View style={styles.topHud}>
            <View style={styles.topHudLeft}>
              <View style={styles.recDot} />
              <View>
                <Text style={styles.topHudTitle}>DISCREET SOS · {timerText}</Text>
                <Text style={styles.topHudCoords}>
                  {formatCoords(runtime.lat, runtime.lng)} · Photos: {photosCaptured}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => setLowProfileOverlay(true)}
              style={styles.hudIconBtn}
              testID="toggle_low_profile_button"
            >
              <Ionicons name="eye-off-outline" size={22} color={Colors.pureWhite} />
            </Pressable>
          </View>

          {/* Bottom Controls */}
          <View style={styles.bottomHud}>
            <View style={styles.statusStrip}>
              <Text style={styles.stripLabel}>
                Camera: {cameraFacing === 'FRONT' ? 'Front' : 'Back'} ·{' '}
                {isVideoRecording ? 'REC VIDEO' : 'READY'}
              </Text>
              <Text
                style={[
                  styles.stripLabel,
                  { color: runtime.offlineQueued ? Colors.amberWarning : Colors.emeraldSafe },
                ]}
              >
                {runtime.offlineQueued ? 'QUEUED OFFLINE' : 'SYNCED'}
              </Text>
            </View>

            {/* Capture Controls */}
            <View style={styles.controlsRow}>
              <Pressable
                onPress={handleToggleCamera}
                style={styles.circleBtn}
                testID="switch_camera_button"
              >
                <Ionicons name="camera-reverse-outline" size={24} color={Colors.pureWhite} />
              </Pressable>

              <Pressable
                onPress={() => void takeSnapshotPhoto()}
                style={[styles.circleBtn, { borderColor: Colors.emeraldSafe }]}
                testID="capture_photo_button"
              >
                <Ionicons name="camera-outline" size={24} color={Colors.emeraldSafe} />
              </Pressable>

              <Pressable
                onPress={() => {
                  if (isVideoRecording) stopVideoRecording();
                  else void startVideoRecording();
                }}
                style={[
                  styles.recordBtn,
                  { backgroundColor: isVideoRecording ? Colors.sosContainer : Colors.sosCrimson },
                ]}
                testID="toggle_video_record_button"
              >
                <Ionicons
                  name={isVideoRecording ? 'stop' : 'radio-button-on'}
                  size={34}
                  color={Colors.pureWhite}
                />
              </Pressable>

              <Pressable
                onPress={() => void handleToggleAudio()}
                style={[
                  styles.circleBtn,
                  {
                    backgroundColor: runtime.audioRecordingActive
                      ? Colors.sosContainer
                      : 'rgba(17, 28, 45, 0.9)',
                    borderColor: runtime.audioRecordingActive
                      ? Colors.sosCrimson
                      : Colors.slateBorder,
                  },
                ]}
                testID="toggle_audio_record_button"
              >
                <Ionicons
                  name={runtime.audioRecordingActive ? 'mic' : 'mic-off-outline'}
                  size={24}
                  color={Colors.pureWhite}
                />
              </Pressable>
            </View>

            {/* Bottom Actions */}
            <View style={styles.bottomBtnsRow}>
              <AppButton
                label="Dispatch"
                variant="outline"
                compact
                borderColor={Colors.infoBlue}
                textColor={Colors.infoBlue}
                icon={<Ionicons name="send-outline" size={15} color={Colors.infoBlue} />}
                onPress={() => setShowDispatchDialog(true)}
                style={{ flex: 1 }}
                testID="dispatch_circle_button"
              />
              <AppButton
                label="Dim"
                variant="outline"
                compact
                icon={<Ionicons name="eye-outline" size={15} color={Colors.offWhite} />}
                onPress={() => setLowProfileOverlay(true)}
                style={{ flex: 0.85 }}
              />
              <AppButton
                label="Stop PIN"
                compact
                icon={<Ionicons name="lock-closed" size={15} color={Colors.midnightNavy} />}
                onPress={() => setShowPinExitDialog(true)}
                style={{ flex: 1.15 }}
                testID="stop_sos_button"
              />
            </View>
          </View>
        </SafeAreaView>
      )}

      {/* Dispatch Trusted Circle Dialog */}
      <DialogModal
        visible={showDispatchDialog}
        title="Dispatch Trusted Circle"
        onClose={() => setShowDispatchDialog(false)}
        footer={
          <>
            <AppButton
              label="Close"
              variant="ghost"
              compact
              onPress={() => setShowDispatchDialog(false)}
            />
            <AppButton
              label="Share Bundle"
              compact
              icon={<Ionicons name="share-outline" size={15} color={Colors.midnightNavy} />}
              onPress={() => void shareAlertBundle(alertSubject, alertMessage, evidenceUris)}
              testID="share_alert_bundle_button"
            />
          </>
        }
      >
        <View style={styles.dispatchInfoBox}>
          <View style={styles.rowCenter}>
            <MaterialCommunityIcons name="map-marker" size={16} color={Colors.emeraldSafe} />
            <Text style={styles.dispatchLocText}>
              {runtime.locationAddress || formatCoords(runtime.lat, runtime.lng)}
            </Text>
          </View>
          <Text style={styles.dispatchBodyText}>
            {assumeSituation(
              runtime.mode,
              runtime.status,
              runtime.triggerReason || `${runtime.mode} triggered`,
              runtime.failedAuthAttempts,
              runtime.checkpointCount
            )}
          </Text>
        </View>

        <View style={styles.dispatchInfoBox}>
          <Text style={styles.dispatchAttachText}>
            {evidenceBundle.length === 0
              ? 'Evidence bundle: live recording in progress (capture snapshot or stop clip to attach).'
              : `Attached: ${evidenceBundle
                  .map(
                    (c) =>
                      `${c.isPhoto ? 'Photo' : c.isVideo ? 'Video' : 'Audio'} (${formatBytes(
                        c.sizeBytes
                      )})`
                  )
                  .join(', ')}`}
          </Text>
        </View>

        <View style={styles.dispatchActionRow}>
          <AppButton
            label="WhatsApp"
            variant="outline"
            compact
            borderColor={Colors.emeraldSafe}
            textColor={Colors.emeraldSafe}
            icon={<Ionicons name="logo-whatsapp" size={15} color={Colors.emeraldSafe} />}
            onPress={() =>
              void sendWhatsAppWithMedia(allPhones[0], alertMessage, evidenceUris)
            }
            style={{ flex: 1 }}
            testID="broadcast_whatsapp_button"
          />
          <AppButton
            label="Email All"
            variant="outline"
            compact
            icon={<Ionicons name="mail-outline" size={15} color={Colors.offWhite} />}
            onPress={() =>
              void sendBroadcastEmailWithMedia(
                allEmails,
                alertSubject,
                alertMessage,
                evidenceUris
              )
            }
            style={{ flex: 1 }}
            testID="broadcast_email_button"
          />
        </View>

        <AppButton
          label={`SMS All (${allPhones.length}) with Address & Situation`}
          variant="outline"
          compact
          borderColor={Colors.infoBlue}
          textColor={Colors.infoBlue}
          icon={<Ionicons name="chatbubble-ellipses-outline" size={15} color={Colors.infoBlue} />}
          onPress={() => void sendBroadcastSms(allPhones, alertMessage)}
          testID="broadcast_sms_button"
        />

        {[...activeAgencies.map((a) => ({
          id: a.id,
          name: a.name,
          subtitle: `Security Agency · ${a.phone}`,
          phone: a.phone,
          email: a.email,
        })),
        ...activeContacts.map((c) => ({
          id: c.id,
          name: c.name,
          subtitle: c.relationship || 'Trusted Contact',
          phone: c.phone,
          email: c.email,
        }))].map((entry) => (
          <View key={entry.id} style={styles.dispatchRowCard}>
            <Text style={styles.dispatchRowName} numberOfLines={1}>
              {entry.name}
            </Text>
            <Text style={styles.dispatchRowSub} numberOfLines={1}>
              {entry.subtitle}
            </Text>
            <View style={styles.dispatchRowIcons}>
              <Pressable onPress={() => void dialPhone(entry.phone)} style={styles.miniIcon}>
                <Ionicons name="call" size={18} color={Colors.emeraldSafe} />
              </Pressable>
              <Pressable
                onPress={() =>
                  void sendWhatsAppWithMedia(entry.phone, alertMessage, evidenceUris)
                }
                style={styles.miniIcon}
              >
                <Ionicons name="logo-whatsapp" size={18} color={Colors.emeraldSafe} />
              </Pressable>
              <Pressable
                onPress={() => void sendLocationSms(entry.phone, alertMessage)}
                style={styles.miniIcon}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={Colors.infoBlue} />
              </Pressable>
              {entry.email ? (
                <Pressable
                  onPress={() =>
                    void sendBroadcastEmailWithMedia(
                      [entry.email],
                      alertSubject,
                      alertMessage,
                      evidenceUris
                    )
                  }
                  style={styles.miniIcon}
                >
                  <Ionicons name="mail-outline" size={18} color={Colors.offWhite} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
      </DialogModal>

      {/* Owner Verification Exit Dialog */}
      <DialogModal
        visible={showPinExitDialog}
        title="Owner Verification Required"
        onClose={() => {
          setShowPinExitDialog(false);
          setPinInput('');
          setPinError(null);
        }}
        footer={
          <AppButton
            label="Keep Active"
            variant="ghost"
            compact
            onPress={() => {
              setShowPinExitDialog(false);
              setPinInput('');
              setPinError(null);
            }}
          />
        }
      >
        <Text style={styles.pinSubtitle}>
          Enter your Safe PIN to stop Discreet SOS recording and end the active emergency session.
        </Text>
        {pinError ? <Text style={styles.pinError}>{pinError}</Text> : null}
        <PinEntryPad
          pinLength={pinInput.length}
          maxLength={6}
          onDigit={(d) => setPinInput((p) => (p.length < 6 ? p + d : p))}
          onBackspace={() => setPinInput((p) => p.slice(0, -1))}
          onSubmit={() => void handleSubmitExitPin()}
          submitLabel="Stop"
        />
        {profile?.biometricEnabled && canBiometric ? (
          <AppButton
            label="Verify with Biometric"
            variant="ghost"
            compact
            textColor={Colors.emeraldSafe}
            icon={
              <Ionicons
                name={Platform.OS === 'ios' ? 'scan-outline' : 'finger-print'}
                size={18}
                color={Colors.emeraldSafe}
              />
            }
            onPress={() => void handleBiometricExit()}
          />
        ) : null}
      </DialogModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.discreetSurface,
  },
  camera: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  noCamBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 32,
  },
  noCamText: {
    ...Typography.bodySmall,
    color: Colors.discreetOnSurface,
    textAlign: 'center',
  },
  stealthOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stealthTimer: {
    ...Typography.displayLarge,
    color: 'rgba(71, 85, 105, 0.55)',
  },
  stealthHint: {
    ...Typography.bodySmall,
    color: 'rgba(71, 85, 105, 0.45)',
  },
  hudContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(5, 8, 13, 0.88)',
    borderColor: `${Colors.sosCrimson}88`,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  topHudLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  recDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: Colors.sosCrimson,
  },
  topHudTitle: {
    ...Typography.labelMedium,
    color: Colors.pureWhite,
    fontWeight: '700',
  },
  topHudCoords: {
    ...Typography.labelSmall,
    color: Colors.emeraldSafe,
    fontSize: 10.5,
  },
  hudIconBtn: {
    padding: 8,
  },
  bottomHud: {
    gap: 14,
  },
  statusStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(5, 8, 13, 0.88)',
    borderColor: Colors.slateBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  stripLabel: {
    ...Typography.labelSmall,
    color: Colors.slateSubtle,
    fontSize: 10.5,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  circleBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(17, 28, 45, 0.92)',
    borderWidth: 1.5,
    borderColor: Colors.slateBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: Colors.pureWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBtnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dispatchInfoBox: {
    backgroundColor: Colors.elevatedSlate,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dispatchLocText: {
    ...Typography.labelMedium,
    color: Colors.emeraldSafe,
    flex: 1,
  },
  dispatchBodyText: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  dispatchAttachText: {
    ...Typography.labelSmall,
    color: Colors.infoBlue,
    fontSize: 10.5,
  },
  dispatchActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dispatchRowCard: {
    backgroundColor: Colors.elevatedSlate,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dispatchRowName: {
    ...Typography.titleSmall,
    color: Colors.offWhite,
  },
  dispatchRowSub: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
  },
  dispatchRowIcons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
    marginTop: 4,
  },
  miniIcon: {
    padding: 6,
  },
  pinSubtitle: {
    ...Typography.bodySmall,
    color: Colors.slateSubtle,
    textAlign: 'center',
  },
  pinError: {
    ...Typography.bodySmall,
    color: Colors.sosCrimson,
    textAlign: 'center',
  },
});
