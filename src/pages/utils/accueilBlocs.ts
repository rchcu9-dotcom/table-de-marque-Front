import type { Match } from "../../api/match";
import type { CreneauActivitePublic, StructureTournoi, TypeCompetition } from "../../api/tournoi";
import type { ChallengeJ1MomentumEntry, ChallengeVitesseFinalesResponse } from "../../api/challenge";
import { estActiviteChallenge, jourDeDate } from "../../utils/structureTournoi";
import { resolveTeamLabel } from "../../utils/amicalTeams";
import { formatCreneau } from "../../utils/formatCreneau";

/**
 * Règles pures de l'accueil (spec ux-accueil-blocs-selon-formule, Arch D3-D9) :
 * blocs affichés selon la structure du tournoi, contenu de chaque bloc, messages
 * de bloc vide et phrases du bandeau. Aucun `tournamentDay === n`.
 */

export type CleBlocAccueil = TypeCompetition | "challenge";
export type BlocAccueil = { cle: CleBlocAccueil; titre: string };
export type ItemBloc = { label?: string; match: Match };
export type EtatBloc = "avant" | "pendant" | "apres";
export type VueBloc = {
  cle: CleBlocAccueil;
  titre: string;
  etat: EtatBloc;
  items: ItemBloc[];
  focusId: string | null;
  autoFocusIndex: number;
  autoFocusAlign: "center" | "end";
  focusTone?: "blue";
  vide: string | null;
};

const TITRES: Record<CleBlocAccueil, string> = { "5v5": "5v5", "3v3": "3v3", challenge: "Challenge" };

function byDateAsc(a: Match, b: Match) {
  return new Date(a.date).getTime() - new Date(b.date).getTime();
}

function aActiviteChallengeLe(s: StructureTournoi, jour: string): boolean {
  return s.activites.some((a) => estActiviteChallenge(a.label) && a.jours.includes(jour));
}

/**
 * R1 : un bloc par compétition jouée le jour `jour` (5v5 puis 3v3), puis « Challenge »
 * si une activité challenge a lieu ce jour-là ou si des finales vitesse y tombent (Arch D6).
 */
export function blocsAccueil(
  s: StructureTournoi | null | undefined,
  jour: string | null,
  opts: { phasesChallengeDuJour?: boolean } = {},
): BlocAccueil[] {
  if (!s) return [{ cle: "5v5", titre: TITRES["5v5"] }];
  const out: BlocAccueil[] = [];
  for (const type of ["5v5", "3v3"] as const) {
    const c = s.competitions.find((x) => x.type === type);
    if (!c) continue;
    if (jour === null || c.jours.includes(jour)) out.push({ cle: type, titre: TITRES[type] });
  }
  if (jour !== null && s.challenge && (aActiviteChallengeLe(s, jour) || opts.phasesChallengeDuJour)) {
    out.push({ cle: "challenge", titre: TITRES.challenge });
  }
  return out;
}

/** Vrai si le bloc Challenge du jour vient d'une activité challenge (déclenche le momentum J1). */
export function challengeParActivite(s: StructureTournoi | null | undefined, jour: string | null): boolean {
  return !!s && jour !== null && s.challenge && aActiviteChallengeLe(s, jour);
}

function statutHoraire(debut: string, fin: string, maintenant: Date): Match["status"] {
  const t = maintenant.getTime();
  if (t < new Date(debut).getTime()) return "planned";
  if (t < new Date(fin).getTime()) return "ongoing";
  return "finished";
}

/**
 * Arch D5 : passages challenge du jour, lus dans les créneaux publics. Statut issu du
 * momentum (archive 2026) quand l'équipe y figure, sinon déduit de l'horaire.
 */
export function passagesChallenge(
  creneaux: CreneauActivitePublic[],
  jour: string,
  maintenant: Date,
  momentum: ChallengeJ1MomentumEntry[] = [],
  logo: (nom: string) => string | null = () => null,
): ItemBloc[] {
  const statutParEquipe = new Map(momentum.map((e) => [e.teamId, e.status]));
  return creneaux
    .filter((c) => estActiviteChallenge(c.activiteLabel) && c.jour === jour)
    .sort((a, b) => new Date(a.debut).getTime() - new Date(b.debut).getTime())
    .map((c) => {
      const statutMomentum = c.equipeId != null ? statutParEquipe.get(String(c.equipeId)) : undefined;
      return {
        match: {
          id: `challenge-${c.id}`,
          date: c.debut,
          teamA: c.equipeNom,
          teamB: "Challenge",
          status: statutMomentum ?? statutHoraire(c.debut, c.fin, maintenant),
          scoreA: null,
          scoreB: null,
          teamALogo: logo(c.equipeNom),
          teamBLogo: null,
          pouleCode: "CHALL",
          pouleName: c.activiteLabel,
          competitionType: "challenge" as const,
          surface: "PG" as const,
          phase: "challenge",
          jour: c.jour,
        },
      };
    });
}

