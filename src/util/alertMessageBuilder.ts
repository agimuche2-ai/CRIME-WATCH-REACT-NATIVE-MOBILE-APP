// Exact TypeScript port of Android AlertMessageBuilder.kt
import {
  LocalEvidenceClip,
  ProtectionRuntimeSnapshot,
  SESSION_MODE_LABELS,
  SessionMode,
  SessionStatus,
  UserProfile,
} from '../types/models';
import { mapsLink } from './format';

export function assumeSituation(
  mode: SessionMode,
  status: SessionStatus,
  triggerReason: string,
  failedAuthAttempts: number,
  checkpointCount: number
): string {
  const reason = triggerReason.toLowerCase();
  if (
    status === 'THEFT_SUSPECTED' ||
    reason.includes('thumbprint') ||
    reason.includes('failed') ||
    reason.includes('theft')
  ) {
    return (
      `ASSUMED SITUATION: Possible phone theft, snatching, or unauthorized access. ` +
      `Someone attempted to unlock the device unsuccessfully ` +
      `(failed attempts: ${failedAuthAttempts}, unverified movement checkpoints: ${checkpointCount}/3). ` +
      `Please contact the owner through another line and track the coordinates immediately.`
    );
  }
  if (reason.includes('voice')) {
    return (
      `ASSUMED SITUATION: User triggered emergency SOS using their voice distress phrase (${triggerReason}). ` +
      `The user may be in immediate personal danger, confrontation, or unable to safely handle their phone. ` +
      `Treat as urgent and attempt immediate welfare check or dispatch response.`
    );
  }
  if (mode === 'DISCREET_SOS') {
    return (
      `ASSUMED SITUATION: User activated Discreet Emergency SOS mode. ` +
      `The user may be facing an active threat, harassment, abduction risk, or unsafe situation ` +
      `and requires discreet, rapid assistance at the reported location.`
    );
  }
  if (mode === 'ANTI_THEFT') {
    return (
      `ASSUMED SITUATION: Anti-Theft Guard is armed and monitoring movement checkpoints (${checkpointCount}/3). ` +
      `If contact is lost or movement appears unexpected, treat as potential theft or loss.`
    );
  }
  return (
    `ASSUMED SITUATION: User activated Crime Watch live safety tracking for precautionary protection. ` +
    `Please monitor their live location until they confirm they have arrived safely.`
  );
}

