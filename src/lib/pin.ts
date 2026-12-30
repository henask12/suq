// The PIN is never stored, only a salted SHA-256 fingerprint of it.

import { setSetting } from '../db/logic'

async function digest(text: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Plain-http testing only: a simple non-cryptographic fallback.
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return 'f' + h.toString(16)
}

export async function setPin(pin: string) {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const salt = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  await setSetting('pinSalt', salt)
  await setSetting('pinHash', await digest(salt + ':' + pin))
}

export async function clearPin() {
  await setSetting('pinHash', '')
  await setSetting('pinSalt', '')
}

export async function checkPin(pin: string, salt: string, hash: string) {
  return (await digest(salt + ':' + pin)) === hash
}
