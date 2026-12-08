import type { JourStructure, StructureTournoi } from "../api/tournoi";
import { jourDeDate, libelleJour } from "./structureTournoi";
import { formatTournamentDayKey, tournamentDateKey } from "./tournamentDate";

/**
 * Formateur partagé des dates et heures publiques (spec ux-dates-heures-multi-jours, Arch D1).
 * Fuseau Europe/Paris, jamais de secondes ; tout libellé de jour vient de `structure.jours`
 * (repli : jour de semaine Intl hors des jours du tournoi). Aucune date ni aucun jour en dur.
 */

export type ContexteCreneau =
  /** Liste mono-jour → « 09:00 ». */
  | "heure"
  /** Liste multi-jours → « Sam. 09:00 ». */
  | "multi-jours"
  /** En-tête de fiche match → « Samedi 29 mai · 09:00 ». */
  | "entete"
  /** Phrase (bandeau de l'accueil) → « samedi 09:00 ». */
  | "phrase";

const HEURE = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "Europe/Paris" });

function capitaliser(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** HH:mm à Paris. */
export function heureCreneau(iso: string): string {
  return HEURE.format(new Date(iso));
}

/** « Samedi » → « Sam. ». */
export function abregerJour(libelle: string): string {
  const l = libelle.trim();
  return l.length <= 3 ? l : `${l.slice(0, 3)}.`;
}

/** Libellé de jour d'un instant : `structure.jours`, sinon jour de semaine (Paris), capitalisé. */
export function libelleJourDe(s: StructureTournoi | null | undefined, iso: string): string {
  const code = jourDeDate(s, iso);
  if (code) return libelleJour(s, code);
  return capitaliser(JOUR_SEMAINE.format(new Date(iso)));
}

function jourEtMois(iso: string): string {
  return formatTournamentDayKey(tournamentDateKey(iso), { day: "numeric", month: "long" });
}

export function formatCreneau(
  iso: string,
  s: StructureTournoi | null | undefined,
  contexte: ContexteCreneau,
): string {
  const heure = heureCreneau(iso);
  switch (contexte) {
    case "heure":
      return heure;
    case "multi-jours":
      return `${abregerJour(libelleJourDe(s, iso))} ${heure}`;
    case "entete":
      return `${libelleJourDe(s, iso)} ${jourEtMois(iso)} · ${heure}`;
    case "phrase":
      return `${libelleJourDe(s, iso).toLowerCase()} ${heure}`;
  }
}

/** « Samedi 29 mai » — intercalaires de jour (R3). */
export function libelleJourLong(s: StructureTournoi | null | undefined, iso: string): string {
  return `${libelleJourDe(s, iso)} ${jourEtMois(iso)}`;
}

/** « Sam. 29/05 » — onglets de jour (R1), depuis `jour.libelle` et `jour.date` (YYYY-MM-DD). */
export function libelleOngletJour(jour: JourStructure): string {
  const [, mois, jourDuMois] = jour.date.split("-");
  return `${abregerJour(jour.libelle)} ${jourDuMois}/${mois}`;
}

/** Nombre de dates (Paris) distinctes. */
export function nbJoursDistincts(isos: string[]): number {
  return new Set(isos.map((iso) => tournamentDateKey(iso))).size;
}

/** Contexte d'une liste : « multi-jours » dès 2 dates distinctes. */
export function contexteListe(isos: string[]): "heure" | "multi-jours" {
  return nbJoursDistincts(isos) > 1 ? "multi-jours" : "heure";
}

export type GroupeJour<T> = { cle: string; libelle: string; items: T[] };

/** R3 : un groupe par date (Paris), dans l'ordre de la liste (supposée triée). */
export function grouperParJour<T>(
  items: T[],
  dateDe: (t: T) => string,
  s: StructureTournoi | null | undefined,
): GroupeJour<T>[] {
  const groupes: GroupeJour<T>[] = [];
  for (const item of items) {
    const iso = dateDe(item);
    const cle = tournamentDateKey(iso);
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.cle === cle) dernier.items.push(item);
    else groupes.push({ cle, libelle: libelleJourLong(s, iso), items: [item] });
  }
  return groupes;
}

const MINUTE = 60_000;
const HEURE_MS = 60 * MINUTE;
const JOUR_MS = 24 * HEURE_MS;

function duree(diffMs: number): string {
  const minutes = Math.max(1, Math.floor(diffMs / MINUTE));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

/**
 * R6 : « Début du tournoi dans 173 jours » (≥ 48 h), « Début dans 10 h 12 » (< 48 h),
 * « Début dans 12 min » (< 1 h).
 */
export function compteARebours(cible: Date, maintenant: Date): string {
  const diff = cible.getTime() - maintenant.getTime();
  if (diff <= 0) return "Début imminent";
  if (diff >= 2 * JOUR_MS) return `Début du tournoi dans ${Math.floor(diff / JOUR_MS)} jours`;
  return `Début dans ${duree(diff)}`;
}

/** Tournoi commencé, aucun match en cours : « Prochain match dans 25 min ». */
export function prochainMatchDans(cible: Date, maintenant: Date): string {
  const diff = cible.getTime() - maintenant.getTime();
  if (diff <= 0) return "Prochain match imminent";
  return `Prochain match dans ${duree(diff)}`;
}