export function buildAlertMessage(
  profile: UserProfile | null,
  runtime: ProtectionRuntimeSnapshot,
  clips: LocalEvidenceClip[] = [],
  extraPhotosCaptured = 0,
  overrideTriggerReason?: string
): string {
  const name = profile?.displayName?.trim() || 'Crime Watch User';
  const phone = profile?.phone?.trim() || 'Not set';
  const recoveryEmail = profile?.recoveryEmail?.trim() || 'Not set';
  const trigger =
    overrideTriggerReason?.trim() ||
    runtime.triggerReason?.trim() ||
    `${SESSION_MODE_LABELS[runtime.mode]} activated`;
  const situation = assumeSituation(
    runtime.mode,
    runtime.status,
    trigger,
    runtime.failedAuthAttempts,
    runtime.checkpointCount
  );

  const hasFix = runtime.lat !== 0 || runtime.lng !== 0;
  const coordsText = hasFix
    ? `${runtime.lat.toFixed(6)}, ${runtime.lng.toFixed(6)}`
    : 'Acquiring GPS fix...';
  const addressText =
    runtime.locationAddress?.trim() ||
    (hasFix
      ? 'Resolving street address (use GPS coordinates & map link)'
      : 'Location address pending GPS fix');
  const mapUrl = hasFix ? mapsLink(runtime.lat, runtime.lng) : 'Pending GPS fix';
  const timestamp = new Date().toLocaleString();

  const latestPhoto = clips.find((c) => c.isPhoto);
  const latestVideo = clips.find((c) => c.isVideo);
  const latestAudio = clips.find((c) => !c.isVideo && !c.isPhoto);

  const evidenceParts: string[] = [];
  if (latestPhoto) evidenceParts.push(`Photo: ${latestPhoto.fileName}`);
  else if (extraPhotosCaptured > 0) evidenceParts.push(`Photos captured: ${extraPhotosCaptured}`);
  if (latestVideo) evidenceParts.push(`Video: ${latestVideo.fileName}`);
  else if (runtime.videoRecordingActive) evidenceParts.push('Video: Recording in progress');
  if (latestAudio) evidenceParts.push(`Audio: ${latestAudio.fileName}`);
  else if (runtime.audioRecordingActive) evidenceParts.push('Audio: Recording in progress');
  const evidenceSummary =
    evidenceParts.length > 0
      ? evidenceParts.join(' | ')
      : 'None saved yet (monitoring active)';

  const syncStatus = runtime.offlineQueued
    ? 'Offline Mode — saved locally and queued for automatic cloud sync'
    : 'Live Cloud Sync active';

  const lines = [
    'CRIME WATCH EMERGENCY ALERT',
    `Alert Level: ${
      runtime.status === 'THEFT_SUSPECTED'
        ? 'THEFT ALERT'
        : SESSION_MODE_LABELS[runtime.mode].toUpperCase()
    }`,
    `Trigger: ${trigger}`,
    `Time: ${timestamp}`,
    '',
    situation,
    '',
    'PERSON / OWNER DETAILS',
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Recovery Email: ${recoveryEmail}`,
  ];

  if (profile?.safetyNote?.trim()) {
    lines.push(`Safety Note: ${profile.safetyNote.trim()}`);
  }

  lines.push('', 'CURRENT LOCATION', `Place / Address: ${addressText}`, `Coordinates: ${coordsText}`);
  if (hasFix) {
    lines.push(
      `GPS Accuracy: ±${Math.round(runtime.accuracyMeters)} m | Speed: ${runtime.speedMps.toFixed(1)} m/s`,
      `Map Link: ${mapUrl}`
    );
  }
  lines.push(
    `Battery: ${runtime.batteryPercent}%`,
    '',
    'EVIDENCE & RECORDINGS',
    evidenceSummary,
    `Status: ${syncStatus}`,
    'Note: Attach selected photo, video, and audio files before sending if using SMS/WhatsApp/Email.'
  );

  return lines.join('\n');
}

export function buildCompactSummary(
  mode: SessionMode,
  status: SessionStatus,
  triggerReason: string,
  address: string,
  lat: number,
  lng: number,
  failedAuthAttempts: number,
  checkpointCount: number
): string {
  const locLabel = address.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const prefix =
    status === 'THEFT_SUSPECTED'
      ? 'THEFT SUSPECTED'
      : mode === 'DISCREET_SOS'
      ? 'DISCREET SOS'
      : mode === 'ANTI_THEFT'
      ? 'ANTI-THEFT'
      : 'PROTECTION';
  const situation =
    status === 'THEFT_SUSPECTED'
      ? `Possible theft/unauthorized unlock (auth=${failedAuthAttempts}, pts=${checkpointCount}/3).`
      : triggerReason.toLowerCase().includes('voice')
      ? 'Voice distress trigger — user may be in immediate danger.'
      : mode === 'DISCREET_SOS'
      ? 'User activated emergency SOS — immediate welfare check advised.'
      : 'Live tracking active.';
  return `${prefix} | ${triggerReason} | ${situation} Loc: ${locLabel}`.slice(0, 490);
}

export function buildEmailSubject(
  profile: UserProfile | null,
  runtime: ProtectionRuntimeSnapshot
): string {
  const name = profile?.displayName?.trim() || 'Crime Watch User';
  const tag =
    runtime.status === 'THEFT_SUSPECTED'
      ? 'THEFT ALERT'
      : runtime.mode === 'DISCREET_SOS'
      ? 'EMERGENCY SOS'
      : runtime.mode === 'ANTI_THEFT'
      ? 'ANTI-THEFT GUARD'
      : 'SAFETY TRACKING';
  return `[${tag}] ${name} — Location & Evidence Alert`;
}

export function selectLatestEvidenceBundle(clips: LocalEvidenceClip[]): LocalEvidenceClip[] {
  const latestPhoto = clips.find((c) => c.isPhoto);
  const latestVideo = clips.find((c) => c.isVideo);
  const latestAudio = clips.find((c) => !c.isVideo && !c.isPhoto);
  return [latestPhoto, latestVideo, latestAudio].filter((x): x is LocalEvidenceClip => Boolean(x));
}
