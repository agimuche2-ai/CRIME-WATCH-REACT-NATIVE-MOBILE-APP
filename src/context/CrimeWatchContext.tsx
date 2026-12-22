// Unified App State & ViewModel Context — ported from Android SafetyViewModel.kt
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  AgencyType,
  AuthUser,
  CameraFacing,
  INITIAL_RUNTIME_SNAPSHOT,
  LocalEvidenceClip,
  ProtectionRuntimeSnapshot,
  SafetySession,
  SecurityAgency,
  SESSION_MODE_LABELS,
  SessionEvent,
  SessionMode,
  TrustedContact,
  UserProfile,
} from '../types/models';
import { crimeWatchRepository } from '../data/crimeWatchRepository';
import { getFirebaseAuth, isFirebaseConfigured } from '../data/firebaseConfig';
import { offlineSyncManager } from '../data/offlineSyncManager';
import { deleteClip, listClips } from '../media/evidenceStorage';
import { hashPin, verifyPin } from '../security/pinSecurity';
import { protectionService } from '../services/protectionService';
import { VoiceState, VoiceTriggerManager } from '../voice/voiceTriggerManager';

const LOCAL_AUTH_KEY = '@crime_watch/local_auth_user_v1';

interface CrimeWatchContextValue {
  authReady: boolean;
  user: AuthUser | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  contacts: TrustedContact[];
  agencies: SecurityAgency[];
  mySessions: SafetySession[];
  sharedSessions: SafetySession[];
  evidenceClips: LocalEvidenceClip[];
  selectedSessionEvents: SessionEvent[];
  selectedEventsLoading: boolean;
  runtime: ProtectionRuntimeSnapshot;
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  voiceEnabled: boolean;
  voicePhrase: string;
  voiceState: VoiceState;
  immediateSosOnFailedAuth: boolean;
  antiTheftFailedAttempts: number;
  checkpointRadiusMeters: number;
  toastMessage: string | null;
  autoLaunchSosTick: number;
  isCloudConfigured: boolean;

  dismissToast: () => void;
  showMessage: (msg: string) => void;

  signInLocal: (name: string, email: string) => Promise<void>;
  signInWithEmail: (email: string, password: string, createAccount: boolean) => Promise<void>;
  signInWithGoogleIdToken: (idToken: string) => Promise<void>;
  signOut: () => Promise<void>;

  saveProfile: (params: {
    displayName: string;
    phone: string;
    recoveryEmail: string;
    safetyNote: string;
    newPin?: string | null;
    biometricEnabled: boolean;
    trackingIntervalSec: number;
    voiceTriggerEnabled?: boolean;
    voiceTriggerPhrase?: string;
    immediateSosOnFailedAuth?: boolean;
  }) => Promise<void>;

  saveContact: (params: {
    contactId?: string | null;
    name: string;
    relationship: string;
    phone: string;
    email: string;
    priority: number;
    liveLocationEnabled: boolean;
    mediaAlertsEnabled: boolean;
  }) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;

  saveAgency: (params: {
    agencyId?: string | null;
    name: string;
    agencyType: AgencyType;
    phone: string;
    email: string;
    dispatchNote: string;
    alertEnabled: boolean;
  }) => Promise<void>;
  deleteAgency: (id: string) => Promise<void>;

  startProtection: (mode: SessionMode, recordAudio?: boolean, triggerReason?: string) => Promise<void>;
  stopActiveSession: () => Promise<void>;
  verifyPinAndUnlock: (pin: string) => Promise<boolean>;
  recordFailedOwnerVerification: () => Promise<void>;
  triggerManualTheftAlert: (reason: string) => Promise<void>;

  setVoiceTriggerEnabled: (enabled: boolean, phrase?: string) => Promise<void>;
  simulateVoiceTrigger: () => void;
  setImmediateSosOnFailedAuth: (enabled: boolean) => Promise<void>;
  setCheckpointRadius: (meters: number) => void;
  triggerManualSync: () => void;

  selectSessionForTimeline: (sessionId: string | null, isOwner: boolean) => void;
  deleteSession: (sessionId: string) => Promise<void>;
  refreshEvidenceClips: () => void;
  deleteEvidenceClip: (uri: string) => void;
  logVideoClipEvent: (fileName: string, facing: CameraFacing, durationSec: number) => Promise<void>;
  logPhotoClipEvent: (fileName: string, facing: CameraFacing) => Promise<void>;
  updateCameraState: (facing: CameraFacing, recording: boolean) => Promise<void>;
}

