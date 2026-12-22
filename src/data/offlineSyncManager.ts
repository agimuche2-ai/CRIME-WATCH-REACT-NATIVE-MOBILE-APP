// Offline-first Sync Queue Manager — ported from Android OfflineSyncManager.kt
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import {
  CameraFacing,
  EventType,
  SessionMode,
  SessionStatus,
} from '../types/models';

const QUEUE_KEY = '@crime_watch/offline_queue_v1';
const MAX_QUEUE_SIZE = 400;

export type SyncQueueEntry =
  | {
      op: 'create';
      localId: string;
      ownerName: string;
      mode: SessionMode;
      status: SessionStatus;
      lat: number;
      lng: number;
      accuracy: number;
      speed: number;
      batteryPercent: number;
      recordingActive: boolean;
      audioRecordingActive: boolean;
      cameraFacing: CameraFacing;
      sharedWithEmails: string[];
      summaryNote: string;
      recoveryEmail: string;
    }
  | {
      op: 'event';
      sessionId: string;
      sharedWithEmails: string[];
      eventType: EventType;
      lat: number;
      lng: number;
      accuracy: number;
      batteryPercent: number;
      note: string;
      mediaFileName: string;
      cameraFacing: CameraFacing;
      durationSec: number;
    }
  | {
      op: 'update';
      sessionId: string;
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
    };

export interface SyncExecutor {
  executeEntry: (
    entry: SyncQueueEntry,
    resolveId: (raw: string) => string | null,
    recordIdMapping: (localId: string, remoteId: string) => void
  ) => Promise<boolean>;
}

type SyncStateListener = (state: { isOnline: boolean; pendingCount: number; isSyncing: boolean }) => void;

class OfflineSyncManagerImpl {
  private isOnline = true;
  private pendingCount = 0;
  private isSyncing = false;
  private idMap = new Map<string, string>();
  private stateListeners = new Set<SyncStateListener>();
  private onSyncedCallback: ((count: number) => void) | null = null;
  private executor: SyncExecutor | null = null;
  private unsubNetInfo: (() => void) | null = null;
  private initialized = false;
  private queueMutex: Promise<void> = Promise.resolve();

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    const queue = await this.loadQueue();
    this.pendingCount = queue.length;

    try {
      const initial = await NetInfo.fetch();
      this.isOnline = this.parseOnline(initial);
    } catch {
      this.isOnline = true;
    }
    this.emitState();

    this.unsubNetInfo = NetInfo.addEventListener((state) => {
      const online = this.parseOnline(state);
      const reconnected = online && !this.isOnline;
      this.isOnline = online;
      this.emitState();
      if (reconnected) {
        this.triggerSync();
      }
    });
  }

  destroy(): void {
    this.unsubNetInfo?.();
    this.unsubNetInfo = null;
    this.initialized = false;
  }

  setExecutor(executor: SyncExecutor | null): void {
    this.executor = executor;
  }

  setOnSyncedListener(listener: ((count: number) => void) | null): void {
    this.onSyncedCallback = listener;
  }

  subscribe(listener: SyncStateListener): () => void {
    this.stateListeners.add(listener);
    listener({
      isOnline: this.isOnline,
      pendingCount: this.pendingCount,
      isSyncing: this.isSyncing,
    });
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  getIsOnline(): boolean {
    return this.isOnline;
  }

  getPendingCount(): number {
    return this.pendingCount;
  }

  private parseOnline(state: NetInfoState): boolean {
    if (state.isConnected === false) return false;
    if (state.isInternetReachable === false) return false;
    return true;
  }

  private emitState(): void {
    const snap = {
      isOnline: this.isOnline,
      pendingCount: this.pendingCount,
      isSyncing: this.isSyncing,
    };
    this.stateListeners.forEach((l) => l(snap));
  }

  private withLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queueMutex.then(fn, fn);
    this.queueMutex = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async enqueue(entry: SyncQueueEntry): Promise<void> {
    await this.withLock(async () => {
      const existing = await this.loadQueue();
      const trimmed =
        existing.length >= MAX_QUEUE_SIZE
          ? existing.slice(existing.length - (MAX_QUEUE_SIZE - 1))
          : existing;
      trimmed.push(entry);
      await this.saveQueue(trimmed);
      this.pendingCount = trimmed.length;
      this.emitState();
    });
  }

  triggerSync(): void {
    if (this.isSyncing || !this.isOnline || !this.executor) return;
    void this.flush();
  }

  async flush(): Promise<number> {
    if (!this.isOnline || !this.executor || this.isSyncing) return 0;
    this.isSyncing = true;
    this.emitState();

    let synced = 0;
    try {
      await this.withLock(async () => {
        const queue = await this.loadQueue();
        if (queue.length === 0) {
          this.pendingCount = 0;
          return;
        }
        const leftover: SyncQueueEntry[] = [];
        for (const item of queue) {
          const ok = await this.executor!.executeEntry(
            item,
            (raw) => {
              const mapped = this.idMap.get(raw) ?? raw;
              return mapped.startsWith('local_') ? null : mapped;
            },
            (localId, remoteId) => {
              this.idMap.set(localId, remoteId);
            }
          );
          if (ok) synced += 1;
          else leftover.push(item);
        }
        await this.saveQueue(leftover);
        this.pendingCount = leftover.length;
      });
      if (synced > 0) {
        this.onSyncedCallback?.(synced);
      }
    } finally {
      this.isSyncing = false;
      this.emitState();
    }
    return synced;
  }

  private async loadQueue(): Promise<SyncQueueEntry[]> {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as SyncQueueEntry[]) : [];
    } catch {
      return [];
    }
  }

  private async saveQueue(entries: SyncQueueEntry[]): Promise<void> {
    try {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore transient storage errors
    }
  }
}

export const offlineSyncManager = new OfflineSyncManagerImpl();
