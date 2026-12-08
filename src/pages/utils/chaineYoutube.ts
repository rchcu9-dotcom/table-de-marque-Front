/**
 * Spec ux-etats-vides-et-microcopie, R4 (Arch D4) : lien vers la chaîne YouTube du tournoi,
 * lu depuis `channelUrl` de `/live/status` (configuration du back). `null` → bloc masqué.
 */
export type ChaineYoutube = { url: string; libelle: string };

export function chaineYoutube(channelUrl: string | null | undefined): ChaineYoutube | null {
  const url = channelUrl?.trim();
  if (!url) return null;
  let chemin: string;
  try {
    const parsed = new URL(url);
    if (!/(^|\.)youtube\.com$/.test(parsed.hostname)) return null;
    chemin = parsed.pathname;
  } catch {
    return null;
  }
  const handle = chemin.split("/").find((seg) => seg.startsWith("@"));
  return { url, libelle: handle ?? "Chaîne YouTube du tournoi" };
}
