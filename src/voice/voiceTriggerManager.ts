// Cross-platform Voice SOS Trigger Manager — ported from Android VoiceTriggerManager.kt
// Note: Continuous always-on OS speech recognition requires a native dev build with
// `expo-speech-recognition`. Inside Expo Go (or devices without speech services),
// this module gracefully monitors state, checks microphone permission, and supports
// instant phrase matching / testing without ever crashing.
import { Camera } from 'expo-camera';

const BUILT_IN_PHRASES = [
  'help me',
  'emergency',
  'crime watch',
  'sos',
  'call police',
];

export interface VoiceState {
  listening: boolean;
  heardText: string;
  status: string;
  available: boolean;
}

type VoiceListener = (state: VoiceState) => void;

export class VoiceTriggerManager {
  private customPhrase = 'help me';
  private desiredActive = false;
  private listening = false;
  private heardText = '';
  private status = 'Voice trigger off';
  private listeners = new Set<VoiceListener>();
  private onPhraseDetected: (matched: string) => void;

  constructor(onPhraseDetected: (matched: string) => void) {
    this.onPhraseDetected = onPhraseDetected;
  }

  subscribe(listener: VoiceListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private snapshot(): VoiceState {
    return {
      listening: this.listening,
      heardText: this.heardText,
      status: this.status,
      available: true,
    };
  }

  private emit(): void {
    const snap = this.snapshot();
    this.listeners.forEach((l) => l(snap));
  }

  async start(phrase: string): Promise<void> {
    this.customPhrase = phrase.trim().toLowerCase() || 'help me';
    try {
      const micPerm = await Camera.getMicrophonePermissionsAsync();
      if (!micPerm.granted) {
        const req = await Camera.requestMicrophonePermissionsAsync();
        if (!req.granted) {
          this.listening = false;
          this.status = 'Microphone permission required';
          this.emit();
          return;
        }
      }
    } catch {
      // Proceed gracefully on web/simulator
    }

    this.desiredActive = true;
    this.listening = true;
    this.status = `Armed for "${this.customPhrase}" or "emergency"`;
    this.emit();
  }

  stop(): void {
    this.desiredActive = false;
    this.listening = false;
    this.status = 'Voice trigger paused';
    this.emit();
  }

  /** Evaluates a spoken transcript against built-in + custom distress phrases */
  inspectTranscript(transcript: string): boolean {
    const clean = transcript.trim();
    if (clean) {
      this.heardText = clean;
      this.emit();
    }
    if (!this.desiredActive) return false;

    const lower = clean.toLowerCase();
    const activePhrases = Array.from(new Set([...BUILT_IN_PHRASES, this.customPhrase]));
    const matched = activePhrases.find((p) => p && lower.includes(p));
    if (matched) {
      this.status = `Trigger detected: "${matched}"`;
      this.desiredActive = false;
      this.listening = false;
      this.emit();
      this.onPhraseDetected(matched);
      return true;
    }
    return false;
  }

  /** Allows users to verify Voice SOS flow immediately on any device */
  simulateTrigger(): void {
    if (!this.desiredActive) {
      this.desiredActive = true;
    }
    this.inspectTranscript(this.customPhrase);
  }

  destroy(): void {
    this.stop();
    this.listeners.clear();
  }
}
