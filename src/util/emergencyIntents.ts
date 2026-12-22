// Cross-platform iOS & Android emergency dispatch actions
// Ported from Android EmergencyIntents.kt
import { Alert, Linking, Platform, Share } from 'react-native';
import * as Sharing from 'expo-sharing';
import * as MailComposer from 'expo-mail-composer';
import { mapsLink } from './format';

function notifyFallback(msg: string) {
  Alert.alert('Crime Watch', msg);
}

export async function dialPhone(phone: string): Promise<void> {
  const clean = phone.trim();
  if (!clean) {
    notifyFallback('No phone number configured.');
    return;
  }
  const url = Platform.OS === 'ios' ? `telprompt:${clean}` : `tel:${clean}`;
  try {
    const canOpen = await Linking.canOpenURL(url);
    if (canOpen) {
      await Linking.openURL(url);
      return;
    }
    await Linking.openURL(`tel:${clean}`);
  } catch {
    notifyFallback('No phone dialer app available on this device.');
  }
}

export async function sendLocationSms(phone: string, message: string): Promise<void> {
  const clean = phone.trim();
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const encoded = encodeURIComponent(message);
  const url = clean ? `sms:${clean}${separator}body=${encoded}` : `sms:${separator}body=${encoded}`;
  try {
    await Linking.openURL(url);
  } catch {
    notifyFallback('No messaging app available on this device.');
  }
}

export async function sendBroadcastSms(phones: string[], message: string): Promise<void> {
  const cleaned = Array.from(new Set(phones.map((p) => p.trim()).filter(Boolean)));
  if (cleaned.length === 0) {
    await shareText('Crime Watch Emergency Alert', message);
    return;
  }
  // iOS supports comma-separated recipients; Android uses semicolon
  const recipientStr = Platform.OS === 'ios' ? cleaned.join(',') : cleaned.join(';');
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${recipientStr}${separator}body=${encodeURIComponent(message)}`;
  try {
    await Linking.openURL(url);
  } catch {
    await shareText('Crime Watch Emergency Alert', message);
  }
}

export async function openInMaps(lat: number, lng: number, label = 'Crime Watch Location'): Promise<void> {
  if (lat === 0 && lng === 0) {
    notifyFallback('Waiting for a valid GPS fix before opening maps.');
    return;
  }
  const encodedLabel = encodeURIComponent(label);
  const nativeUrl =
    Platform.OS === 'ios'
      ? `maps:0,0?q=${encodedLabel}@${lat},${lng}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${encodedLabel})`;
  try {
    const canOpen = await Linking.canOpenURL(nativeUrl);
    if (canOpen) {
      await Linking.openURL(nativeUrl);
      return;
    }
    await Linking.openURL(mapsLink(lat, lng));
  } catch {
    await Linking.openURL(mapsLink(lat, lng)).catch(() =>
      notifyFallback('Unable to open maps link.')
    );
  }
}

export async function shareText(subject: string, body: string): Promise<void> {
  try {
    await Share.share({
      title: subject,
      message: body,
    });
  } catch {
    notifyFallback('Unable to share alert.');
  }
}

export async function sendWhatsApp(phone: string, message: string): Promise<void> {
  const digits = phone.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  const appUrl = digits
    ? `whatsapp://send?phone=${digits}&text=${encoded}`
    : `whatsapp://send?text=${encoded}`;
  const webUrl = digits
    ? `https://api.whatsapp.com/send?phone=${digits}&text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;

  try {
    const canOpenApp = await Linking.canOpenURL(appUrl);
    if (canOpenApp) {
      await Linking.openURL(appUrl);
      return;
    }
    await Linking.openURL(webUrl);
  } catch {
    await shareText('Crime Watch WhatsApp Alert', message);
  }
}

export async function sendWhatsAppWithMedia(
  phone: string | undefined,
  message: string,
  fileUris: string[]
): Promise<void> {
  if (fileUris.length === 0) {
    await sendWhatsApp(phone ?? '', message);
    return;
  }
  // On iOS & Android Expo apps, system share sheet attaches local media cleanly to WhatsApp
  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (canShare && fileUris.length === 1) {
    try {
      await Sharing.shareAsync(fileUris[0], {
        dialogTitle: 'Send Alert & Evidence via WhatsApp',
      });
      return;
    } catch {
      // Fallback to text WhatsApp
    }
  }
  await sendWhatsApp(phone ?? '', message);
}

export async function sendBroadcastEmailWithMedia(
  emails: string[],
  subject: string,
  body: string,
  fileUris: string[]
): Promise<void> {
  const cleaned = Array.from(new Set(emails.map((e) => e.trim()).filter(Boolean)));
  try {
    const available = await MailComposer.isAvailableAsync();
    if (available) {
      await MailComposer.composeAsync({
        recipients: cleaned,
        subject,
        body,
        attachments: fileUris,
      });
      return;
    }
  } catch {
    // Fall through to mailto URL
  }

  const mailtoUrl = `mailto:${cleaned.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(mailtoUrl);
  } catch {
    await shareText(subject, body);
  }
}

export async function shareAlertBundle(
  subject: string,
  body: string,
  fileUris: string[]
): Promise<void> {
  if (fileUris.length === 0) {
    await shareText(subject, body);
    return;
  }
  try {
    const available = await MailComposer.isAvailableAsync();
    if (available && fileUris.length > 1) {
      await MailComposer.composeAsync({
        subject,
        body,
        attachments: fileUris,
      });
      return;
    }
  } catch {
    // Fall back to Share/Sharing
  }

  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (canShare) {
    try {
      await Sharing.shareAsync(fileUris[0], {
        dialogTitle: 'Dispatch Alert & Recorded Media',
      });
      return;
    } catch {
      // Fall back to text share
    }
  }
  await shareText(subject, body);
}

export async function shareEvidenceFile(uri: string, mimeType?: string): Promise<void> {
  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (!canShare) {
    notifyFallback('Sharing is not available on this device.');
    return;
  }
  try {
    await Sharing.shareAsync(uri, {
      dialogTitle: 'Share Evidence Clip',
      mimeType,
    });
  } catch {
    notifyFallback('Unable to share evidence file.');
  }
}
