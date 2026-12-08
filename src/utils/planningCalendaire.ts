import type { Match } from "../api/match";
import type { CreneauActivitePublic, StructureTournoi, TypeCompetition } from "../api/tournoi";
import {
  COULEUR_MATCH_HEX,
  couleurActiviteHex,
  dureeMatchMin,
  jourDeDate,
} from "./structureTournoi";
import { tournamentDateKey } from "./tournamentDate";
import { estLibellePlaceholder, libelleEquipe, libelleGroupe, libelleGroupeDuMatch } from "./libelles";
import { MENTION_HORAIRE_INCERTAIN } from "./planningItems";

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
  /** R3 (spec ux-planning-calendaire-et-timeline) : libellé complet (« vs La Roche », « Repas »). */
  libelle: string;
  /** R3 : repli si la barre est trop étroite (« 5v5 », « R »). */
  libelleCourt: string;
  /** « Repas · 11:20–12:00 », mention d'horaire incertain en fin si besoin. */
  infobulle: string;
  /** Créneau marqué `horaireIncertain` (spec planning-repas-j2-conflits-phases-finales R2). */
  incertain?: boolean;
};

/**
 * `type` (spec ux-libelles-placeholders-groupes-statuts, R3) : « equipe » pour une équipe réelle,
 * « groupe » pour une ligne qui regroupe les matchs aux équipes encore à déterminer.
 */
export type LigneCalendrier = {
  cle: string;
  libelle: string;
  type: "equipe" | "groupe";
  barres: BarreCalendrier[];
};

/** Libellé de la ligne des matchs sans groupe dont une équipe est à déterminer. */
export const LIGNE_A_DETERMINER = "À déterminer";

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

/** « 11:20–12:00 » (tiret demi-cadratin, comme `plageHoraire` de la liste). */
function plage(debut: string, fin: string): string {
  return `${debut}–${fin}`;
}

/**
 * R1 (spec ux-planning-calendaire-et-timeline) : minute à placer au bord gauche de la zone
 * visible du graphique. Jour affiché = aujourd'hui → min(maintenant − 30, premier début du
 * jour) ; sinon premier début du jour − 15. Bornée à l'axe ; début de l'axe sans barre.
 */
export function minuteDefilementInitial(cal: Calendrier, estAujourdhui: boolean, minuteCourante: number): number {
  let premier: number | null = null;
  for (const l of cal.lignes) {
    for (const b of l.barres) {
      const m = enMinutes(b.debut);
      if (premier === null || m < premier) premier = m;
    }
  }
  if (premier === null) return cal.axe.debut;
  const cible = estAujourdhui ? Math.min(minuteCourante - 30, premier) : premier - 15;
  return Math.min(Math.max(cible, cal.axe.debut), cal.axe.fin);
}

export const HAUTEUR_LIGNE_MIN = 44;
export const HAUTEUR_LIGNE_MAX = 64;
/** En-tête des heures et marge basse du SVG, retranchés de la hauteur disponible. */
export const HAUTEUR_ENTETE_CALENDRIER = 36;
const MARGE_BAS_CALENDRIER = 10;

/**
 * R5 : hauteur d'une ligne pour que la grille occupe la hauteur disponible,
 * bornée à [44, 64] px (au-delà, du vide plutôt que des barres géantes).
 */
export function hauteurLigne(hauteurDispo: number, nbLignes: number): number {
  if (nbLignes <= 0 || !Number.isFinite(hauteurDispo)) return HAUTEUR_LIGNE_MIN;
  const brute = Math.floor((hauteurDispo - HAUTEUR_ENTETE_CALENDRIER - MARGE_BAS_CALENDRIER) / nbLignes);
  return Math.min(HAUTEUR_LIGNE_MAX, Math.max(HAUTEUR_LIGNE_MIN, brute));
}

/** Largeur estimée d'un caractère à 9 px (gras) et marge intérieure totale d'une barre. */
const LARGEUR_CARACTERE = 5.5;
const MARGE_BARRE = 8;

/** R3 : libellé complet s'il tient dans la barre, sinon le court, sinon rien. */
export function libelleBarre(b: Pick<BarreCalendrier, "libelle" | "libelleCourt">, largeurPx: number): string | null {
  const tient = (t: string) => t.length > 0 && t.length * LARGEUR_CARACTERE + MARGE_BARRE <= largeurPx;
  if (tient(b.libelle)) return b.libelle;
  if (tient(b.libelleCourt)) return b.libelleCourt;
  return null;
}

/** Déplacé dans `structureTournoi.ts` (spec ux-dates-heures-multi-jours, Arch D2) ; ré-exporté ici. */
export { jourParDefaut } from "./structureTournoi";

/**
 * R5 (spec ux-dates-heures-multi-jours) : position de la ligne « Maintenant » en minutes
 * depuis minuit, ou null si le jour affiché n'est pas aujourd'hui (Paris) ou si l'heure
 * sort de l'axe.
 */
