// Local evidence storage manager — ported from Android EvidenceStorage.kt
// Uses Expo SDK 58 modern `expo-file-system` (Paths, Directory, File) API.
import { Directory, File, Paths } from 'expo-file-system';
import { LocalEvidenceClip } from '../types/models';
import { stampFileName } from '../util/format';

const EVIDENCE_DIR_NAME = 'evidence';

function getEvidenceDirectory(): Directory {
  const dir = new Directory(Paths.document, EVIDENCE_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function saveCapturedPhoto(sourceUri: string, facingLabel: string): LocalEvidenceClip | null {
  try {
    const dir = getEvidenceDirectory();
    const tag = facingLabel.toUpperCase() || 'CAM';
    const fileName = `CW_PHOTO_${tag}_${stampFileName()}.jpg`;
    const src = new File(sourceUri);
    const dest = new File(dir, fileName);
    src.copySync(dest, { overwrite: true });
    return {
      fileName,
      uri: dest.uri,
      isVideo: false,
      isPhoto: true,
      sizeBytes: dest.size || 0,
      lastModifiedMs: dest.lastModified ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCapturedVideo(sourceUri: string, facingLabel: string): LocalEvidenceClip | null {
  try {
    const dir = getEvidenceDirectory();
    const tag = facingLabel.toUpperCase() || 'CAM';
    const ext = sourceUri.toLowerCase().endsWith('.mov') ? 'mov' : 'mp4';
    const fileName = `CW_VIDEO_${tag}_${stampFileName()}.${ext}`;
    const src = new File(sourceUri);
    const dest = new File(dir, fileName);
    src.copySync(dest, { overwrite: true });
    return {
      fileName,
      uri: dest.uri,
      isVideo: true,
      isPhoto: false,
      sizeBytes: dest.size || 0,
      lastModifiedMs: dest.lastModified ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCapturedAudio(sourceUri: string): LocalEvidenceClip | null {
  try {
    const dir = getEvidenceDirectory();
    const fileName = `CW_AUDIO_${stampFileName()}.m4a`;
    const src = new File(sourceUri);
    const dest = new File(dir, fileName);
    src.copySync(dest, { overwrite: true });
    return {
      fileName,
      uri: dest.uri,
      isVideo: false,
      isPhoto: false,
      sizeBytes: dest.size || 0,
      lastModifiedMs: dest.lastModified ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function listClips(): LocalEvidenceClip[] {
  try {
    const dir = getEvidenceDirectory();
    const entries = dir.list();
    const clips: LocalEvidenceClip[] = [];

    for (const entry of entries) {
      if (entry instanceof File) {
        const lower = entry.name.toLowerCase();
        const isVideo = lower.endsWith('.mp4') || lower.endsWith('.mov');
        const isPhoto = lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
        const isAudio = lower.endsWith('.m4a') || lower.endsWith('.aac') || lower.endsWith('.caf');
        if (!isVideo && !isPhoto && !isAudio) continue;
        if (entry.size <= 0) continue;

        clips.push({
          fileName: entry.name,
          uri: entry.uri,
          isVideo,
          isPhoto,
          sizeBytes: entry.size,
          lastModifiedMs: entry.lastModified ?? Date.now(),
        });
      }
    }

    return clips.sort((a, b) => b.lastModifiedMs - a.lastModifiedMs);
  } catch {
    return [];
  }
}

export function deleteClip(uri: string): boolean {
  try {
    const file = new File(uri);
    if (!file.exists) return false;
    file.delete();
    return true;
  } catch {
    return false;
  }
}

export async function previewClip(clip: LocalEvidenceClip): Promise<boolean> {
  try {
    const file = new File(clip.uri);
    if (!file.exists) return false;
    const mimeType = clip.isPhoto
      ? 'image/jpeg'
      : clip.isVideo
      ? 'video/mp4'
      : 'audio/mp4';
    const can = await file.canPreview({ mimeType });
    if (!can) return false;
    await file.preview({ title: clip.fileName, mimeType });
    return true;
  } catch {
    return false;
  }
}
