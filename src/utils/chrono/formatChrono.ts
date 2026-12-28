/**
 * Format des temps saisis au challenge : secondes avec centièmes et virgule,
 * ex. 14660 ms → « 14,66 ». Au-delà d'une minute : « 1:02,50 ».
 */
export function formatSecondes(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return "";
  const centiemes = Math.floor(ms / 10);
  const minutes = Math.floor(centiemes / 6000);
  const secondes = Math.floor((centiemes % 6000) / 100);
  const cc = String(centiemes % 100).padStart(2, "0");
  if (minutes > 0) return `${minutes}:${String(secondes).padStart(2, "0")},${cc}`;
  return `${secondes},${cc}`;
}

/**
 * Lit un temps saisi à la main : « 14,66 », « 14.66 », « 14 », « 1:02,5 ».
 * Renvoie des ms entières, ou null si le format est invalide.
 */
export function parseSecondes(saisie: string): number | null {
  const s = saisie.trim().replace(",", ".");
  const m = /^(?:(\d{1,2}):)?(\d{1,3})(?:\.(\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const minutes = m[1] ? Number(m[1]) : 0;
  const secondes = Number(m[2]);
  if (m[1] && secondes >= 60) return null;
  const fraction = m[3] ? Number(m[3].padEnd(3, "0")) : 0;
  return minutes * 60_000 + secondes * 1_000 + fraction;
}
