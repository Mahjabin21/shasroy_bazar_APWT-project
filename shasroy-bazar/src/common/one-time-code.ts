import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

// One-time codes sent by email, used for the registration and for a forgotten PIN

export function newCode(length: number) {
  return randomInt(0, 10 ** length).toString().padStart(length, '0');
}

// A 6-digit code is easy to guess from a plain hash, so the hash also needs the server's secret
export function hashCode(secret: string, id: string, code: string) {
  return createHmac('sha256', secret).update(`${id}:${code}`).digest('hex');
}

export function isSameHash(saved: string, given: string) {
  const a = Buffer.from(saved, 'hex');
  const b = Buffer.from(given, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
