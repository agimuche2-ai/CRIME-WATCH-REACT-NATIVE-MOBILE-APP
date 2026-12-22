// Dual-mode Crime Watch Repository — ported from Android CrimeWatchRepository.kt
// Automatically uses Firebase Firestore when EXPO_PUBLIC_FIREBASE_* env vars are set;
// otherwise persists 100% locally in AsyncStorage so EVERY feature works out of the box
// on both Android and iOS with zero configuration required.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AgencyType,
  AuthUser,
  CameraFacing,
  EventType,
  SafetySession,
  SecurityAgency,
  SessionEvent,
  SessionMode,
  SessionStatus,
  TrustedContact,
  UserProfile,
} from '../types/models';
import { generateId } from '../util/format';
import { getFirebaseDb, isFirebaseConfigured } from './firebaseConfig';

const LOCAL_STORE_PREFIX = '@crime_watch/local_db_v1/';

interface LocalDatabase {
  profile: UserProfile | null;
  contacts: TrustedContact[];
  agencies: SecurityAgency[];
  sessions: SafetySession[];
  eventsBySession: Record<string, SessionEvent[]>;
}

const EMPTY_DB: LocalDatabase = {
  profile: null,
  contacts: [],
  agencies: [],
  sessions: [],
  eventsBySession: {},
};

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToProfile(id: string, data: Record<string, unknown>): UserProfile {
  return {
    id,
    userId: String(data.userId ?? id),
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    recoveryEmail: String(data.recoveryEmail ?? ''),
    safetyNote: String(data.safetyNote ?? ''),
    pinHash: String(data.pinHash ?? ''),
    pinEnabled: Boolean(data.pinEnabled),
    biometricEnabled: Boolean(data.biometricEnabled),
    trackingIntervalSec: Number(data.trackingIntervalSec ?? 20),
    protectionActive: Boolean(data.protectionActive),
    antiTheftArmed: Boolean(data.antiTheftArmed),
    voiceTriggerEnabled: Boolean(data.voiceTriggerEnabled),
    voiceTriggerPhrase: String(data.voiceTriggerPhrase ?? 'help me'),
    immediateSosOnFailedAuth: data.immediateSosOnFailedAuth !== false,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function docToContact(id: string, data: Record<string, unknown>): TrustedContact {
  return {
    id,
    userId: String(data.userId ?? ''),
    name: String(data.name ?? ''),
    relationship: String(data.relationship ?? ''),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    priority: Number(data.priority ?? 1),
    liveLocationEnabled: data.liveLocationEnabled !== false,
    mediaAlertsEnabled: data.mediaAlertsEnabled !== false,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function docToAgency(id: string, data: Record<string, unknown>): SecurityAgency {
  return {
    id,
    userId: String(data.userId ?? ''),
    name: String(data.name ?? ''),
    agencyType: (data.agencyType as AgencyType) ?? 'POLICE',
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    dispatchNote: String(data.dispatchNote ?? ''),
    alertEnabled: data.alertEnabled !== false,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function docToSession(id: string, data: Record<string, unknown>): SafetySession {
  return {
    id,
    userId: String(data.userId ?? ''),
    ownerName: String(data.ownerName ?? ''),
    ownerEmail: String(data.ownerEmail ?? ''),
    mode: (data.mode as SessionMode) ?? 'PROTECTION',
    status: (data.status as SessionStatus) ?? 'ACTIVE',
    latestLat: Number(data.latestLat ?? 0),
    latestLng: Number(data.latestLng ?? 0),
    latestAccuracy: Number(data.latestAccuracy ?? 0),
    latestSpeed: Number(data.latestSpeed ?? 0),
    batteryPercent: Number(data.batteryPercent ?? 100),
    checkpointCount: Number(data.checkpointCount ?? 0),
    failedAuthAttempts: Number(data.failedAuthAttempts ?? 0),
    recordingActive: Boolean(data.recordingActive),
    audioRecordingActive: Boolean(data.audioRecordingActive),
    cameraFacing: (data.cameraFacing as CameraFacing) ?? 'NONE',
    sharedWithEmails: Array.isArray(data.sharedWithEmails)
      ? (data.sharedWithEmails as string[])
      : [],
    summaryNote: String(data.summaryNote ?? ''),
    recoveryEmail: String(data.recoveryEmail ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function docToEvent(id: string, data: Record<string, unknown>): SessionEvent {
  return {
    id,
    userId: String(data.userId ?? ''),
    sharedWithEmails: Array.isArray(data.sharedWithEmails)
      ? (data.sharedWithEmails as string[])
      : [],
    eventType: (data.eventType as EventType) ?? 'LOCATION',
    lat: Number(data.lat ?? 0),
    lng: Number(data.lng ?? 0),
    accuracy: Number(data.accuracy ?? 0),
    batteryPercent: Number(data.batteryPercent ?? 100),
    note: String(data.note ?? ''),
    mediaFileName: String(data.mediaFileName ?? ''),
    cameraFacing: (data.cameraFacing as CameraFacing) ?? 'NONE',
    durationSec: Number(data.durationSec ?? 0),
    createdAtMs: tsToMs(data.createdAt),
  };
}

type LocalListener = () => void;

class CrimeWatchRepositoryImpl {
  private localCache = new Map<string, LocalDatabase>();
  private localListeners = new Set<LocalListener>();
  private currentUser: AuthUser | null = null;

  setUser(user: AuthUser | null): void {
    this.currentUser = user;
  }

  isCloudMode(): boolean {
    return isFirebaseConfigured && Boolean(this.currentUser && !this.currentUser.isLocalOnly);
  }

  private userId(): string {
    return this.currentUser?.uid ?? '';
  }

  private userEmailLower(): string {
    return (this.currentUser?.email ?? '').trim().toLowerCase();
  }

  private storageKey(uid: string): string {
    return `${LOCAL_STORE_PREFIX}${uid}`;
  }

  private async getLocalDb(uid: string): Promise<LocalDatabase> {
    const cached = this.localCache.get(uid);
    if (cached) return cached;
    try {
      const raw = await AsyncStorage.getItem(this.storageKey(uid));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
        const db: LocalDatabase = {
          profile: parsed.profile ?? null,
          contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
          agencies: Array.isArray(parsed.agencies) ? parsed.agencies : [],
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
          eventsBySession: parsed.eventsBySession ?? {},
        };
        this.localCache.set(uid, db);
        return db;
      }
    } catch {
      // Return empty DB if unreadable
    }
    const fresh: LocalDatabase = {
      profile: null,
      contacts: [],
      agencies: [],
      sessions: [],
      eventsBySession: {},
    };
    this.localCache.set(uid, fresh);
    return fresh;
  }

  private async persistLocalDb(uid: string, db: LocalDatabase): Promise<void> {
    this.localCache.set(uid, db);
    try {
      await AsyncStorage.setItem(this.storageKey(uid), JSON.stringify(db));
    } catch {
      // Ignore write failures in constrained envs
    }
    this.localListeners.forEach((l) => l());
  }

  private subscribeLocal(listener: LocalListener): () => void {
    this.localListeners.add(listener);
    return () => {
      this.localListeners.delete(listener);
    };
  }

  // --- Observers ---

  observeProfile(
    onData: (profile: UserProfile | null) => void,
    onError?: (err: string) => void
  ): () => void {
    const uid = this.userId();
    if (!uid) {
      onData(null);
      return () => {};
    }

    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        return onSnapshot(
          doc(db, 'users', uid),
          (snap) => {
            if (!snap.exists()) onData(null);
            else onData(docToProfile(snap.id, snap.data() as Record<string, unknown>));
          },
          (err) => onError?.(err.message)
        );
      }
    }

    const emit = () => {
      void this.getLocalDb(uid).then((local) => onData(local.profile));
    };
    emit();
    return this.subscribeLocal(emit);
  }

  observeContacts(onData: (contacts: TrustedContact[]) => void): () => void {
    const uid = this.userId();
    if (!uid) {
      onData([]);
      return () => {};
    }
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        return onSnapshot(
          collection(db, 'users', uid, 'contacts'),
          (snap) => {
            const list = snap.docs
              .map((d) => docToContact(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => a.priority - b.priority);
            onData(list);
          },
          () => onData([])
        );
      }
    }
    const emit = () => {
      void this.getLocalDb(uid).then((local) =>
        onData([...local.contacts].sort((a, b) => a.priority - b.priority))
      );
    };
    emit();
    return this.subscribeLocal(emit);
  }

  observeAgencies(onData: (agencies: SecurityAgency[]) => void): () => void {
    const uid = this.userId();
    if (!uid) {
      onData([]);
      return () => {};
    }
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        return onSnapshot(
          collection(db, 'users', uid, 'agencies'),
          (snap) => {
            onData(snap.docs.map((d) => docToAgency(d.id, d.data() as Record<string, unknown>)));
          },
          () => onData([])
        );
      }
    }
    const emit = () => {
      void this.getLocalDb(uid).then((local) => onData([...local.agencies]));
    };
    emit();
    return this.subscribeLocal(emit);
  }

  observeMySessions(onData: (sessions: SafetySession[]) => void): () => void {
    const uid = this.userId();
    if (!uid) {
      onData([]);
      return () => {};
    }
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const q = query(collection(db, 'sessions'), where('userId', '==', uid));
        return onSnapshot(
          q,
          (snap) => {
            const list = snap.docs
              .map((d) => docToSession(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
            onData(list);
          },
          () => onData([])
        );
      }
    }
    const emit = () => {
      void this.getLocalDb(uid).then((local) =>
        onData([...local.sessions].sort((a, b) => b.updatedAtMs - a.updatedAtMs))
      );
    };
    emit();
    return this.subscribeLocal(emit);
  }

  observeSharedSessions(onData: (sessions: SafetySession[]) => void): () => void {
    const uid = this.userId();
    const email = this.userEmailLower();
    if (!uid || !email || !this.isCloudMode()) {
      onData([]);
      return () => {};
    }
    const db = getFirebaseDb();
    if (!db) {
      onData([]);
      return () => {};
    }
    const q = query(
      collection(db, 'sessions'),
      where('sharedWithEmails', 'array-contains', email)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => docToSession(d.id, d.data() as Record<string, unknown>))
          .filter((s) => s.userId !== uid)
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        onData(list);
      },
      () => onData([])
    );
  }

  observeSessionEvents(
    sessionId: string,
    isOwner: boolean,
    onData: (events: SessionEvent[]) => void,
    onError?: (msg: string) => void
  ): () => void {
    const uid = this.userId();
    const email = this.userEmailLower();
    if (!uid || !sessionId) {
      onData([]);
      return () => {};
    }
    if (this.isCloudMode() && !sessionId.startsWith('local_')) {
      const db = getFirebaseDb();
      if (db) {
        const q = isOwner
          ? query(collection(db, 'sessions', sessionId, 'events'), where('userId', '==', uid))
          : query(
              collection(db, 'sessions', sessionId, 'events'),
              where('sharedWithEmails', 'array-contains', email)
            );
        return onSnapshot(
          q,
          (snap) => {
            const list = snap.docs
              .map((d) => docToEvent(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => b.createdAtMs - a.createdAtMs);
            onData(list);
          },
          (err) => onError?.(err.message)
        );
      }
    }
    const emit = () => {
      void this.getLocalDb(uid).then((local) => {
        const list = local.eventsBySession[sessionId] ?? [];
        onData([...list].sort((a, b) => b.createdAtMs - a.createdAtMs));
      });
    };
    emit();
    return this.subscribeLocal(emit);
  }

  // --- Mutations ---

  async saveProfile(params: {
    displayName: string;
    phone: string;
    recoveryEmail: string;
    safetyNote: string;
    pinHash?: string | null;
    pinEnabled: boolean;
    biometricEnabled: boolean;
    trackingIntervalSec: number;
    protectionActive?: boolean;
    antiTheftArmed?: boolean;
    voiceTriggerEnabled: boolean;
    voiceTriggerPhrase: string;
    immediateSosOnFailedAuth: boolean;
    isCreate: boolean;
  }): Promise<void> {
    const uid = this.userId();
    if (!uid) throw new Error('Not signed in');
    const now = Date.now();
    const cleanName = params.displayName.trim().slice(0, 80) || 'Crime Watch User';
    const cleanEmail = this.userEmailLower().slice(0, 120);
    const safeInterval = Math.min(300, Math.max(10, Math.round(params.trackingIntervalSec)));
    const cleanPhrase = params.voiceTriggerPhrase.trim().toLowerCase().slice(0, 60) || 'help me';

    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const ref = doc(db, 'users', uid);
        const payload: Record<string, unknown> = {
          displayName: cleanName,
          email: cleanEmail,
          phone: params.phone.trim().slice(0, 40),
          recoveryEmail: params.recoveryEmail.trim().toLowerCase().slice(0, 120),
          safetyNote: params.safetyNote.trim().slice(0, 500),
          pinEnabled: params.pinEnabled,
          biometricEnabled: params.biometricEnabled,
          trackingIntervalSec: safeInterval,
          voiceTriggerEnabled: params.voiceTriggerEnabled,
          voiceTriggerPhrase: cleanPhrase,
          immediateSosOnFailedAuth: params.immediateSosOnFailedAuth,
          updatedAt: serverTimestamp(),
        };
        if (params.pinHash) payload.pinHash = params.pinHash.slice(0, 200);
        if (params.isCreate) {
          payload.userId = uid;
          payload.protectionActive = params.protectionActive ?? false;
          payload.antiTheftArmed = params.antiTheftArmed ?? false;
          payload.createdAt = serverTimestamp();
          await setDoc(ref, payload);
        } else {
          await updateDoc(ref, payload);
        }
        return;
      }
    }

    const local = await this.getLocalDb(uid);
    const prev = local.profile;
    local.profile = {
      id: uid,
      userId: uid,
      displayName: cleanName,
      email: cleanEmail,
      phone: params.phone.trim().slice(0, 40),
      recoveryEmail: params.recoveryEmail.trim().toLowerCase().slice(0, 120),
      safetyNote: params.safetyNote.trim().slice(0, 500),
      pinHash: params.pinHash || prev?.pinHash || '',
      pinEnabled: params.pinEnabled,
      biometricEnabled: params.biometricEnabled,
      trackingIntervalSec: safeInterval,
      protectionActive: params.protectionActive ?? prev?.protectionActive ?? false,
      antiTheftArmed: params.antiTheftArmed ?? prev?.antiTheftArmed ?? false,
      voiceTriggerEnabled: params.voiceTriggerEnabled,
      voiceTriggerPhrase: cleanPhrase,
      immediateSosOnFailedAuth: params.immediateSosOnFailedAuth,
      createdAtMs: prev?.createdAtMs ?? now,
      updatedAtMs: now,
    };
    await this.persistLocalDb(uid, local);
  }

  async saveVoiceAndGuardPrefs(updates: {
    voiceTriggerEnabled?: boolean;
    voiceTriggerPhrase?: string;
    immediateSosOnFailedAuth?: boolean;
  }): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.voiceTriggerEnabled !== undefined) {
          payload.voiceTriggerEnabled = updates.voiceTriggerEnabled;
        }
        if (updates.voiceTriggerPhrase !== undefined) {
          payload.voiceTriggerPhrase =
            updates.voiceTriggerPhrase.trim().toLowerCase().slice(0, 60) || 'help me';
        }
        if (updates.immediateSosOnFailedAuth !== undefined) {
          payload.immediateSosOnFailedAuth = updates.immediateSosOnFailedAuth;
        }
        await updateDoc(doc(db, 'users', uid), payload);
        return;
      }
    }

    const local = await this.getLocalDb(uid);
    if (!local.profile) return;
    local.profile = {
      ...local.profile,
      ...(updates.voiceTriggerEnabled !== undefined
        ? { voiceTriggerEnabled: updates.voiceTriggerEnabled }
        : {}),
      ...(updates.voiceTriggerPhrase !== undefined
        ? {
            voiceTriggerPhrase:
              updates.voiceTriggerPhrase.trim().toLowerCase().slice(0, 60) || 'help me',
          }
        : {}),
      ...(updates.immediateSosOnFailedAuth !== undefined
        ? { immediateSosOnFailedAuth: updates.immediateSosOnFailedAuth }
        : {}),
      updatedAtMs: Date.now(),
    };
    await this.persistLocalDb(uid, local);
  }

  async updateProtectionFlags(flags: {
    protectionActive?: boolean;
    antiTheftArmed?: boolean;
  }): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (flags.protectionActive !== undefined) payload.protectionActive = flags.protectionActive;
        if (flags.antiTheftArmed !== undefined) payload.antiTheftArmed = flags.antiTheftArmed;
        await updateDoc(doc(db, 'users', uid), payload).catch(() => {});
        return;
      }
    }
    const local = await this.getLocalDb(uid);
    if (!local.profile) return;
    local.profile = {
      ...local.profile,
      ...(flags.protectionActive !== undefined ? { protectionActive: flags.protectionActive } : {}),
      ...(flags.antiTheftArmed !== undefined ? { antiTheftArmed: flags.antiTheftArmed } : {}),
      updatedAtMs: Date.now(),
    };
    await this.persistLocalDb(uid, local);
  }

  async saveContact(params: {
    contactId?: string | null;
    name: string;
    relationship: string;
    phone: string;
    email: string;
    priority: number;
    liveLocationEnabled: boolean;
    mediaAlertsEnabled: boolean;
  }): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    const cleanName = params.name.trim().slice(0, 80);
    if (!cleanName) throw new Error('Contact name is required.');
    const priority = Math.min(5, Math.max(1, Math.round(params.priority)));
    const now = Date.now();

    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const id = params.contactId || generateId('ct');
        const ref = doc(db, 'users', uid, 'contacts', id);
        if (!params.contactId) {
          await setDoc(ref, {
            userId: uid,
            name: cleanName,
            relationship: params.relationship.trim().slice(0, 60),
            phone: params.phone.trim().slice(0, 40),
            email: params.email.trim().toLowerCase().slice(0, 120),
            priority,
            liveLocationEnabled: params.liveLocationEnabled,
            mediaAlertsEnabled: params.mediaAlertsEnabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            name: cleanName,
            relationship: params.relationship.trim().slice(0, 60),
            phone: params.phone.trim().slice(0, 40),
            email: params.email.trim().toLowerCase().slice(0, 120),
            priority,
            liveLocationEnabled: params.liveLocationEnabled,
            mediaAlertsEnabled: params.mediaAlertsEnabled,
            updatedAt: serverTimestamp(),
          });
        }
        return;
      }
    }

    const local = await this.getLocalDb(uid);
    if (params.contactId) {
      local.contacts = local.contacts.map((c) =>
        c.id === params.contactId
          ? {
              ...c,
              name: cleanName,
              relationship: params.relationship.trim().slice(0, 60),
              phone: params.phone.trim().slice(0, 40),
              email: params.email.trim().toLowerCase().slice(0, 120),
              priority,
              liveLocationEnabled: params.liveLocationEnabled,
              mediaAlertsEnabled: params.mediaAlertsEnabled,
              updatedAtMs: now,
            }
          : c
      );
    } else {
      local.contacts.push({
        id: generateId('ct'),
        userId: uid,
        name: cleanName,
        relationship: params.relationship.trim().slice(0, 60),
        phone: params.phone.trim().slice(0, 40),
        email: params.email.trim().toLowerCase().slice(0, 120),
        priority,
        liveLocationEnabled: params.liveLocationEnabled,
        mediaAlertsEnabled: params.mediaAlertsEnabled,
        createdAtMs: now,
        updatedAtMs: now,
      });
    }
    await this.persistLocalDb(uid, local);
  }

  async deleteContact(contactId: string): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
        return;
      }
    }
    const local = await this.getLocalDb(uid);
    local.contacts = local.contacts.filter((c) => c.id !== contactId);
    await this.persistLocalDb(uid, local);
  }

  async saveAgency(params: {
    agencyId?: string | null;
    name: string;
    agencyType: AgencyType;
    phone: string;
    email: string;
    dispatchNote: string;
    alertEnabled: boolean;
  }): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    const cleanName = params.name.trim().slice(0, 100);
    const cleanPhone = params.phone.trim().slice(0, 40);
    if (!cleanName || !cleanPhone) throw new Error('Agency name and phone are required.');
    const now = Date.now();

    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        const id = params.agencyId || generateId('ag');
        const ref = doc(db, 'users', uid, 'agencies', id);
        if (!params.agencyId) {
          await setDoc(ref, {
            userId: uid,
            name: cleanName,
            agencyType: params.agencyType,
            phone: cleanPhone,
            email: params.email.trim().toLowerCase().slice(0, 120),
            dispatchNote: params.dispatchNote.trim().slice(0, 250),
            alertEnabled: params.alertEnabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            name: cleanName,
            agencyType: params.agencyType,
            phone: cleanPhone,
            email: params.email.trim().toLowerCase().slice(0, 120),
            dispatchNote: params.dispatchNote.trim().slice(0, 250),
            alertEnabled: params.alertEnabled,
            updatedAt: serverTimestamp(),
          });
        }
        return;
      }
    }

    const local = await this.getLocalDb(uid);
    if (params.agencyId) {
      local.agencies = local.agencies.map((a) =>
        a.id === params.agencyId
          ? {
              ...a,
              name: cleanName,
              agencyType: params.agencyType,
              phone: cleanPhone,
              email: params.email.trim().toLowerCase().slice(0, 120),
              dispatchNote: params.dispatchNote.trim().slice(0, 250),
              alertEnabled: params.alertEnabled,
              updatedAtMs: now,
            }
          : a
      );
    } else {
      local.agencies.push({
        id: generateId('ag'),
        userId: uid,
        name: cleanName,
        agencyType: params.agencyType,
        phone: cleanPhone,
        email: params.email.trim().toLowerCase().slice(0, 120),
        dispatchNote: params.dispatchNote.trim().slice(0, 250),
        alertEnabled: params.alertEnabled,
        createdAtMs: now,
        updatedAtMs: now,
      });
    }
    await this.persistLocalDb(uid, local);
  }

  async deleteAgency(agencyId: string): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        await deleteDoc(doc(db, 'users', uid, 'agencies', agencyId));
        return;
      }
    }
    const local = await this.getLocalDb(uid);
    local.agencies = local.agencies.filter((a) => a.id !== agencyId);
    await this.persistLocalDb(uid, local);
  }

  async createSession(params: {
    ownerName: string;
    mode: SessionMode;
    status?: SessionStatus;
    lat?: number;
    lng?: number;
    accuracy?: number;
    speed?: number;
    batteryPercent?: number;
    recordingActive?: boolean;
    audioRecordingActive?: boolean;
    cameraFacing?: CameraFacing;
    sharedWithEmails: string[];
    summaryNote?: string;
    recoveryEmail?: string;
  }): Promise<string | null> {
    const uid = this.userId();
    if (!uid) return null;
    const now = Date.now();
    const safeEmails = Array.from(
      new Set(params.sharedWithEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    ).slice(0, 20);

    if (this.isCloudMode()) {
      const db = getFirebaseDb();
      if (db) {
        try {
          const id = generateId('sess');
          await setDoc(doc(db, 'sessions', id), {
            userId: uid,
            ownerName: params.ownerName.trim().slice(0, 80) || 'Crime Watch User',
            ownerEmail: this.userEmailLower().slice(0, 120),
            mode: params.mode,
            status: params.status ?? 'ACTIVE',
            latestLat: params.lat ?? 0,
            latestLng: params.lng ?? 0,
            latestAccuracy: params.accuracy ?? 0,
            latestSpeed: params.speed ?? 0,
            batteryPercent: Math.round(params.batteryPercent ?? 100),
            checkpointCount: 0,
            failedAuthAttempts: 0,
            recordingActive: Boolean(params.recordingActive),
            audioRecordingActive: Boolean(params.audioRecordingActive),
            cameraFacing: params.cameraFacing ?? 'NONE',
            sharedWithEmails: safeEmails,
            summaryNote: (params.summaryNote ?? '').trim().slice(0, 500),
            recoveryEmail: (params.recoveryEmail ?? '').trim().toLowerCase().slice(0, 120),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return id;
        } catch {
          return null;
        }
      }
    }

    const id = generateId('sess');
    const local = await this.getLocalDb(uid);
    local.sessions.unshift({
      id,
      userId: uid,
      ownerName: params.ownerName.trim().slice(0, 80) || 'Crime Watch User',
      ownerEmail: this.userEmailLower().slice(0, 120),
      mode: params.mode,
      status: params.status ?? 'ACTIVE',
      latestLat: params.lat ?? 0,
      latestLng: params.lng ?? 0,
      latestAccuracy: params.accuracy ?? 0,
      latestSpeed: params.speed ?? 0,
      batteryPercent: Math.round(params.batteryPercent ?? 100),
      checkpointCount: 0,
      failedAuthAttempts: 0,
      recordingActive: Boolean(params.recordingActive),
      audioRecordingActive: Boolean(params.audioRecordingActive),
      cameraFacing: params.cameraFacing ?? 'NONE',
      sharedWithEmails: safeEmails,
      summaryNote: (params.summaryNote ?? '').trim().slice(0, 500),
      recoveryEmail: (params.recoveryEmail ?? '').trim().toLowerCase().slice(0, 120),
      createdAtMs: now,
      updatedAtMs: now,
    });
    local.eventsBySession[id] = [];
    await this.persistLocalDb(uid, local);
    return id;
  }

  async updateSession(
    sessionId: string,
    updates: {
      mode?: SessionMode;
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
  ): Promise<boolean> {
    const uid = this.userId();
    if (!uid || !sessionId) return false;

    if (this.isCloudMode() && !sessionId.startsWith('local_')) {
      const db = getFirebaseDb();
      if (db) {
        try {
          const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (updates.mode !== undefined) payload.mode = updates.mode;
          if (updates.status !== undefined) payload.status = updates.status;
          if (updates.lat !== undefined) payload.latestLat = updates.lat;
          if (updates.lng !== undefined) payload.latestLng = updates.lng;
          if (updates.accuracy !== undefined) payload.latestAccuracy = updates.accuracy;
          if (updates.speed !== undefined) payload.latestSpeed = updates.speed;
          if (updates.batteryPercent !== undefined) payload.batteryPercent = Math.round(updates.batteryPercent);
          if (updates.checkpointCount !== undefined) payload.checkpointCount = Math.round(updates.checkpointCount);
          if (updates.failedAuthAttempts !== undefined) payload.failedAuthAttempts = Math.round(updates.failedAuthAttempts);
          if (updates.recordingActive !== undefined) payload.recordingActive = updates.recordingActive;
          if (updates.audioRecordingActive !== undefined) payload.audioRecordingActive = updates.audioRecordingActive;
          if (updates.cameraFacing !== undefined) payload.cameraFacing = updates.cameraFacing;
          if (updates.summaryNote !== undefined) payload.summaryNote = updates.summaryNote.slice(0, 500);
          await updateDoc(doc(db, 'sessions', sessionId), payload);
          return true;
        } catch {
          return false;
        }
      }
    }

    const local = await this.getLocalDb(uid);
    const now = Date.now();
    local.sessions = local.sessions.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            ...(updates.mode !== undefined ? { mode: updates.mode } : {}),
            ...(updates.status !== undefined ? { status: updates.status } : {}),
            ...(updates.lat !== undefined ? { latestLat: updates.lat } : {}),
            ...(updates.lng !== undefined ? { latestLng: updates.lng } : {}),
            ...(updates.accuracy !== undefined ? { latestAccuracy: updates.accuracy } : {}),
            ...(updates.speed !== undefined ? { latestSpeed: updates.speed } : {}),
            ...(updates.batteryPercent !== undefined ? { batteryPercent: Math.round(updates.batteryPercent) } : {}),
            ...(updates.checkpointCount !== undefined ? { checkpointCount: Math.round(updates.checkpointCount) } : {}),
            ...(updates.failedAuthAttempts !== undefined ? { failedAuthAttempts: Math.round(updates.failedAuthAttempts) } : {}),
            ...(updates.recordingActive !== undefined ? { recordingActive: updates.recordingActive } : {}),
            ...(updates.audioRecordingActive !== undefined ? { audioRecordingActive: updates.audioRecordingActive } : {}),
            ...(updates.cameraFacing !== undefined ? { cameraFacing: updates.cameraFacing } : {}),
            ...(updates.summaryNote !== undefined ? { summaryNote: updates.summaryNote.slice(0, 500) } : {}),
            updatedAtMs: now,
          }
        : s
    );
    await this.persistLocalDb(uid, local);
    return true;
  }

  async logSessionEvent(params: {
    sessionId: string;
    sharedWithEmails: string[];
    eventType: EventType;
    lat: number;
    lng: number;
    accuracy: number;
    batteryPercent: number;
    note?: string;
    mediaFileName?: string;
    cameraFacing?: CameraFacing;
    durationSec?: number;
  }): Promise<boolean> {
    const uid = this.userId();
    if (!uid || !params.sessionId) return false;
    const safeEmails = Array.from(
      new Set(params.sharedWithEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    ).slice(0, 20);
    const id = generateId('ev');

    if (this.isCloudMode() && !params.sessionId.startsWith('local_')) {
      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, 'sessions', params.sessionId, 'events', id), {
            userId: uid,
            sharedWithEmails: safeEmails,
            eventType: params.eventType,
            lat: params.lat,
            lng: params.lng,
            accuracy: params.accuracy,
            batteryPercent: Math.round(params.batteryPercent),
            note: (params.note ?? '').trim().slice(0, 500),
            mediaFileName: (params.mediaFileName ?? '').trim().slice(0, 200),
            cameraFacing: params.cameraFacing ?? 'NONE',
            durationSec: Math.round(params.durationSec ?? 0),
            createdAt: serverTimestamp(),
          });
          return true;
        } catch {
          return false;
        }
      }
    }

    const local = await this.getLocalDb(uid);
    const list = local.eventsBySession[params.sessionId] ?? [];
    list.unshift({
      id,
      userId: uid,
      sharedWithEmails: safeEmails,
      eventType: params.eventType,
      lat: params.lat,
      lng: params.lng,
      accuracy: params.accuracy,
      batteryPercent: Math.round(params.batteryPercent),
      note: (params.note ?? '').trim().slice(0, 500),
      mediaFileName: (params.mediaFileName ?? '').trim().slice(0, 200),
      cameraFacing: params.cameraFacing ?? 'NONE',
      durationSec: Math.round(params.durationSec ?? 0),
      createdAtMs: Date.now(),
    });
    local.eventsBySession[params.sessionId] = list.slice(0, 300);
    await this.persistLocalDb(uid, local);
    return true;
  }

  async deleteSession(sessionId: string): Promise<void> {
    const uid = this.userId();
    if (!uid) return;
    if (this.isCloudMode() && !sessionId.startsWith('local_')) {
      const db = getFirebaseDb();
      if (db) {
        await deleteDoc(doc(db, 'sessions', sessionId));
        return;
      }
    }
    const local = await this.getLocalDb(uid);
    local.sessions = local.sessions.filter((s) => s.id !== sessionId);
    delete local.eventsBySession[sessionId];
    await this.persistLocalDb(uid, local);
  }
}

export const crimeWatchRepository = new CrimeWatchRepositoryImpl();
