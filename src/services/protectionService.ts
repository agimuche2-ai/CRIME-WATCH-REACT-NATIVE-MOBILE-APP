// Cross-platform Protection Service — ported from Android ProtectionForegroundService.kt
// Handles live GPS tracking, 3-checkpoint Anti-Theft drift detection, battery telemetry,
// 60s segmented audio evidence capture (expo-audio), status notifications, and offline sync.
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import * as Notifications from 'expo-notifications';
import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import {
  CameraFacing,
  EventType,
  INITIAL_RUNTIME_SNAPSHOT,
  ProtectionRuntimeSnapshot,
  SESSION_MODE_LABELS,
  SessionMode,
  SessionStatus,
} from '../types/models';
import { crimeWatchRepository } from '../data/crimeWatchRepository';
import { offlineSyncManager } from '../data/offlineSyncManager';
import { saveCapturedAudio } from '../media/evidenceStorage';
import { buildCompactSummary } from '../util/alertMessageBuilder';
import { distanceMeters, generateId } from '../util/format';
import { getCachedAddress, resolveAddress } from '../util/locationAddressResolver';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const CHANNEL_ID = 'crime_watch_protection_channel';
const NOTIFICATION_ID = 'crime_watch_active_status';

type RuntimeListener = (snapshot: ProtectionRuntimeSnapshot) => void;

class ProtectionServiceImpl {
  private snapshot: ProtectionRuntimeSnapshot = { ...INITIAL_RUNTIME_SNAPSHOT };
  private listeners = new Set<RuntimeListener>();

  private locationSub: Location.LocationSubscription | null = null;
  private audioRecorder: InstanceType<typeof AudioModule.AudioRecorder> | null = null;
  private audioSegmentTimer: ReturnType<typeof setTimeout> | null = null;
  private audioStartedAtMs = 0;
  private wantsAudio = false;

  private lastCheckpointCoords: { lat: number; lng: number } | null = null;
  private activeSessionId: string | null = null;
  private currentMode: SessionMode = 'PROTECTION';
  private currentStatus: SessionStatus = 'ACTIVE';
  private sharedEmails: string[] = [];
  private ownerName = 'Crime Watch User';
  private recoveryEmail = '';
  private intervalSec = 20;
  private checkpointRadiusMeters = 50;
  private checkpointCount = 0;
  private failedAuthAttempts = 0;
  private triggerReason = '';
  private lastAddress = '';
  private onEvidenceSaved: (() => void) | null = null;

  setOnEvidenceSaved(cb: (() => void) | null): void {
    this.onEvidenceSaved = cb;
  }

  getSnapshot(): ProtectionRuntimeSnapshot {
    return this.snapshot;
  }

