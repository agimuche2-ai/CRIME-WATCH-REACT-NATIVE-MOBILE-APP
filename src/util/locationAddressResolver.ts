// Reverse geocoding helper with 25m caching — ported from Android LocationAddressResolver.kt
import * as Location from 'expo-location';
import { distanceMeters } from './format';

let lastLat = 0;
let lastLng = 0;
let lastAddress = '';

export function getCachedAddress(): string {
  return lastAddress;
}

export async function resolveAddress(lat: number, lng: number): Promise<string> {
  if (lat === 0 && lng === 0) return lastAddress;

  if (lastAddress && distanceMeters(lastLat, lastLng, lat, lng) < 25) {
    return lastAddress;
  }

  try {
    const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    const first = results[0];
    if (!first) return lastAddress;

    const parts = [
      first.name,
      first.streetNumber && first.street
        ? `${first.streetNumber} ${first.street}`
        : first.street,
      first.district,
      first.city ?? first.subregion,
      first.region,
      first.postalCode,
      first.country,
    ]
      .map((s) => s?.trim())
      .filter((s): s is string => Boolean(s));

    // Deduplicate consecutive / identical tokens
    const unique: string[] = [];
    for (const part of parts) {
      if (!unique.some((u) => u.toLowerCase() === part.toLowerCase())) {
        unique.push(part);
      }
    }

    const formatted = unique.join(', ');
    if (formatted) {
      lastLat = lat;
      lastLng = lng;
      lastAddress = formatted;
      return formatted;
    }
  } catch {
    // Keep cached address if geocoder fails offline
  }

  return lastAddress;
}
