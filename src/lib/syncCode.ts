const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 10;

export function generateSyncCode(): string {
  let result = '';
  const random = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));

  for (let i = 0; i < CODE_LENGTH; i++) {
    result += ALPHABET[random[i] % ALPHABET.length];
  }

  return result;
}

export function normalizeSyncCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}