  subscribe(listener: RuntimeListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  update(partial: Partial<ProtectionRuntimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.listeners.forEach((l) => l(this.snapshot));
  }

  private async ensureNotificationChannel(): Promise<void> {
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Crime Watch Active Protection',
          importance: Notifications.AndroidImportance.LOW,
          description: 'Visible notification while live tracking or SOS recording is active.',
        });
      } catch {
        // Non-fatal
      }
    }
  }

  private async showStatusNotification(body: string): Promise<void> {
    try {
      await this.ensureNotificationChannel();
      await Notifications.dismissNotificationAsync(NOTIFICATION_ID).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier: NOTIFICATION_ID,
        content: {
          title: 'Crime Watch',
          body,
          sticky: Platform.OS === 'android',
        },
        trigger: null,
      });
    } catch {
      // Notifications may be unavailable in simulator or denied
    }
  }

  private async clearStatusNotification(): Promise<void> {
    try {
      await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
    } catch {
      // Ignore
    }
  }

  private async readBatteryPercent(): Promise<number> {
    try {
      const level = await Battery.getBatteryLevelAsync();
      if (level < 0) return 100; // Simulator returns -1
      return Math.min(100, Math.max(0, Math.round(level * 100)));
    } catch {
      return 100;
    }
  }

  async startSession(params: {
    mode: SessionMode;
    ownerName: string;
    recoveryEmail: string;
    intervalSec: number;
    checkpointRadiusMeters: number;
    recordAudio: boolean;
    sharedEmails: string[];
    triggerReason: string;
  }): Promise<void> {
    this.currentMode = params.mode;
    this.ownerName = params.ownerName || 'Crime Watch User';
    this.recoveryEmail = params.recoveryEmail;
    this.intervalSec = Math.min(300, Math.max(10, params.intervalSec));
    this.checkpointRadiusMeters = Math.min(500, Math.max(15, params.checkpointRadiusMeters));
    this.wantsAudio = params.recordAudio;
    this.sharedEmails = params.sharedEmails;
    this.checkpointCount = 0;
    this.failedAuthAttempts = 0;
    this.lastCheckpointCoords = null;
    this.currentStatus = 'ACTIVE';
    this.triggerReason = params.triggerReason || `${SESSION_MODE_LABELS[params.mode]} triggered`;
    this.lastAddress = getCachedAddress();

    const battery = await this.readBatteryPercent();
    const summary = buildCompactSummary(
      this.currentMode,
      this.currentStatus,
      this.triggerReason,
      this.lastAddress,
      this.snapshot.lat,
      this.snapshot.lng,
      0,
      0
    );

    this.update({
      running: true,
      mode: this.currentMode,
      status: 'ACTIVE',
      batteryPercent: battery,
      checkpointCount: 0,
      checkpointRadiusMeters: this.checkpointRadiusMeters,
      failedAuthAttempts: 0,
      locationAddress: this.lastAddress,
      triggerReason: this.triggerReason,
      statusMessage: offlineSyncManager.getIsOnline()
        ? 'Connecting live tracking...'
        : 'Offline mode — queuing locally',
    });

    const notifLabel =
      this.currentMode === 'DISCREET_SOS'
        ? 'Discreet SOS active — Capturing evidence & GPS'
        : this.currentMode === 'ANTI_THEFT'
        ? 'Anti-Theft Guard armed — Monitoring checkpoints'
        : 'Active Protection — Live location tracking enabled';
    void this.showStatusNotification(notifLabel);

    const online = offlineSyncManager.getIsOnline();
    const cameraFacing: CameraFacing = this.currentMode === 'DISCREET_SOS' ? 'BACK' : 'NONE';
    const createdId = online
      ? await crimeWatchRepository.createSession({
          ownerName: this.ownerName,
          mode: this.currentMode,
          status: 'ACTIVE',
          batteryPercent: battery,
          recordingActive: this.currentMode === 'DISCREET_SOS',
          audioRecordingActive: this.wantsAudio,
          cameraFacing,
          sharedWithEmails: this.sharedEmails,
          summaryNote: summary,
          recoveryEmail: this.recoveryEmail,
        })
      : null;

    if (createdId) {
      this.activeSessionId = createdId;
      this.update({
        sessionId: createdId,
        sharedEmails: this.sharedEmails,
        lastUploadMs: Date.now(),
        offlineQueued: false,
        statusMessage: `${SESSION_MODE_LABELS[this.currentMode]} active`,
      });
    } else {
      const localId = generateId('local');
      this.activeSessionId = localId;
      await offlineSyncManager.enqueue({
        op: 'create',
        localId,
        ownerName: this.ownerName,
        mode: this.currentMode,
        status: 'ACTIVE',
        lat: this.snapshot.lat,
        lng: this.snapshot.lng,
        accuracy: this.snapshot.accuracyMeters,
        speed: this.snapshot.speedMps,
        batteryPercent: battery,
        recordingActive: this.currentMode === 'DISCREET_SOS',
        audioRecordingActive: this.wantsAudio,
        cameraFacing,
        sharedWithEmails: this.sharedEmails,
        summaryNote: `${summary} (recorded offline)`,
        recoveryEmail: this.recoveryEmail,
      });
      this.update({
        sessionId: localId,
        sharedEmails: this.sharedEmails,
        lastUploadMs: Date.now(),
        offlineQueued: true,
        statusMessage: 'Offline — queued locally for cloud sync',
      });
    }

    const sid = this.activeSessionId;
    if (sid) {
      await this.pushEvent({
        sid,
        type: this.currentMode === 'DISCREET_SOS' ? 'SOS_START' : 'LOCATION',
        lat: this.snapshot.lat,
        lng: this.snapshot.lng,
        accuracy: this.snapshot.accuracyMeters,
        battery,
        note: summary,
      });
    }

    await this.startLocationUpdates();
    if (this.wantsAudio) {
      await this.startAudioCaptureIfPermitted();
    }
  }

  private async startLocationUpdates(): Promise<void> {
    this.stopLocationUpdates();
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        const req = await Location.requestForegroundPermissionsAsync();
        if (!req.granted) {
          this.update({ statusMessage: 'Location permission needed' });
          return;
        }
      }

      // Immediate last-known fix for fast UX
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) {
        void this.handleLocation(last);
      }

      this.locationSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: this.intervalSec * 1000,
          distanceInterval: 5,
        },
        (loc) => {
          void this.handleLocation(loc);
        }
      );
    } catch {
      this.update({ statusMessage: 'Unable to acquire GPS signal' });
    }
  }

  private stopLocationUpdates(): void {
    try {
      this.locationSub?.remove();
    } catch {
      // Ignore
    }
    this.locationSub = null;
  }

  private async handleLocation(location: Location.LocationObject): Promise<void> {
    const battery = await this.readBatteryPercent();
    const lat = location.coords.latitude;
    const lng = location.coords.longitude;
    const accuracy = Math.max(0, location.coords.accuracy ?? 0);
    const speed = Math.max(0, location.coords.speed ?? 0);

    let checkpointTriggered = false;
    if (this.currentMode === 'ANTI_THEFT') {
      if (!this.lastCheckpointCoords) {
        this.lastCheckpointCoords = { lat, lng };
      } else {
        const drift = distanceMeters(
          this.lastCheckpointCoords.lat,
          this.lastCheckpointCoords.lng,
          lat,
          lng
        );
        if (drift >= this.checkpointRadiusMeters) {
          this.lastCheckpointCoords = { lat, lng };
          this.checkpointCount += 1;
          checkpointTriggered = true;
        }
      }
    }

    this.update({
      lat,
      lng,
      accuracyMeters: accuracy,
      speedMps: speed,
      batteryPercent: battery,
      checkpointCount: this.checkpointCount,
      lastUploadMs: Date.now(),
    });

    const sid = this.activeSessionId;
    if (sid) {
      const resolved = await resolveAddress(lat, lng);
      const addressChanged = Boolean(resolved && resolved !== this.lastAddress);
      if (resolved) {
        this.lastAddress = resolved;
        this.update({ locationAddress: resolved });
      }
      const updatedSummary =
        addressChanged || checkpointTriggered
          ? buildCompactSummary(
              this.currentMode,
              this.currentStatus,
              this.triggerReason,
              this.lastAddress,
              lat,
              lng,
              this.failedAuthAttempts,
              this.checkpointCount
            )
          : undefined;

      await this.pushSessionUpdate(sid, {
        lat,
        lng,
        accuracy,
        speed,
        batteryPercent: battery,
        checkpointCount: this.checkpointCount,
        summaryNote: updatedSummary,
      });

      const locSuffix = this.lastAddress ? ` — ${this.lastAddress}` : '';
      await this.pushEvent({
        sid,
        type: checkpointTriggered ? 'CHECKPOINT' : 'LOCATION',
        lat,
        lng,
        accuracy,
        battery,
        note: (checkpointTriggered
          ? `Movement checkpoint #${this.checkpointCount} (>${Math.round(this.checkpointRadiusMeters)}m drift)${locSuffix}`
          : `Live GPS breadcrumb${locSuffix}`
        ).slice(0, 490),
      });
    }

    if (checkpointTriggered && this.checkpointCount >= 3 && this.currentStatus !== 'THEFT_SUSPECTED') {
      await this.triggerTheftAlert('Device moved across 3 unverified location checkpoints');
    }
  }

  async reportFailedAuth(attempts: number, immediateSos: boolean): Promise<void> {
    this.failedAuthAttempts = attempts;
    this.update({ failedAuthAttempts: attempts });

    const sid = this.activeSessionId;
    if (sid) {
      await this.pushSessionUpdate(sid, { failedAuthAttempts: attempts });
      await this.pushEvent({
        sid,
        type: 'AUTH_FAILURE',
        lat: this.snapshot.lat,
        lng: this.snapshot.lng,
        accuracy: this.snapshot.accuracyMeters,
        battery: this.snapshot.batteryPercent,
        note: `Failed owner verification attempt #${attempts}`,
      });
    }

    if ((immediateSos || attempts >= 3) && this.currentStatus !== 'THEFT_SUSPECTED') {
      await this.triggerTheftAlert(
        immediateSos
          ? 'Failed biometric/PIN unlock attempt'
          : '3 consecutive failed owner verification attempts'
      );
    }
  }

  async triggerTheftAlert(reason: string): Promise<void> {
    this.currentStatus = 'THEFT_SUSPECTED';
    this.triggerReason = reason;
    this.update({
      status: 'THEFT_SUSPECTED',
      triggerReason: reason,
      statusMessage: `THEFT ALERT: ${reason}`,
    });
    void this.showStatusNotification(`ALERT: Theft suspected — ${reason}`);

    if (!this.snapshot.audioRecordingActive) {
      this.wantsAudio = true;
      await this.startAudioCaptureIfPermitted();
    }

    const sid = this.activeSessionId;
    if (!sid) return;
    const addr = (await resolveAddress(this.snapshot.lat, this.snapshot.lng)) || this.lastAddress;
    if (addr) {
      this.lastAddress = addr;
      this.update({ locationAddress: addr });
    }
    const summary = buildCompactSummary(
      this.currentMode,
      'THEFT_SUSPECTED',
      reason,
      addr,
      this.snapshot.lat,
      this.snapshot.lng,
      this.failedAuthAttempts,
      this.checkpointCount
    );
    await this.pushSessionUpdate(sid, {
      status: 'THEFT_SUSPECTED',
      summaryNote: summary,
      audioRecordingActive: this.snapshot.audioRecordingActive,
      recordingActive: true,
    });
    await this.pushEvent({
      sid,
      type: 'THEFT_ALERT',
      lat: this.snapshot.lat,
      lng: this.snapshot.lng,
      accuracy: this.snapshot.accuracyMeters,
      battery: this.snapshot.batteryPercent,
      note: `${summary} Recovery: ${this.recoveryEmail}`.slice(0, 490),
    });
  }

  async startAudioCaptureIfPermitted(): Promise<void> {
    this.wantsAudio = true;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        this.update({ statusMessage: 'Microphone permission needed for audio' });
        return;
      }

      await this.stopAudioSegmentOnly();
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'mixWithOthers',
        shouldRouteThroughEarpiece: false,
      });

      const recorder = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
      await recorder.prepareToRecordAsync();
      recorder.record();

      this.audioRecorder = recorder;
      this.audioStartedAtMs = Date.now();
      this.update({ audioRecordingActive: true });

      this.audioSegmentTimer = setTimeout(() => {
        if (this.wantsAudio) {
          void (async () => {
            await this.stopAndLogAudioClip();
            await this.startAudioCaptureIfPermitted();
          })();
        }
      }, 60_000);
    } catch {
      this.update({ audioRecordingActive: false });
    }
  }

  async stopAndLogAudioClip(): Promise<void> {
    this.wantsAudio = false;
    const durationSec =
      this.audioStartedAtMs > 0
        ? Math.max(1, Math.round((Date.now() - this.audioStartedAtMs) / 1000))
        : 0;
    const recorder = this.audioRecorder;
    const savedUri = await this.stopAudioSegmentOnly();
    this.update({ audioRecordingActive: false });

    const uriToCopy = savedUri || recorder?.uri;
    if (!uriToCopy) return;

    const savedClip = saveCapturedAudio(uriToCopy);
    if (savedClip) {
      this.update({ lastAudioClipName: savedClip.fileName });
      this.onEvidenceSaved?.();
      const sid = this.activeSessionId;
      if (sid) {
        await this.pushEvent({
          sid,
          type: 'AUDIO_CLIP',
          lat: this.snapshot.lat,
          lng: this.snapshot.lng,
          accuracy: this.snapshot.accuracyMeters,
          battery: this.snapshot.batteryPercent,
          note: `Audio evidence clip saved locally (${durationSec}s)`,
          mediaFileName: savedClip.fileName,
          durationSec,
        });
      }
    }
  }

  private async stopAudioSegmentOnly(): Promise<string | null> {
    if (this.audioSegmentTimer) {
      clearTimeout(this.audioSegmentTimer);
      this.audioSegmentTimer = null;
    }
    const rec = this.audioRecorder;
    this.audioRecorder = null;
    if (!rec) return null;
    try {
      await rec.stop();
      return rec.uri;
    } catch {
      return rec.uri ?? null;
    }
  }

  async stopSession(): Promise<void> {
    this.wantsAudio = false;
    await this.stopAndLogAudioClip();
    this.stopLocationUpdates();
    await this.clearStatusNotification();

    const sid = this.activeSessionId;
    if (sid) {
      await this.pushEvent({
        sid,
        type: 'SOS_STOP',
        lat: this.snapshot.lat,
        lng: this.snapshot.lng,
        accuracy: this.snapshot.accuracyMeters,
        battery: this.snapshot.batteryPercent,
        note: 'Session ended safely by owner',
      });
      await this.pushSessionUpdate(sid, {
        status: 'ENDED',
        recordingActive: false,
        audioRecordingActive: false,
        cameraFacing: 'NONE',
        summaryNote: 'Session ended safely',
      });
      await crimeWatchRepository.updateProtectionFlags({
        protectionActive: false,
        antiTheftArmed: false,
      });
    }

    this.activeSessionId = null;
    this.lastCheckpointCoords = null;
    this.checkpointCount = 0;
    this.failedAuthAttempts = 0;
    this.snapshot = { ...INITIAL_RUNTIME_SNAPSHOT };
    this.listeners.forEach((l) => l(this.snapshot));
  }

  private async pushSessionUpdate(
    sid: string,
    updates: {
      status?: SessionStatus;
      lat?: number;
      lng?: number;
      accuracy?: number;
      speed?: number;
      batteryPercent?: number;
      checkpointCount?: number;
      failedAuthAttempts?: number;
      recordingActive?: boolean;
      audioRecordingActive?: boolean;
      cameraFacing?: CameraFacing;
      summaryNote?: string;
    }
  ): Promise<void> {
    if (!sid.startsWith('local_') && offlineSyncManager.getIsOnline()) {
      const ok = await crimeWatchRepository.updateSession(sid, updates);
      if (ok) {
        this.update({ offlineQueued: false });
        return;
      }
    }
    await offlineSyncManager.enqueue({ op: 'update', sessionId: sid, ...updates });
    this.update({ offlineQueued: true });
  }

  private async pushEvent(params: {
    sid: string;
    type: EventType;
    lat: number;
    lng: number;
    accuracy: number;
    battery: number;
    note: string;
    mediaFileName?: string;
    cameraFacing?: CameraFacing;
    durationSec?: number;
  }): Promise<void> {
    if (!params.sid.startsWith('local_') && offlineSyncManager.getIsOnline()) {
      const ok = await crimeWatchRepository.logSessionEvent({
        sessionId: params.sid,
        sharedWithEmails: this.sharedEmails,
        eventType: params.type,
        lat: params.lat,
        lng: params.lng,
        accuracy: params.accuracy,
        batteryPercent: params.battery,
        note: params.note,
        mediaFileName: params.mediaFileName,
        cameraFacing: params.cameraFacing,
        durationSec: params.durationSec,
      });
      if (ok) return;
    }
    await offlineSyncManager.enqueue({
      op: 'event',
      sessionId: params.sid,
      sharedWithEmails: this.sharedEmails,
      eventType: params.type,
      lat: params.lat,
      lng: params.lng,
      accuracy: params.accuracy,
      batteryPercent: params.battery,
      note: params.note,
      mediaFileName: params.mediaFileName ?? '',
      cameraFacing: params.cameraFacing ?? 'NONE',
      durationSec: params.durationSec ?? 0,
    });
    this.update({ offlineQueued: true });
  }
}

export const protectionService = new ProtectionServiceImpl();
