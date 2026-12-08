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

/**
 * Jour affiché par défaut (R4, spec ux-dates-heures-multi-jours) : celui d'aujourd'hui
 * (Paris), sinon le dernier si le tournoi est passé, sinon le premier.
 */
export function jourParDefaut(s: StructureTournoi | null | undefined, maintenant: Date): string | null {
  const jours = s?.jours ?? [];
  if (jours.length === 0) return null;
  const aujourdhui = tournamentDateKey(maintenant);
  const duJour = jours.find((j) => j.date === aujourdhui);
  if (duJour) return duJour.code;
  const dernier = jours[jours.length - 1];
  return aujourdhui > dernier.date ? dernier.code : jours[0].code;
}

/** Libellé d'un code jour (« Samedi »), le code lui-même s'il est inconnu. */
export function libelleJour(s: StructureTournoi | null | undefined, code: string): string {
  return s?.jours.find((j) => j.code === code)?.libelle ?? code;
}

export function aCompetition(s: StructureTournoi | null | undefined, type: TypeCompetition): boolean {
  return !!s?.competitions.some((c) => c.type === type);
}

/** Contenu conditionné par la formule (spec ux-pages-et-liens-selon-formule, Arch A1). */
export type ContenuFormule = TypeCompetition | "challenge";

/**
 * Vrai si la formule contient ce contenu : compétition avec matchs, ou activité challenge
 * planifiée. Faux tant que la structure est absente. Source unique du menu et des gardes de page.
 */
export function aContenu(s: StructureTournoi | null | undefined, c: ContenuFormule): boolean {
  if (c === "challenge") return s?.challenge === true;
  return aCompetition(s, c);
}

/**
 * Édition sans graphe de phases (archive 2026) : seule à garder les chemins « J3 = carrés
 * finaux » (spec ux-pages-et-liens-selon-formule R6, Arch A6). Faux tant que la structure
 * n'est pas chargée.
 *
 * Le back (`phasesLegacy()`) expose l'archive 2026 avec des phases à ids négatifs, qui ne
 * sont pas des lignes du graphe ; `phases: []` signifie « ni graphe ni archive » (pas de
 * carrés 2026 à afficher). D'où : au moins une phase, et aucune issue du graphe (id > 0).
 */
export function estEditionLegacy(s: StructureTournoi | null | undefined): boolean {
  return !!s && s.phases.length > 0 && s.phases.every((p) => p.id < 0);
}

export function joursCompetition(s: StructureTournoi | null | undefined, type: TypeCompetition): string[] {
  return s?.competitions.find((c) => c.type === type)?.jours ?? [];
}

export function dureeMatchMin(s: StructureTournoi | null | undefined, type: TypeCompetition): number {
  const c = s?.competitions.find((x) => x.type === type);
  if (c) return c.dureeMatchMin;
  return type === "3v3" ? 30 : 27;
}

/**
 * Teinte = classe Tailwind littérale (repérée par le JIT) et son équivalent hexadécimal,
 * pour la liste (classes) et le calendrier SVG (hex). Source unique des couleurs du planning
 * (spec ux-planning-calendaire-et-timeline R2, Arch synthèse A1).
 */
export type Teinte = { classe: string; hex: string };

export const TEINTE_MATCH: Readonly<Record<TypeCompetition, Teinte>> = {
  "5v5": { classe: "bg-emerald-600", hex: "#059669" },
  "3v3": { classe: "bg-indigo-500", hex: "#6366f1" },
};

/**
 * D12 : palette des activités, attribuée par rang d'id. Exclut les verts et les
 * indigo/violets des matchs (R2) : lime et violet retirés.
 */
export const TEINTES_ACTIVITES: readonly Teinte[] = [
  { classe: "bg-amber-500", hex: "#f59e0b" },
  { classe: "bg-sky-500", hex: "#0ea5e9" },
  { classe: "bg-fuchsia-500", hex: "#d946ef" },
  { classe: "bg-rose-500", hex: "#f43f5e" },
  { classe: "bg-orange-500", hex: "#f97316" },
  { classe: "bg-stone-400", hex: "#a8a29e" },
];

export const COULEUR_MATCH: Readonly<Record<TypeCompetition, string>> = {
  "5v5": TEINTE_MATCH["5v5"].classe,
  "3v3": TEINTE_MATCH["3v3"].classe,
};

export const COULEUR_MATCH_HEX: Readonly<Record<TypeCompetition, string>> = {
  "5v5": TEINTE_MATCH["5v5"].hex,
  "3v3": TEINTE_MATCH["3v3"].hex,
};

export const PALETTE_ACTIVITES: readonly string[] = TEINTES_ACTIVITES.map((t) => t.classe);
export const PALETTE_ACTIVITES_HEX: readonly string[] = TEINTES_ACTIVITES.map((t) => t.hex);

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