export function minuteMaintenant(
  s: StructureTournoi | null | undefined,
  codeJour: string | null,
  maintenant: Date,
  axe: { debut: number; fin: number },
): number | null {
  const jour = s?.jours.find((j) => j.code === codeJour);
  if (!jour || jour.date !== tournamentDateKey(maintenant)) return null;
  const minute = enMinutes(heureParis(maintenant.toISOString()) ?? "00:00");
  return minute >= axe.debut && minute <= axe.fin ? minute : null;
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
  const ligne = (nom: string, type: LigneCalendrier["type"] = "equipe") => {
    // Clé d'une ligne d'équipe inchangée (nom en minuscules) ; préfixe pour les groupes.
    const cle = type === "equipe" ? nom.trim().toLowerCase() : `groupe:${nom.trim().toLowerCase()}`;
    let l = lignes.get(cle);
    if (!l) {
      l = { cle, libelle: nom.trim(), type, barres: [] };
      lignes.set(cle, l);
    }
    return l;
  };
  // R3 : ordre des lignes de groupe = ordre de la structure (phase puis groupe).
  const ordreGroupe = new Map<string, number>();
  [...(s.phases ?? [])]
    .sort((a, b) => a.ordre - b.ordre)
    .forEach((p, ip) =>
      [...p.groupes]
        .sort((a, b) => a.ordre - b.ordre)
        .forEach((g, ig) => {
          const cle = `groupe:${libelleGroupe(g).trim().toLowerCase()}`;
          if (!ordreGroupe.has(cle)) ordreGroupe.set(cle, ip * 1000 + ig);
        }),
    );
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
    const phase = m.phase ? `${m.phase} · ` : "";
    const barre = (adversaire: string): BarreCalendrier => ({
      debut,
      fin,
      type: "match",
      couleur: COULEUR_MATCH_HEX[type],
      libelle: `vs ${libelleEquipe(adversaire)}`,
      libelleCourt: type,
      infobulle: `Match ${type} · ${phase}${plage(debut, fin)} · vs ${libelleEquipe(adversaire)}`,
    });
    // R3 : un côté à déterminer n'ouvre pas de ligne à son libellé d'attente ; le match
    // apparaît une seule fois sur la ligne de son groupe (« À déterminer » sans groupe).
    let surLigneGroupe = false;
    for (const [equipe, adversaire] of [
      [m.teamA, m.teamB],
      [m.teamB, m.teamA],
    ] as const) {
      if (!equipe?.trim()) continue;
      if (!estLibellePlaceholder(equipe)) {
        ligne(equipe).barres.push(barre(adversaire));
        continue;
      }
      if (surLigneGroupe) continue;
      surLigneGroupe = true;
      const groupe = libelleGroupeDuMatch(s, m) ?? LIGNE_A_DETERMINER;
      const affiche = `${libelleEquipe(m.teamA)} vs ${libelleEquipe(m.teamB)}`;
      ligne(groupe, "groupe").barres.push({
        ...barre(adversaire),
        libelle: affiche,
        infobulle: `Match ${type} · ${phase}${plage(debut, fin)} · ${affiche}`,
      });
    }
  }

  for (const c of creneaux) {
    if (c.jour !== jour.code) continue;
    const debut = heureParis(c.debut);
    const fin = heureParis(c.fin);
    if (!debut || !fin) continue;
    activites.add(c.activiteId);
    const enAttente = estLibellePlaceholder(c.equipeNom);
    const label = c.activiteLabel.trim();
    const incertain = c.horaireIncertain === true;
    ligne(enAttente ? LIGNE_A_DETERMINER : c.equipeNom, enAttente ? "groupe" : "equipe").barres.push({
      debut,
      fin,
      type: "activite",
      couleur: couleurActiviteHex(s, c.activiteId),
      libelle: label || "Activité",
      libelleCourt: label.charAt(0).toUpperCase() || "A",
      infobulle: `${label || "Activité"} · ${plage(debut, fin)}${incertain ? ` · ${MENTION_HORAIRE_INCERTAIN}` : ""}`,
      ...(incertain ? { incertain: true } : {}),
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

  // Équipes (ordre alphabétique), puis groupes (ordre de la structure), « À déterminer » en dernier.
  const rangGroupe = (l: LigneCalendrier) =>
    l.libelle === LIGNE_A_DETERMINER ? Number.MAX_SAFE_INTEGER : (ordreGroupe.get(l.cle) ?? Number.MAX_SAFE_INTEGER - 1);
  const triees = [...lignes.values()]
    .map((l) => ({ ...l, barres: [...l.barres].sort((a, b) => enMinutes(a.debut) - enMinutes(b.debut)) }))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "equipe" ? -1 : 1;
      if (a.type === "groupe") {
        const d = rangGroupe(a) - rangGroupe(b);
        if (d !== 0) return d;
      }
      return a.libelle.localeCompare(b.libelle, "fr-FR");
    });

  return { axe: { debut: debutAxe, fin: finAxe }, lignes: triees, legende };
}