const CrimeWatchContext = createContext<CrimeWatchContextValue | null>(null);

export function CrimeWatchProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [agencies, setAgencies] = useState<SecurityAgency[]>([]);
  const [mySessions, setMySessions] = useState<SafetySession[]>([]);
  const [sharedSessions, setSharedSessions] = useState<SafetySession[]>([]);
  const [evidenceClips, setEvidenceClips] = useState<LocalEvidenceClip[]>([]);
  const [selectedSession, setSelectedSession] = useState<{ id: string; isOwner: boolean } | null>(null);
  const [selectedSessionEvents, setSelectedSessionEvents] = useState<SessionEvent[]>([]);
  const [selectedEventsLoading, setSelectedEventsLoading] = useState(false);

  const [runtime, setRuntime] = useState<ProtectionRuntimeSnapshot>(INITIAL_RUNTIME_SNAPSHOT);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voicePhrase, setVoicePhrase] = useState('help me');
  const [voiceState, setVoiceState] = useState<VoiceState>({
    listening: false,
    heardText: '',
    status: 'Voice trigger off',
    available: true,
  });

  const [immediateSosOnFailedAuth, setImmediateSosLocal] = useState(true);
  const [antiTheftFailedAttempts, setAntiTheftFailedAttempts] = useState(0);
  const [checkpointRadiusMeters, setCheckpointRadiusMeters] = useState(50);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [autoLaunchSosTick, setAutoLaunchSosTick] = useState(0);

  const profileRef = useRef<UserProfile | null>(null);
  const contactsRef = useRef<TrustedContact[]>([]);
  const agenciesRef = useRef<SecurityAgency[]>([]);
  const runtimeRef = useRef<ProtectionRuntimeSnapshot>(INITIAL_RUNTIME_SNAPSHOT);
  const voiceHydratedRef = useRef(false);
  const immediateSosRef = useRef(true);
  const failedAttemptsRef = useRef(0);
  const radiusRef = useRef(50);

  profileRef.current = profile;
  contactsRef.current = contacts;
  agenciesRef.current = agencies;
  runtimeRef.current = runtime;
  immediateSosRef.current = immediateSosOnFailedAuth;
  failedAttemptsRef.current = antiTheftFailedAttempts;
  radiusRef.current = checkpointRadiusMeters;

  const showMessage = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  const refreshEvidenceClips = useCallback(() => {
    setEvidenceClips(listClips());
  }, []);

  const currentSharedEmails = useCallback((): string[] => {
    const cEmails = contactsRef.current
      .filter((c) => c.liveLocationEnabled && c.email.trim())
      .map((c) => c.email.trim().toLowerCase());
    const aEmails = agenciesRef.current
      .filter((a) => a.alertEnabled && a.email.trim())
      .map((a) => a.email.trim().toLowerCase());
    return Array.from(new Set([...cEmails, ...aEmails])).slice(0, 20);
  }, []);

  const startProtection = useCallback(
    async (mode: SessionMode, recordAudio = false, triggerReason?: string) => {
      if (recordAudio) {
        voiceManagerRef.current?.stop();
      }
      const p = profileRef.current;
      const reason = triggerReason || `${SESSION_MODE_LABELS[mode]} triggered manually`;
      await protectionService.startSession({
        mode,
        ownerName: p?.displayName || 'Crime Watch User',
        recoveryEmail: p?.recoveryEmail || '',
        intervalSec: p?.trackingIntervalSec || 20,
        checkpointRadiusMeters: radiusRef.current,
        recordAudio,
        sharedEmails: currentSharedEmails(),
        triggerReason: reason,
      });
      if (mode === 'ANTI_THEFT') {
        setAntiTheftFailedAttempts(0);
      }
      void crimeWatchRepository.updateProtectionFlags({
        protectionActive: mode === 'PROTECTION' || mode === 'DISCREET_SOS',
        antiTheftArmed: mode === 'ANTI_THEFT',
      });
    },
    [currentSharedEmails]
  );

  const voiceManagerRef = useRef<VoiceTriggerManager | null>(null);
  if (!voiceManagerRef.current) {
    voiceManagerRef.current = new VoiceTriggerManager((matchedPhrase) => {
      showMessage(`Voice SOS triggered ("${matchedPhrase}")`);
      void startProtection('DISCREET_SOS', true, `Voice SOS phrase "${matchedPhrase}"`);
      setAutoLaunchSosTick((t) => t + 1);
    });
  }

  // Init services once
  useEffect(() => {
    refreshEvidenceClips();
    protectionService.setOnEvidenceSaved(refreshEvidenceClips);

    const unsubRuntime = protectionService.subscribe(setRuntime);
    const unsubVoice = voiceManagerRef.current!.subscribe(setVoiceState);
    const unsubSync = offlineSyncManager.subscribe((s) => {
      setIsOnline(s.isOnline);
      setPendingSyncCount(s.pendingCount);
      setIsSyncing(s.isSyncing);
    });

    offlineSyncManager.setOnSyncedListener((count) => {
      showMessage(`Synced ${count} offline event(s) to cloud`);
    });
    offlineSyncManager.setExecutor({
      executeEntry: async (entry, resolveId, recordIdMapping) => {
        if (entry.op === 'create') {
          const remoteId = await crimeWatchRepository.createSession({
            ownerName: entry.ownerName,
            mode: entry.mode,
            status: entry.status,
            lat: entry.lat,
            lng: entry.lng,
            accuracy: entry.accuracy,
            speed: entry.speed,
            batteryPercent: entry.batteryPercent,
            recordingActive: entry.recordingActive,
            audioRecordingActive: entry.audioRecordingActive,
            cameraFacing: entry.cameraFacing,
            sharedWithEmails: entry.sharedWithEmails,
            summaryNote: entry.summaryNote,
            recoveryEmail: entry.recoveryEmail,
          });
          if (remoteId) {
            recordIdMapping(entry.localId, remoteId);
            return true;
          }
          return false;
        }
        const targetId = resolveId(entry.sessionId);
        if (!targetId) return false;
        if (entry.op === 'event') {
          return crimeWatchRepository.logSessionEvent({
            sessionId: targetId,
            sharedWithEmails: entry.sharedWithEmails,
            eventType: entry.eventType,
            lat: entry.lat,
            lng: entry.lng,
            accuracy: entry.accuracy,
            batteryPercent: entry.batteryPercent,
            note: entry.note,
            mediaFileName: entry.mediaFileName,
            cameraFacing: entry.cameraFacing,
            durationSec: entry.durationSec,
          });
        }
        return crimeWatchRepository.updateSession(targetId, {
          status: entry.status,
          lat: entry.lat,
          lng: entry.lng,
          accuracy: entry.accuracy,
          speed: entry.speed,
          batteryPercent: entry.batteryPercent,
          checkpointCount: entry.checkpointCount,
          failedAuthAttempts: entry.failedAuthAttempts,
          recordingActive: entry.recordingActive,
          audioRecordingActive: entry.audioRecordingActive,
          cameraFacing: entry.cameraFacing,
          summaryNote: entry.summaryNote,
        });
      },
    });
    void offlineSyncManager.init();

    return () => {
      unsubRuntime();
      unsubVoice();
      unsubSync();
      protectionService.setOnEvidenceSaved(null);
      offlineSyncManager.setExecutor(null);
      offlineSyncManager.setOnSyncedListener(null);
      voiceManagerRef.current?.destroy();
    };
  }, [refreshEvidenceClips, showMessage]);

  // Auth listener (Firebase Auth + persistent local session fallback)
  useEffect(() => {
    let unsubFirebase: (() => void) | undefined;

    const bootstrap = async () => {
      if (isFirebaseConfigured) {
        const auth = getFirebaseAuth();
        if (auth) {
          unsubFirebase = onAuthStateChanged(auth, async (fbUser) => {
            if (fbUser) {
              const u: AuthUser = {
                uid: fbUser.uid,
                email: fbUser.email ?? '',
                displayName: fbUser.displayName ?? '',
                isLocalOnly: false,
              };
              crimeWatchRepository.setUser(u);
              setUser(u);
              setAuthReady(true);
              return;
            }
            const rawLocal = await AsyncStorage.getItem(LOCAL_AUTH_KEY).catch(() => null);
            if (rawLocal) {
              const localUser = JSON.parse(rawLocal) as AuthUser;
              crimeWatchRepository.setUser(localUser);
              setUser(localUser);
            } else {
              crimeWatchRepository.setUser(null);
              setUser(null);
            }
            setAuthReady(true);
          });
          return;
        }
      }

      const rawLocal = await AsyncStorage.getItem(LOCAL_AUTH_KEY).catch(() => null);
      if (rawLocal) {
        const localUser = JSON.parse(rawLocal) as AuthUser;
        crimeWatchRepository.setUser(localUser);
        setUser(localUser);
      } else {
        crimeWatchRepository.setUser(null);
        setUser(null);
      }
      setAuthReady(true);
    };

    void bootstrap();
    return () => {
      unsubFirebase?.();
    };
  }, []);

  // Data subscriptions bound to authenticated user
  useEffect(() => {
    voiceHydratedRef.current = false;
    if (!user) {
      setProfile(null);
      setProfileLoading(false);
      setContacts([]);
      setAgencies([]);
      setMySessions([]);
      setSharedSessions([]);
      setSelectedSession(null);
      setSelectedSessionEvents([]);
      return;
    }

    setProfileLoading(true);
    const unsubProfile = crimeWatchRepository.observeProfile((p) => {
      setProfile(p);
      setProfileLoading(false);
      if (p && !voiceHydratedRef.current) {
        voiceHydratedRef.current = true;
        setVoiceEnabled(p.voiceTriggerEnabled);
        setVoicePhrase(p.voiceTriggerPhrase || 'help me');
        setImmediateSosLocal(p.immediateSosOnFailedAuth);
        if (p.voiceTriggerEnabled && !runtimeRef.current.audioRecordingActive) {
          void voiceManagerRef.current?.start(p.voiceTriggerPhrase || 'help me');
        }
      }
    }, () => {
      setProfileLoading(false);
    });

    const unsubContacts = crimeWatchRepository.observeContacts(setContacts);
    const unsubAgencies = crimeWatchRepository.observeAgencies(setAgencies);
    const unsubMySessions = crimeWatchRepository.observeMySessions(setMySessions);
    const unsubShared = crimeWatchRepository.observeSharedSessions(setSharedSessions);

    return () => {
      unsubProfile();
      unsubContacts();
      unsubAgencies();
      unsubMySessions();
      unsubShared();
    };
  }, [user]);

  // Selected session timeline observer
  useEffect(() => {
    if (!selectedSession) {
      setSelectedSessionEvents([]);
      setSelectedEventsLoading(false);
      return;
    }
    setSelectedEventsLoading(true);
    return crimeWatchRepository.observeSessionEvents(
      selectedSession.id,
      selectedSession.isOwner,
      (events) => {
        setSelectedSessionEvents(events);
        setSelectedEventsLoading(false);
      },
      () => {
        setSelectedEventsLoading(false);
      }
    );
  }, [selectedSession]);

  // --- Auth actions ---
  const signInLocal = useCallback(async (name: string, email: string) => {
    const cleanEmail = email.trim().toLowerCase() || 'owner@crimewatch.local';
    const uid = `local_user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
    const u: AuthUser = {
      uid,
      email: cleanEmail,
      displayName: name.trim() || 'Crime Watch User',
      isLocalOnly: true,
    };
    await AsyncStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(u));
    crimeWatchRepository.setUser(u);
    setUser(u);
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, createAccount: boolean) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error('Cloud authentication is not configured. Use Local Mode below.');
      if (createAccount) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    },
    []
  );

  const signInWithGoogleIdToken = useCallback(async (idToken: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Cloud authentication is not configured.');
    const cred = GoogleAuthProvider.credential(idToken);
    await signInWithCredential(auth, cred);
  }, []);

  const signOut = useCallback(async () => {
    voiceManagerRef.current?.stop();
    if (runtimeRef.current.running) {
      await protectionService.stopSession();
    }
    await AsyncStorage.removeItem(LOCAL_AUTH_KEY).catch(() => {});
    const auth = getFirebaseAuth();
    if (auth && user && !user.isLocalOnly) {
      await firebaseSignOut(auth).catch(() => {});
    }
    crimeWatchRepository.setUser(null);
    setUser(null);
  }, [user]);

  // --- Profile / Circle / Guard / Evidence Actions ---

  const saveProfile = useCallback<CrimeWatchContextValue['saveProfile']>(
    async (params) => {
      const existing = profileRef.current;
      const isCreate = !existing;
      const pinHash = params.newPin ? await hashPin(params.newPin) : null;
      const pinEnabled = params.newPin ? true : existing?.pinEnabled ?? false;
      const vEnabled = params.voiceTriggerEnabled ?? voiceEnabled;
      const vPhrase = (params.voiceTriggerPhrase ?? voicePhrase).trim().toLowerCase() || 'help me';
      const immSos = params.immediateSosOnFailedAuth ?? immediateSosOnFailedAuth;

      setVoiceEnabled(vEnabled);
      setVoicePhrase(vPhrase);
      setImmediateSosLocal(immSos);

      await crimeWatchRepository.saveProfile({
        displayName: params.displayName,
        phone: params.phone,
        recoveryEmail: params.recoveryEmail,
        safetyNote: params.safetyNote,
        pinHash,
        pinEnabled,
        biometricEnabled: params.biometricEnabled,
        trackingIntervalSec: params.trackingIntervalSec,
        voiceTriggerEnabled: vEnabled,
        voiceTriggerPhrase: vPhrase,
        immediateSosOnFailedAuth: immSos,
        isCreate,
      });

      if (vEnabled && !runtimeRef.current.audioRecordingActive) {
        await voiceManagerRef.current?.start(vPhrase);
      } else if (!vEnabled) {
        voiceManagerRef.current?.stop();
      }
      showMessage(isCreate ? 'Safety profile ready' : 'Profile updated');
    },
    [immediateSosOnFailedAuth, showMessage, voiceEnabled, voicePhrase]
  );

  const saveContact = useCallback<CrimeWatchContextValue['saveContact']>(
    async (params) => {
      await crimeWatchRepository.saveContact(params);
      showMessage(params.contactId ? 'Contact updated' : 'Trusted contact added');
    },
    [showMessage]
  );

  const deleteContact = useCallback(
    async (id: string) => {
      await crimeWatchRepository.deleteContact(id);
      showMessage('Contact removed');
    },
    [showMessage]
  );

  const saveAgency = useCallback<CrimeWatchContextValue['saveAgency']>(
    async (params) => {
      await crimeWatchRepository.saveAgency(params);
      showMessage(params.agencyId ? 'Agency updated' : 'Security agency added');
    },
    [showMessage]
  );

  const deleteAgency = useCallback(
    async (id: string) => {
      await crimeWatchRepository.deleteAgency(id);
      showMessage('Agency removed');
    },
    [showMessage]
  );

  const stopActiveSession = useCallback(async () => {
    await protectionService.stopSession();
    setAntiTheftFailedAttempts(0);
    refreshEvidenceClips();
    if (voiceEnabled) {
      await voiceManagerRef.current?.start(voicePhrase);
    }
  }, [refreshEvidenceClips, voiceEnabled, voicePhrase]);

  const recordFailedOwnerVerification = useCallback(async () => {
    const next = failedAttemptsRef.current + 1;
    setAntiTheftFailedAttempts(next);
    const immediate = immediateSosRef.current;

    if (runtimeRef.current.running) {
      await protectionService.reportFailedAuth(next, immediate);
    }
    if (immediate || next >= 3) {
      const reason = immediate
        ? 'Failed biometric/PIN unlock attempt'
        : '3 consecutive failed unlock attempts';
      voiceManagerRef.current?.stop();
      if (!runtimeRef.current.running) {
        await startProtection('DISCREET_SOS', true, reason);
      } else {
        await protectionService.triggerTheftAlert(reason);
        await protectionService.startAudioCaptureIfPermitted();
      }
      showMessage('THEFT ALERT: Activating Discreet SOS & preparing dispatch!');
      setAutoLaunchSosTick((t) => t + 1);
    } else {
      showMessage(`Verification failed (${next}/3 attempts)`);
    }
  }, [showMessage, startProtection]);

  const verifyPinAndUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      const storedHash = profileRef.current?.pinHash ?? '';
      const valid = !storedHash ? true : await verifyPin(pin, storedHash);
      if (valid) {
        setAntiTheftFailedAttempts(0);
        return true;
      }
      await recordFailedOwnerVerification();
      return false;
    },
    [recordFailedOwnerVerification]
  );

  const triggerManualTheftAlert = useCallback(
    async (reason: string) => {
      if (runtimeRef.current.running) {
        await protectionService.triggerTheftAlert(reason);
      } else {
        await startProtection('DISCREET_SOS', true, reason);
        setAutoLaunchSosTick((t) => t + 1);
      }
    },
    [startProtection]
  );

  const setVoiceTriggerEnabled = useCallback(
    async (enabled: boolean, phrase?: string) => {
      const clean = (phrase ?? voicePhrase).trim().toLowerCase() || 'help me';
      setVoiceEnabled(enabled);
      setVoicePhrase(clean);
      if (enabled && !runtimeRef.current.audioRecordingActive) {
        await voiceManagerRef.current?.start(clean);
        showMessage(`Voice trigger armed: "${clean}" or "emergency"`);
      } else {
        voiceManagerRef.current?.stop();
      }
      await crimeWatchRepository.saveVoiceAndGuardPrefs({
        voiceTriggerEnabled: enabled,
        voiceTriggerPhrase: clean,
      });
    },
    [showMessage, voicePhrase]
  );

  const simulateVoiceTrigger = useCallback(() => {
    voiceManagerRef.current?.simulateTrigger();
  }, []);

  const setImmediateSosOnFailedAuth = useCallback(async (enabled: boolean) => {
    setImmediateSosLocal(enabled);
    await crimeWatchRepository.saveVoiceAndGuardPrefs({
      immediateSosOnFailedAuth: enabled,
    });
  }, []);

  const setCheckpointRadius = useCallback((meters: number) => {
    setCheckpointRadiusMeters(Math.min(250, Math.max(15, Math.round(meters))));
  }, []);

  const triggerManualSync = useCallback(() => {
    if (!offlineSyncManager.getIsOnline()) {
      showMessage('Offline — data stays safely queued on device until reconnected');
      return;
    }
    offlineSyncManager.triggerSync();
    showMessage('Syncing queued safety events...');
  }, [showMessage]);

  const selectSessionForTimeline = useCallback((sessionId: string | null, isOwner: boolean) => {
    setSelectedSession(sessionId ? { id: sessionId, isOwner } : null);
  }, []);

  const deleteSession = useCallback(
    async (sessionId: string) => {
      await crimeWatchRepository.deleteSession(sessionId);
      showMessage('Session record deleted');
    },
    [showMessage]
  );

  const deleteEvidenceClip = useCallback(
    (uri: string) => {
      if (deleteClip(uri)) {
        refreshEvidenceClips();
        showMessage('Evidence clip removed');
      }
    },
    [refreshEvidenceClips, showMessage]
  );

  const logMediaEvent = useCallback(
    async (
      eventType: 'VIDEO_CLIP' | 'PHOTO_CLIP',
      fileName: string,
      cameraFacing: CameraFacing,
      durationSec: number,
      note: string
    ) => {
      refreshEvidenceClips();
      const snap = runtimeRef.current;
      const sid = snap.sessionId;
      if (!sid) return;
      const emails = snap.sharedEmails.length > 0 ? snap.sharedEmails : currentSharedEmails();
      if (!sid.startsWith('local_') && offlineSyncManager.getIsOnline()) {
        const ok = await crimeWatchRepository.logSessionEvent({
          sessionId: sid,
          sharedWithEmails: emails,
          eventType,
          lat: snap.lat,
          lng: snap.lng,
          accuracy: snap.accuracyMeters,
          batteryPercent: snap.batteryPercent,
          note,
          mediaFileName: fileName,
          cameraFacing,
          durationSec,
        });
        if (ok) return;
      }
      await offlineSyncManager.enqueue({
        op: 'event',
        sessionId: sid,
        sharedWithEmails: emails,
        eventType,
        lat: snap.lat,
        lng: snap.lng,
        accuracy: snap.accuracyMeters,
        batteryPercent: snap.batteryPercent,
        note,
        mediaFileName: fileName,
        cameraFacing,
        durationSec,
      });
    },
    [currentSharedEmails, refreshEvidenceClips]
  );

  const logVideoClipEvent = useCallback(
    (fileName: string, facing: CameraFacing, durationSec: number) =>
      logMediaEvent('VIDEO_CLIP', fileName, facing, durationSec, `Video clip recorded (${facing}, ${durationSec}s)`),
    [logMediaEvent]
  );

  const logPhotoClipEvent = useCallback(
    (fileName: string, facing: CameraFacing) =>
      logMediaEvent('PHOTO_CLIP', fileName, facing, 0, `Photo snapshot captured (${facing})`),
    [logMediaEvent]
  );

  const updateCameraState = useCallback(async (facing: CameraFacing, recording: boolean) => {
    protectionService.update({ cameraFacing: facing, videoRecordingActive: recording });
    const sid = runtimeRef.current.sessionId;
    if (!sid || sid.startsWith('local_') || !offlineSyncManager.getIsOnline()) return;
    await crimeWatchRepository.updateSession(sid, {
      cameraFacing: facing,
      recordingActive: recording || runtimeRef.current.audioRecordingActive,
    });
  }, []);

  const value = useMemo<CrimeWatchContextValue>(
    () => ({
      authReady,
      user,
      profile,
      profileLoading,
      contacts,
      agencies,
      mySessions,
      sharedSessions,
      evidenceClips,
      selectedSessionEvents,
      selectedEventsLoading,
      runtime,
      isOnline,
      pendingSyncCount,
      isSyncing,
      voiceEnabled,
      voicePhrase,
      voiceState,
      immediateSosOnFailedAuth,
      antiTheftFailedAttempts,
      checkpointRadiusMeters,
      toastMessage,
      autoLaunchSosTick,
      isCloudConfigured: isFirebaseConfigured,
      dismissToast,
      showMessage,
      signInLocal,
      signInWithEmail,
      signInWithGoogleIdToken,
      signOut,
      saveProfile,
      saveContact,
      deleteContact,
      saveAgency,
      deleteAgency,
      startProtection,
      stopActiveSession,
      verifyPinAndUnlock,
      recordFailedOwnerVerification,
      triggerManualTheftAlert,
      setVoiceTriggerEnabled,
      simulateVoiceTrigger,
      setImmediateSosOnFailedAuth,
      setCheckpointRadius,
      triggerManualSync,
      selectSessionForTimeline,
      deleteSession,
      refreshEvidenceClips,
      deleteEvidenceClip,
      logVideoClipEvent,
      logPhotoClipEvent,
      updateCameraState,
    }),
    [
      authReady,
      user,
      profile,
      profileLoading,
      contacts,
      agencies,
      mySessions,
      sharedSessions,
      evidenceClips,
      selectedSessionEvents,
      selectedEventsLoading,
      runtime,
      isOnline,
      pendingSyncCount,
      isSyncing,
      voiceEnabled,
      voicePhrase,
      voiceState,
      immediateSosOnFailedAuth,
      antiTheftFailedAttempts,
      checkpointRadiusMeters,
      toastMessage,
      autoLaunchSosTick,
      dismissToast,
      showMessage,
      signInLocal,
      signInWithEmail,
      signInWithGoogleIdToken,
      signOut,
      saveProfile,
      saveContact,
      deleteContact,
      saveAgency,
      deleteAgency,
      startProtection,
      stopActiveSession,
      verifyPinAndUnlock,
      recordFailedOwnerVerification,
      triggerManualTheftAlert,
      setVoiceTriggerEnabled,
      simulateVoiceTrigger,
      setImmediateSosOnFailedAuth,
      setCheckpointRadius,
      triggerManualSync,
      selectSessionForTimeline,
      deleteSession,
      refreshEvidenceClips,
      deleteEvidenceClip,
      logVideoClipEvent,
      logPhotoClipEvent,
      updateCameraState,
    ]
  );

  return <CrimeWatchContext.Provider value={value}>{children}</CrimeWatchContext.Provider>;
}

export function useCrimeWatch(): CrimeWatchContextValue {
  const ctx = useContext(CrimeWatchContext);
  if (!ctx) throw new Error('useCrimeWatch must be used inside CrimeWatchProvider');
  return ctx;
}
