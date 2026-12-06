import type { StructureTournoi, TypeCompetition } from "../api/tournoi";
import { tournamentDateKey } from "./tournamentDate";
import { normaliserRecherche } from "./recherche";

/**
 * Règles pures de lecture de la structure publique du tournoi
 * (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, Arch D10-D12).
 */

export type CleBadge = `match:${TypeCompetition}` | `activite:${number}`;

export type Badge = { cle: CleBadge; libelle: string; type: "match" | "activite" };

/** D11 : 5v5, puis 3v3 (si présents), puis une entrée par activité dans l'ordre d'id. */
export function badgesType(s: StructureTournoi): Badge[] {
  const out: Badge[] = [];
  for (const type of ["5v5", "3v3"] as const) {
    if (s.competitions.some((c) => c.type === type)) {
      out.push({ cle: `match:${type}`, libelle: type, type: "match" });
    }
  }
  for (const a of [...s.activites].sort((x, y) => x.id - y.id)) {
    out.push({ cle: `activite:${a.id}`, libelle: a.label, type: "activite" });
  }
  return out;
}

/** D11 : tout actif avec une équipe suivie, seulement les matchs sinon. */
export function badgesActifsParDefaut(s: StructureTournoi, equipeSuivie: boolean): Set<CleBadge> {
  return new Set(
    badgesType(s)
      .filter((b) => equipeSuivie || b.type === "match")
      .map((b) => b.cle),
  );
}

/** Code du jour (« J1 ») d'un instant ISO, d'après sa date à Paris ; null hors des jours. */
export function jourDeDate(s: StructureTournoi | null | undefined, iso: string): string | null {
  if (!s) return null;
  const date = tournamentDateKey(iso);
  return s.jours.find((j) => j.date === date)?.code ?? null;
}

/** Libellé d'un code jour (« Samedi »), le code lui-même s'il est inconnu. */
export function libelleJour(s: StructureTournoi | null | undefined, code: string): string {
  return s?.jours.find((j) => j.code === code)?.libelle ?? code;
}

export function aCompetition(s: StructureTournoi | null | undefined, type: TypeCompetition): boolean {
  return !!s?.competitions.some((c) => c.type === type);
}

export function joursCompetition(s: StructureTournoi | null | undefined, type: TypeCompetition): string[] {
  return s?.competitions.find((c) => c.type === type)?.jours ?? [];
}

export function dureeMatchMin(s: StructureTournoi | null | undefined, type: TypeCompetition): number {
  const c = s?.competitions.find((x) => x.type === type);
  if (c) return c.dureeMatchMin;
  return type === "3v3" ? 30 : 27;
}

/** D12 : palette fixe de 8 couleurs, attribuées par rang d'id parmi les activités. */
export const PALETTE_ACTIVITES = [
  "bg-amber-500",
  "bg-sky-500",
  "bg-fuchsia-500",
  "bg-lime-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-orange-500",
  "bg-violet-500",
] as const;

export const COULEUR_MATCH: Record<TypeCompetition, string> = {
  "5v5": "bg-emerald-600",
  "3v3": "bg-indigo-500",
};

/** Mêmes teintes en hexadécimal, pour le calendrier SVG. */
export const PALETTE_ACTIVITES_HEX = [
  "#f59e0b",
  "#0ea5e9",
  "#d946ef",
  "#84cc16",
  "#f43f5e",
  "#06b6d4",
  "#f97316",
  "#8b5cf6",
] as const;

export const COULEUR_MATCH_HEX: Record<TypeCompetition, string> = {
  "5v5": "#3b82f6",
  "3v3": "#a855f7",
};

function rangActivite(s: StructureTournoi | null | undefined, activiteId: number): number {
  const ids = [...(s?.activites ?? [])].map((a) => a.id).sort((a, b) => a - b);
  const rang = ids.indexOf(activiteId);
  return rang < 0 ? 0 : rang;
}

export function couleurActivite(s: StructureTournoi | null | undefined, activiteId: number): string {
  return PALETTE_ACTIVITES[rangActivite(s, activiteId) % PALETTE_ACTIVITES.length];
}

export function couleurActiviteHex(s: StructureTournoi | null | undefined, activiteId: number): string {
  return PALETTE_ACTIVITES_HEX[rangActivite(s, activiteId) % PALETTE_ACTIVITES_HEX.length];
}

/** Miroir du back : libellé contenant « challenge », sans casse ni accents. */
export function estActiviteChallenge(label: string | null | undefined): boolean {
  if (!label) return false;
  return normaliserRecherche(label).includes("challenge");
}
