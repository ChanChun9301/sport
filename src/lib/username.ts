export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(u: string): boolean {
  return /^[a-z0-9_.-]{3,32}$/.test(u);
}
