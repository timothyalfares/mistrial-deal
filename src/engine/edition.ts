export type BuildEdition = 'demo' | 'full';

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    const raw = env?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function getBuildEdition(): BuildEdition {
  return readEnv('VITE_EDITION').toLowerCase() === 'demo' ? 'demo' : 'full';
}

export function getAct2AccessHash(): string {
  return readEnv('VITE_ACT2_ACCESS_HASH').toLowerCase();
}

export function hasAct2AccessCodeConfigured(): boolean {
  const hash = getAct2AccessHash();
  return /^[0-9a-f]{64}$/.test(hash);
}

export async function verifyAct2AccessCode(input: string): Promise<boolean> {
  const expected = getAct2AccessHash();
  if (!/^[0-9a-f]{64}$/.test(expected)) return false;
  const normalized = input.trim();
  if (!normalized) return false;
  if (typeof globalThis.crypto?.subtle?.digest !== 'function') return false;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const actual = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