/** Arch D6 : finales du challenge vitesse visibles à l'accueil et programmées le jour `jour`. */
export function phasesChallengeVitesse(
  data: ChallengeVitesseFinalesResponse | undefined,
  s: StructureTournoi | null | undefined,
  jour: string | null,
): ItemBloc[] {
  const phases = data?.phases;
  if (!phases || jour === null) return [];
  return (["QF", "DF", "F"] as const)
    .map((cle) => {
      const phase = phases[cle];
      if (!phase?.homeVisible || !phase.scheduledAt) return null;
      const jourPhase = jourDeDate(s, phase.scheduledAt);
      if (jourPhase !== jour) return null;
      return {
        match: {
          id: `challenge-vitesse-phase-${cle.toLowerCase()}`,
          date: phase.scheduledAt,
          teamA: phase.label,
          teamB: "",
          status: phase.status as Match["status"],
          scoreA: null,
          scoreB: null,
          competitionType: "challenge" as const,
          surface: "PG" as const,
          phase: "vitesse-j3",
          pouleCode: cle,
          pouleName: phase.label,
          jour: jourPhase,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

// ---------------------------------------------------------------------------
// Vue d'un bloc (avant / pendant / après), commune aux trois types (Arch D4)
// ---------------------------------------------------------------------------

type Triplet = { last: Match | null; live: Match | null; next: Match | null };

function triplet(list: Match[]): Triplet {
  const sorted = [...list].sort(byDateAsc);
  const lives = sorted.filter((m) => m.status === "ongoing");
  const finished = sorted.filter((m) => m.status === "finished");
  const planned = sorted.filter((m) => m.status === "planned");
  return {
    live: lives[lives.length - 1] ?? null,
    last: finished[finished.length - 1] ?? null,
    next: planned[0] ?? null,
  };
}

function clampWindow(list: Match[], targetId: string | null, desired = 3) {
  if (list.length <= desired) return list;
  const idx = targetId ? list.findIndex((m) => m.id === targetId) : -1;
  let start = Math.max(0, (idx >= 0 ? idx : 0) - 1);
  let end = start + desired;
  if (end > list.length) {
    end = list.length;
    start = Math.max(0, end - desired);
  }
  return list.slice(start, end);
}

function autoIndexForList(list: Match[], focusId: string | null) {
  if (focusId) {
    const idx = list.findIndex((m) => m.id === focusId);
    if (idx >= 0) return idx;
  }
  const plannedIdx = list.findIndex((m) => m.status === "planned");
  return plannedIdx >= 0 ? plannedIdx : 0;
}

function etatDuTriplet(t: Triplet): EtatBloc {
  if (t.live || t.next) return "pendant";
  if (t.last) return "apres";
  return "avant";
}

/**
 * Fenêtre de 3 éléments à afficher pour un bloc. `etat` imposé pour le 5v5
 * (`pickTournamentState`), déduit des éléments sinon (règle historique de la glace 2).
 */
export function vueBloc(
  bloc: BlocAccueil,
  items: ItemBloc[],
  opts: { etat?: EtatBloc; vide?: string | null } = {},
): VueBloc {
  const byId = new Map(items.map((i) => [i.match.id, i]));
  const versItems = (list: Match[]) =>
    list.map((m) => byId.get(m.id)).filter((i): i is ItemBloc => !!i);
  const matches = items.map((i) => i.match).filter((m) => m.status !== "deleted");
  const sorted = [...matches].sort(byDateAsc);
  const t = triplet(matches);
  const etat = opts.etat ?? etatDuTriplet(t);
  const est5v5 = bloc.cle === "5v5";
  const base = { cle: bloc.cle, titre: bloc.titre, etat, vide: null as string | null };

  let vue: VueBloc;
  if (etat === "avant") {
    const list = sorted.filter((m) => m.status === "planned").slice(0, 3);
    vue = { ...base, items: versItems(list), focusId: list[0]?.id ?? null, autoFocusIndex: 0, autoFocusAlign: "center" };
  } else if (etat === "pendant") {
    const target = t.live?.id ?? t.next?.id ?? t.last?.id ?? sorted[0]?.id ?? null;
    const list = clampWindow(sorted, target, 3);
    const idx = autoIndexForList(list, t.live?.id ?? t.next?.id ?? t.last?.id ?? null);
    vue = { ...base, items: versItems(list), focusId: list[idx]?.id ?? null, autoFocusIndex: idx, autoFocusAlign: "center" };
  } else {
    const recent = sorted.filter((m) => m.status === "finished").slice(-3);
    if (est5v5) {
      vue = {
        ...base,
        items: versItems(recent),
        focusId: recent[recent.length - 1]?.id ?? null,
        autoFocusIndex: recent.length > 0 ? recent.length - 1 : -1,
        autoFocusAlign: "end",
        focusTone: "blue",
      };
    } else {
      const list = [...recent].reverse();
      vue = { ...base, items: versItems(list), focusId: list[0]?.id ?? null, autoFocusIndex: 0, autoFocusAlign: "center" };
    }
  }
  if (vue.items.length === 0) vue.vide = opts.vide ?? null;
  return vue;
}

// ---------------------------------------------------------------------------
// Libellés (R3, R4)
// ---------------------------------------------------------------------------

/**
 * « samedi 09:00 » : jour de `structure.jours`, sinon jour de semaine (Paris).
 * Délègue au formateur partagé (spec ux-dates-heures-multi-jours, R2).
 */
export function jourHeure(s: StructureTournoi | null | undefined, iso: string): string {
  return formatCreneau(iso, s, "phrase");
}

/** R3 : message d'un bloc sans élément. */
export function messageBlocVide(
  cle: CleBlocAccueil,
  s: StructureTournoi | null | undefined,
  creneaux: CreneauActivitePublic[],
  maintenant: Date,
): string {
  if (cle !== "challenge") return "Aucun match programmé aujourd'hui";
  const prochain = creneaux
    .filter((c) => estActiviteChallenge(c.activiteLabel) && new Date(c.debut).getTime() >= maintenant.getTime())
    .sort((a, b) => new Date(a.debut).getTime() - new Date(b.debut).getTime())[0];
  if (!prochain) return "Aucun passage programmé aujourd'hui";
  const [jour, heure] = jourHeure(s, prochain.debut).split(" ");
  return `Challenge : premiers passages ${jour} à ${heure}`;
}

function equipe(m: Match, cote: "A" | "B") {
  const nom = (cote === "A" ? m.teamA : m.teamB)?.trim() || (cote === "A" ? "Équipe A" : "Équipe B");
  return resolveTeamLabel(nom, m.date, m.jour);
}

function scoreConnu(m: Match) {
  return typeof m.scoreA === "number" && typeof m.scoreB === "number";
}

/**
 * R4 : phrases publiques du bandeau — « En cours », « Dernier résultat », « À suivre ».
 * Chaque phrase est omise quand elle n'a pas de match ; liste vide → bandeau masqué.
 */
export function phrasesBandeau(matches5v5: Match[], s: StructureTournoi | null | undefined): string[] {
  const sorted = matches5v5.filter((m) => m.status !== "deleted").sort(byDateAsc);
  const out: string[] = [];

  const enCours = sorted.filter((m) => m.status === "ongoing").pop();
  if (enCours) {
    const score = scoreConnu(enCours) ? `, ${enCours.scoreA} - ${enCours.scoreB}` : "";
    out.push(`En cours : ${equipe(enCours, "A")} – ${equipe(enCours, "B")}${score}`);
  }

  const dernier = sorted.filter((m) => m.status === "finished").pop();
  if (dernier) {
    out.push(
      scoreConnu(dernier)
        ? `Dernier résultat : ${equipe(dernier, "A")} ${dernier.scoreA} - ${dernier.scoreB} ${equipe(dernier, "B")}`
        : `Dernier résultat : ${equipe(dernier, "A")} – ${equipe(dernier, "B")}`,
    );
  }

  const suivant = sorted.find((m) => m.status === "planned");
  if (suivant) {
    out.push(`À suivre : ${equipe(suivant, "A")} – ${equipe(suivant, "B")}, ${jourHeure(s, suivant.date)}`);
  }
  return out;
}
