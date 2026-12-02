import type {
  AgendaGlaceItem,
  AgendaMatch,
  AgendaSurfacage,
  Glace,
} from "../api/tableDeMarqueAgenda";
import { modeOperateur } from "./modeOperateur";

export type RoleCarte = "precedent" | "ancre" | "suivant";

export type FilCarte =
  | { kind: "match"; role: RoleCarte; match: AgendaMatch }
  | { kind: "surfacage"; debut: string; fin: string | null; numLigne: number };

const estMatch = (i: AgendaGlaceItem): i is AgendaMatch => i.type === "match";

const instant = (iso: string) => new Date(iso).getTime();

/** Ordre de passage : heure de début, puis numéro (stable). */
function trier(items: AgendaGlaceItem[]): AgendaGlaceItem[] {
  const num = (i: AgendaGlaceItem) => (i.type === "match" ? i.numMatch : i.numLigne);
  return [...items].sort((a, b) => instant(a.debut) - instant(b.debut) || num(a) - num(b));
}

/** Éléments de la même glace que le match (tous jours confondus), dans l'ordre de passage. */
function itemsDeLaGlace(agenda: AgendaGlaceItem[], glace: Glace): AgendaGlaceItem[] {
  return trier(agenda.filter((i) => i.surface === glace));
}

/** Même jour et même glace que l'ancre, dans l'ordre de passage. */
export function agendaDeLaGlace(agenda: AgendaGlaceItem[], ancre: AgendaMatch): AgendaGlaceItem[] {
  return itemsDeLaGlace(agenda, ancre.surface).filter((i) => i.jour === ancre.jour);
}

export function trouverMatch(
  agenda: AgendaGlaceItem[] | undefined,
  numMatch: number | null | undefined,
): AgendaMatch | null {
  if (!agenda || numMatch == null) return null;
  return agenda.find((i): i is AgendaMatch => estMatch(i) && i.numMatch === numMatch) ?? null;
}

function carteSurfacage(liste: AgendaGlaceItem[], index: number): FilCarte {
  const s = liste[index] as AgendaSurfacage;
  return {
    kind: "surfacage",
    debut: s.debut,
    fin: liste[index + 1]?.debut ?? null,
    numLigne: s.numLigne,
  };
}

/**
 * Fil « Sur la glace » : le match précédent, l'ancre, puis au plus `nbSuivants`
 * matchs, avec les surfaçages situés entre ces matchs intercalés. Aucun surfaçage
 * avant le précédent ni après le dernier suivant. Fin d'un surfaçage = début de
 * l'élément suivant de la même glace et du même jour (null s'il n'y en a pas).
 */
export function construireFilDeGlace(
  agenda: AgendaGlaceItem[],
  numMatchAncre: number,
  nbSuivants = 2,
): FilCarte[] {
  const ancre = trouverMatch(agenda, numMatchAncre);
  if (!ancre) return [];
  const liste = agendaDeLaGlace(agenda, ancre);
  const iAncre = liste.findIndex((i) => estMatch(i) && i.numMatch === numMatchAncre);

  // Début du fil : le dernier match avant l'ancre, sinon l'ancre elle-même.
  let debut = iAncre;
  for (let i = iAncre - 1; i >= 0; i--) {
    if (estMatch(liste[i])) {
      debut = i;
      break;
    }
  }

  // Fin du fil : le nbSuivants-ième match après l'ancre (ou le dernier disponible).
  let fin = iAncre;
  let vus = 0;
  for (let i = iAncre + 1; i < liste.length && vus < nbSuivants; i++) {
    if (estMatch(liste[i])) {
      fin = i;
      vus++;
    }
  }

  const fil: FilCarte[] = [];
  for (let i = debut; i <= fin; i++) {
    const item = liste[i];
    if (!estMatch(item)) {
      fil.push(carteSurfacage(liste, i));
      continue;
    }
    const role: RoleCarte = i < iAncre ? "precedent" : i === iAncre ? "ancre" : "suivant";
    fil.push({ kind: "match", role, match: item });
  }
  return fil;
}

/** Surfaçage immédiatement avant ce match (même glace, même jour), ou null. */
export function surfacagePrecedant(
  agenda: AgendaGlaceItem[],
  numMatch: number,
): { debut: string; fin: string } | null {
  const match = trouverMatch(agenda, numMatch);
  if (!match) return null;
  const liste = agendaDeLaGlace(agenda, match);
  const i = liste.findIndex((x) => estMatch(x) && x.numMatch === numMatch);
  const avant = liste[i - 1];
  if (!avant || avant.type !== "surfacage") return null;
  return { debut: avant.debut, fin: match.debut };
}

/**
 * Match à ouvrir sur une glace : le match en cours (mode « En direct »), sinon
 * le premier match dont le résultat n'est pas acquis, dans l'ordre de passage.
 */
export function choisirMatchOuvert(agenda: AgendaGlaceItem[], glace: Glace): AgendaMatch | null {
  const matchs = itemsDeLaGlace(agenda, glace).filter(estMatch);
  return (
    matchs.find((m) => modeOperateur(m.etat) === "en-direct" && !m.resultatAcquis) ??
    matchs.find((m) => !m.resultatAcquis) ??
    null
  );
}

/** Dernier match de la glace dans l'ordre de passage (fin de tournoi : tout est joué), ou null. */
export function dernierMatchDeLaGlace(agenda: AgendaGlaceItem[], glace: Glace): AgendaMatch | null {
  const matchs = itemsDeLaGlace(agenda, glace).filter(estMatch);
  return matchs[matchs.length - 1] ?? null;
}

/** Premier match non acquis après `numMatch`, sur la même glace (tous jours confondus). */
export function matchSuivantNonAcquis(
  agenda: AgendaGlaceItem[],
  numMatch: number,
): AgendaMatch | null {
  const courant = trouverMatch(agenda, numMatch);
  if (!courant) return null;
  const matchs = itemsDeLaGlace(agenda, courant.surface).filter(estMatch);
  const i = matchs.findIndex((m) => m.numMatch === numMatch);
  return matchs.slice(i + 1).find((m) => !m.resultatAcquis) ?? null;
}

/** Dernier match acquis avant `numMatch`, même glace et même jour (« Dernier résultat »). */
export function dernierResultat(agenda: AgendaGlaceItem[], numMatch: number): AgendaMatch | null {
  const courant = trouverMatch(agenda, numMatch);
  if (!courant) return null;
  const matchs = agendaDeLaGlace(agenda, courant).filter(estMatch);
  const i = matchs.findIndex((m) => m.numMatch === numMatch);
  return [...matchs.slice(0, i)].reverse().find((m) => m.resultatAcquis) ?? null;
}

const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** « 10:08 » (heure de Paris). */
export function heure(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : HEURE_PARIS.format(d);
}
