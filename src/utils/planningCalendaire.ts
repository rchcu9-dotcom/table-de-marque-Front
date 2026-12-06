import type { Match } from "../api/match";
import type { CreneauActivitePublic, StructureTournoi, TypeCompetition } from "../api/tournoi";
import {
  COULEUR_MATCH_HEX,
  couleurActiviteHex,
  dureeMatchMin,
  jourDeDate,
} from "./structureTournoi";
import { tournamentDateKey } from "./tournamentDate";

/**
 * Planning calendaire générique, piloté par la structure du tournoi
 * (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, §2.4).
 * Remplace `buildPlanningJ3Lines`, `J2_POOLS`, `J3_FINAL_SQUARES`, les durées
 * en dur et la plage fixe 8h-21h30 (gardée comme repli si le jour n'a pas d'heures).
 */

export type BarreCalendrier = {
  /** HH:mm (Paris) */
  debut: string;
  fin: string;
  type: "match" | "activite";
  couleur: string;
  libelle: string;
  infobulle: string;
};

export type LigneCalendrier = { cle: string; libelle: string; barres: BarreCalendrier[] };

export type LegendeCalendrier = { couleur: string; libelle: string };

export type Calendrier = {
  /** Bornes de l'axe en minutes depuis minuit, arrondies à l'heure. */
  axe: { debut: number; fin: number };
  lignes: LigneCalendrier[];
  legende: LegendeCalendrier[];
};

export const AXE_REPLI = { debut: 8 * 60, fin: 21 * 60 + 30 } as const;

const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Europe/Paris",
});

/** 'HH:mm' heure de Paris d'un instant ISO, null si invalide. */
export function heureParis(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return HEURE_PARIS.format(d);
}

export function enMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function ajouterMinutes(hhmm: string, n: number): string {
  const t = Math.min(enMinutes(hhmm) + n, 24 * 60 - 1);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * Jour affiché par défaut : celui d'aujourd'hui (Paris), sinon le dernier si
 * le tournoi est passé, sinon le premier.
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

function typeMatch(m: Match): TypeCompetition {
  return m.competitionType === "3v3" ? "3v3" : "5v5";
}

export function construireCalendrier(
  s: StructureTournoi | null | undefined,
  codeJour: string | null,
  matches: Match[],
  creneaux: CreneauActivitePublic[],
): Calendrier {
  const jour = s?.jours.find((j) => j.code === codeJour) ?? null;
  if (!s || !jour) return { axe: { ...AXE_REPLI }, lignes: [], legende: [] };

  const lignes = new Map<string, LigneCalendrier>();
  const ligne = (nom: string) => {
    const cle = nom.trim().toLowerCase();
    let l = lignes.get(cle);
    if (!l) {
      l = { cle, libelle: nom.trim(), barres: [] };
      lignes.set(cle, l);
    }
    return l;
  };
  const typesMatch = new Set<TypeCompetition>();
  const activites = new Set<number>();

  for (const m of matches) {
    // D7 : les pseudo-matchs « challenge » ne sont pas des matchs.
    if (m.competitionType === "challenge" || m.status === "deleted") continue;
    if (jourDeDate(s, m.date) !== jour.code) continue;
    const debut = heureParis(m.date);
    if (!debut) continue;
    const type = typeMatch(m);
    const fin = ajouterMinutes(debut, dureeMatchMin(s, type));
    typesMatch.add(type);
    for (const [equipe, adversaire] of [
      [m.teamA, m.teamB],
      [m.teamB, m.teamA],
    ] as const) {
      if (!equipe?.trim()) continue;
      const phase = m.phase ? `${m.phase} · ` : "";
      ligne(equipe).barres.push({
        debut,
        fin,
        type: "match",
        couleur: COULEUR_MATCH_HEX[type],
        libelle: type,
        infobulle: `Match ${type} · ${phase}${debut}-${fin} · vs ${adversaire}`,
      });
    }
  }

  for (const c of creneaux) {
    if (c.jour !== jour.code) continue;
    const debut = heureParis(c.debut);
    const fin = heureParis(c.fin);
    if (!debut || !fin) continue;
    activites.add(c.activiteId);
    ligne(c.equipeNom).barres.push({
      debut,
      fin,
      type: "activite",
      couleur: couleurActiviteHex(s, c.activiteId),
      libelle: c.activiteLabel.trim().charAt(0).toUpperCase() || "A",
      infobulle: `${c.activiteLabel} · ${debut}-${fin}`,
    });
  }

  // Axe : heures du jour arrondies à l'heure, élargi aux barres qui débordent.
  let debutAxe = jour.heureDebut ? Math.floor(enMinutes(jour.heureDebut) / 60) * 60 : AXE_REPLI.debut;
  let finAxe = jour.heureFin ? Math.ceil(enMinutes(jour.heureFin) / 60) * 60 : AXE_REPLI.fin;
  for (const l of lignes.values()) {
    for (const b of l.barres) {
      debutAxe = Math.min(debutAxe, Math.floor(enMinutes(b.debut) / 60) * 60);
      finAxe = Math.max(finAxe, Math.ceil(enMinutes(b.fin) / 60) * 60);
    }
  }
  if (finAxe <= debutAxe) finAxe = debutAxe + 60;

  const legende: LegendeCalendrier[] = [];
  for (const type of ["5v5", "3v3"] as const) {
    if (typesMatch.has(type)) legende.push({ couleur: COULEUR_MATCH_HEX[type], libelle: `Match ${type}` });
  }
  for (const a of [...s.activites].sort((x, y) => x.id - y.id)) {
    if (activites.has(a.id)) legende.push({ couleur: couleurActiviteHex(s, a.id), libelle: a.label });
  }

  const triees = [...lignes.values()]
    .map((l) => ({ ...l, barres: [...l.barres].sort((a, b) => enMinutes(a.debut) - enMinutes(b.debut)) }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr-FR"));

  return { axe: { debut: debutAxe, fin: finAxe }, lignes: triees, legende };
}
