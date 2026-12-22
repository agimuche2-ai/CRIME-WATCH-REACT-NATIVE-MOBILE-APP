// Domain models — ported 1:1 from Android SafetyModels.kt

export type AgencyType =
  | 'POLICE'
  | 'PRIVATE_SECURITY'
  | 'AMBULANCE'
  | 'FIRE'
  | 'CAMPUS';

export const AGENCY_TYPE_LABELS: Record<AgencyType, string> = {
  POLICE: 'Police',
  PRIVATE_SECURITY: 'Private Security',
  AMBULANCE: 'Ambulance',
  FIRE: 'Fire Dept',
  CAMPUS: 'Campus Security',
};

export function agencyTypeLabel(raw?: string): string {
  if (!raw) return AGENCY_TYPE_LABELS.POLICE;
  return AGENCY_TYPE_LABELS[raw as AgencyType] ?? AGENCY_TYPE_LABELS.POLICE;
}

export type SessionMode = 'PROTECTION' | 'DISCREET_SOS' | 'ANTI_THEFT';

export const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  PROTECTION: 'Active Protection',
  DISCREET_SOS: 'Discreet SOS',
  ANTI_THEFT: 'Anti-Theft Guard',
};

export function sessionModeLabel(raw?: string): string {
  if (!raw) return SESSION_MODE_LABELS.PROTECTION;
  return SESSION_MODE_LABELS[raw as SessionMode] ?? SESSION_MODE_LABELS.PROTECTION;
}

export type SessionStatus = 'ACTIVE' | 'THEFT_SUSPECTED' | 'ENDED';

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  ACTIVE: 'Active',
  THEFT_SUSPECTED: 'Theft Suspected',
  ENDED: 'Ended',
};

export function sessionStatusLabel(raw?: string): string {
  if (!raw) return SESSION_STATUS_LABELS.ACTIVE;
  return SESSION_STATUS_LABELS[raw as SessionStatus] ?? SESSION_STATUS_LABELS.ACTIVE;
}

export type CameraFacing = 'NONE' | 'FRONT' | 'BACK' | 'DUAL';

export const CAMERA_FACING_LABELS: Record<CameraFacing, string> = {
  NONE: 'Off',
  FRONT: 'Front',
  BACK: 'Back',
  DUAL: 'Dual',
};

export function cameraFacingLabel(raw?: string): string {
  if (!raw) return CAMERA_FACING_LABELS.NONE;
  return CAMERA_FACING_LABELS[raw as CameraFacing] ?? CAMERA_FACING_LABELS.NONE;
}

export type EventType =
  | 'LOCATION'
  | 'CHECKPOINT'
  | 'AUTH_FAILURE'
  | 'SOS_START'
  | 'SOS_STOP'
  | 'AUDIO_CLIP'
  | 'VIDEO_CLIP'
  | 'PHOTO_CLIP'
  | 'THEFT_ALERT'
  | 'CAMERA_SWITCH';

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  LOCATION: 'Location Update',
  CHECKPOINT: 'Location Checkpoint',
  AUTH_FAILURE: 'Failed Verification',
  SOS_START: 'SOS Activated',
  SOS_STOP: 'SOS Ended',
  AUDIO_CLIP: 'Audio Clip Saved',
  VIDEO_CLIP: 'Video Clip Saved',
  PHOTO_CLIP: 'Photo Snapshot Saved',
  THEFT_ALERT: 'Theft Alert Triggered',
  CAMERA_SWITCH: 'Camera Switched',
};

export function eventTypeLabel(raw?: string): string {
  if (!raw) return EVENT_TYPE_LABELS.LOCATION;
  return EVENT_TYPE_LABELS[raw as EventType] ?? EVENT_TYPE_LABELS.LOCATION;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  isLocalOnly: boolean;
}

export interface UserProfile {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  phone: string;
  recoveryEmail: string;
  safetyNote: string;
  pinHash: string;
  pinEnabled: boolean;
  biometricEnabled: boolean;
  trackingIntervalSec: number;
  protectionActive: boolean;
  antiTheftArmed: boolean;
  voiceTriggerEnabled: boolean;
  voiceTriggerPhrase: string;
  immediateSosOnFailedAuth: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TrustedContact {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
  priority: number;
  liveLocationEnabled: boolean;
  mediaAlertsEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SecurityAgency {
  id: string;
  userId: string;
  name: string;
  agencyType: AgencyType;
  phone: string;
  email: string;
  dispatchNote: string;
  alertEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SafetySession {
  id: string;
  userId: string;
  ownerName: string;
  ownerEmail: string;
  mode: SessionMode;
  status: SessionStatus;
  latestLat: number;
  latestLng: number;
  latestAccuracy: number;
  latestSpeed: number;
  batteryPercent: number;
  checkpointCount: number;
  failedAuthAttempts: number;
  recordingActive: boolean;
  audioRecordingActive: boolean;
  cameraFacing: CameraFacing;
  sharedWithEmails: string[];
  summaryNote: string;
  recoveryEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SessionEvent {
  id: string;
  userId: string;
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
  createdAtMs: number;
}

export interface LocalEvidenceClip {
  fileName: string;
  uri: string;
  isVideo: boolean;
  isPhoto: boolean;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface ProtectionRuntimeSnapshot {
  running: boolean;
  sessionId: string | null;
  mode: SessionMode;
  status: SessionStatus;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedMps: number;
  batteryPercent: number;
  lastUploadMs: number;
  checkpointCount: number;
  checkpointRadiusMeters: number;
  failedAuthAttempts: number;
  audioRecordingActive: boolean;
  videoRecordingActive: boolean;
  cameraFacing: CameraFacing;
  sharedEmails: string[];
  statusMessage: string;
  lastAudioClipName: string | null;
  offlineQueued: boolean;
  locationAddress: string;
  triggerReason: string;
}

export const INITIAL_RUNTIME_SNAPSHOT: ProtectionRuntimeSnapshot = {
  running: false,
  sessionId: null,
  mode: 'PROTECTION',
  status: 'ACTIVE',
  lat: 0,
  lng: 0,
  accuracyMeters: 0,
  speedMps: 0,
  batteryPercent: 100,
  lastUploadMs: 0,
  checkpointCount: 0,
  checkpointRadiusMeters: 50,
  failedAuthAttempts: 0,
  audioRecordingActive: false,
  videoRecordingActive: false,
  cameraFacing: 'NONE',
  sharedEmails: [],
  statusMessage: 'Standby',
  lastAudioClipName: null,
  offlineQueued: false,
  locationAddress: '',
  triggerReason: '',
};
