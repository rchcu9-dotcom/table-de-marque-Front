/**
 * Préparation de la feuille de match imprimable (spec
 * prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.3 et §2.4).
 *
 * Fonctions pures, sans React : le composant `FeuilleMatch` ne fait qu'afficher le modèle
 * produit ici, ce qui le rend réutilisable pour une impression groupée.
 */
import type {
  EffectifsMatch,
  EquipeEffectifs,
  JoueurInfo,
  MatchLiveDetail,
  ReglesMatch,
  ValidationInfo,
} from "../api/tableDeMarque";
import type { AgendaEquipe, AgendaMatch } from "../api/tableDeMarqueAgenda";
import { formatDuree, formatMmSs } from "./saisie";
import type { VersionFeuille } from "./lienFeuilleMatch";

export type { VersionFeuille } from "./lienFeuilleMatch";

/** Lignes vierges ajoutées sous l'effectif (version avant). */
export const LIGNES_VIERGES_EFFECTIF = 3;
/** Lignes de joueurs vierges quand l'équipe ou son effectif est inconnu. */
export const LIGNES_EFFECTIF_INCONNU = 20;
/** Lignes vierges de buts, par équipe (version avant). */
export const LIGNES_BUTS_VIERGES = 12;
/** Lignes vierges de pénalités, par équipe (version avant). */
export const LIGNES_PENALITES_VIERGES = 8;

export const JOUEUR_INCONNU = "Joueur inconnu";
export const MENTION_DOCUMENT = "Document interne au tournoi";
export const MESSAGE_DETAIL_NON_DISPONIBLE = "Détail des buts et pénalités non disponible";

export type FeuilleMatchEntrees = {
  match: AgendaMatch;
  effectifs: EffectifsMatch;
  live: MatchLiveDetail;
  regles: ReglesMatch;
  /** null hors TERMINE / VALIDE (route non appelée). */
  validation: ValidationInfo | null;
  editeLe: Date;
};

export type LigneJoueur =
  | { vierge: false; numero: number | null; nom: string; prenom: string; poste: string }
  | { vierge: true };

export type EffectifFeuille = {
  cote: 1 | 2;
  /** Nom de l'équipe, ou libellé de place tant qu'elle n'est pas connue. */
  nom: string;
  connue: boolean;
  lignes: LigneJoueur[];
  /** « Prénom NOM ». */
  coachs: string[];
};

export type LigneBut = {
  id: number;
  temps: string;
  cote: 1 | 2 | null;
  equipe: string;
  buteur: string;
  passeurs: string[];
  /** Score cumulé après ce but, « 2 – 1 ». */
  score: string;
};

export type LignePenalite = {
  id: number;
  temps: string;
  cote: 1 | 2 | null;
  equipe: string;
  joueur: string;
  /** Libellé du type, sinon son code (type désactivé depuis). */
  type: string;
  duree: string;
};

export type JournalFeuille<L> =
  | { statut: "vierge"; lignesParEquipe: number }
  | { statut: "non-disponible" }
  | { statut: "vide" }
  | { statut: "rempli"; lignes: L[] };

export type EnTeteFeuille = {
  numMatch: number;
  dateHeure: string;
  glace: string;
  format: "5v5" | "3v3";
  phasePoule: string | null;
  tempsReglementaire: string;
  equipe1: string;
  equipe2: string;
};

export type FeuilleMatchModele = {
  version: VersionFeuille;
  titreDocument: string;
  /** Version après d'un match TERMINE non validé. */
  provisoire: boolean;
  enTete: EnTeteFeuille;
  effectifs: [EffectifFeuille, EffectifFeuille];
  buts: JournalFeuille<LigneBut>;
  penalites: JournalFeuille<LignePenalite>;
  /** null en version avant (cases vierges). */
  score: { score1: number; score2: number; vainqueurTab: string | null } | null;
  validation: { initiales: string; valideLe: string } | null;
  editeLe: string;
};

// ---------------------------------------------------------------- Formats

const DATE_HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

const HORODATAGE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

function formater(format: Intl.DateTimeFormat, date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return Number.isNaN(d.getTime()) ? "" : format.format(d);
}

/** « samedi 22 mai 2027 à 10:08 » (heure de Paris). */
export function formatDateHeure(iso: string | null | undefined): string {
  return formater(DATE_HEURE_PARIS, iso);
}

/** « 21/12/2026 14:32 » (heure de Paris). */
export function formatHorodatage(date: Date | string | null | undefined): string {
  return formater(HORODATAGE_PARIS, date);
}

const LIBELLES_GLACE: Record<string, string> = { GG: "Grande glace", PG: "Petite glace" };
const LIBELLES_PHASE: Record<string, string> = {
  brassage: "Brassage",
  qualification: "Qualification",
  finales: "Finales",
};

export function libelleGlace(surface: string): string {
  return LIBELLES_GLACE[surface] ?? surface;
}

export function libellePhasePoule(match: Pick<AgendaMatch, "phase" | "pouleName">): string | null {
  const morceaux = [match.phase ? LIBELLES_PHASE[match.phase] ?? match.phase : null, match.pouleName];
  const texte = morceaux.filter(Boolean).join(" · ");
  return texte || null;
}

export function libelleVersion(version: VersionFeuille): string {
  return version === "avant" ? "avant match" : "après match";
}

/** Nom du fichier proposé par « Enregistrer au format PDF ». */
export function titreFeuille(
  numMatch: number,
  match: Pick<AgendaMatch, "equipe1" | "equipe2"> | null,
  version: VersionFeuille | null,
): string {
  if (!match) return `Feuille de match N°${numMatch}`;
  const base = `Feuille de match N°${numMatch} – ${match.equipe1.nom} - ${match.equipe2.nom}`;
  return version ? `${base} – ${libelleVersion(version)}` : base;
}

// ---------------------------------------------------------------- État

/**
 * GET :n/live renvoie PLANIFIE sans ligne match_live : l'agenda tranche alors
 * (même règle que `EcranOperateur`).
 */
export function etatReference(live: MatchLiveDetail | undefined, match: AgendaMatch | null): string {
  const etatLive = live?.matchLive?.etat;
  return etatLive && etatLive !== "PLANIFIE" ? etatLive : (match?.etat ?? "PLANIFIE");
}

/** Résultat acquis hérité (TA_MATCHS), sans ligne match_live donc sans journal. */
export function resultatHerite(live: MatchLiveDetail | undefined, match: AgendaMatch): boolean {
  return match.resultatAcquis && (live?.matchLive?.etat ?? "PLANIFIE") === "PLANIFIE";
}

// ---------------------------------------------------------------- Effectifs

/** Tri par numéro croissant, puis nom / prénom (numéro absent en dernier). */
export function trierEffectif(joueurs: JoueurInfo[]): JoueurInfo[] {
  return [...joueurs].sort((a, b) => {
    const na = Number.isFinite(a.numero) ? a.numero : Number.POSITIVE_INFINITY;
    const nb = Number.isFinite(b.numero) ? b.numero : Number.POSITIVE_INFINITY;
    if (na !== nb) return na - nb;
    return `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr");
  });
}

export function lignesVierges(n: number): LigneJoueur[] {
  return Array.from({ length: n }, () => ({ vierge: true as const }));
}

function effectifFeuille(
  cote: 1 | 2,
  agendaEquipe: AgendaEquipe,
  equipe: EquipeEffectifs,
  version: VersionFeuille,
): EffectifFeuille {
  const joueurs = agendaEquipe.connue ? equipe.joueurs : [];
  let lignes: LigneJoueur[];
  if (joueurs.length === 0) {
    lignes = lignesVierges(LIGNES_EFFECTIF_INCONNU);
  } else {
    lignes = trierEffectif(joueurs).map((j) => ({
      vierge: false as const,
      numero: Number.isFinite(j.numero) ? j.numero : null,
      nom: j.nom,
      prenom: j.prenom,
      poste: j.poste,
    }));
    if (version === "avant") lignes.push(...lignesVierges(LIGNES_VIERGES_EFFECTIF));
  }
  const coachs = agendaEquipe.connue
    ? equipe.coachs.map((c) => `${c.prenom} ${c.nom.toUpperCase()}`.trim())
    : [];
  return { cote, nom: agendaEquipe.nom, connue: agendaEquipe.connue, lignes, coachs };
}

// ---------------------------------------------------------------- Journal

export type Contexte = {
  joueurs: Map<number, JoueurInfo>;
  coteDe: (equipeId: number) => 1 | 2 | null;
  nomCote: (cote: 1 | 2 | null) => string;
};

export function contexte(match: AgendaMatch, effectifs: EffectifsMatch): Contexte {
  const joueurs = new Map<number, JoueurInfo>();
  for (const j of [...effectifs.equipe1.joueurs, ...effectifs.equipe2.joueurs]) joueurs.set(j.id, j);
  const id1 = effectifs.equipe1.equipeId;
  const id2 = effectifs.equipe2.equipeId;
  return {
    joueurs,
    // equipeId 0 : équipe non résolue côté back.
    coteDe: (equipeId) => (equipeId && equipeId === id1 ? 1 : equipeId && equipeId === id2 ? 2 : null),
    nomCote: (cote) => (cote === 1 ? match.equipe1.nom : cote === 2 ? match.equipe2.nom : "?"),
  };
}

/** Id de joueur → « 12 », ou « Joueur inconnu » s'il n'est dans aucun effectif. */
export function resoudreJoueur(joueurs: Map<number, JoueurInfo>, id: number | null | undefined): string {
  if (id === null || id === undefined) return "";
  const j = joueurs.get(id);
  if (!j) return JOUEUR_INCONNU;
  return Number.isFinite(j.numero) ? String(j.numero) : `${j.prenom} ${j.nom}`.trim();
}

/** Buts triés par temps de jeu (puis id), avec score cumulé. */
export function journalButs(live: MatchLiveDetail, ctx: Contexte): LigneBut[] {
  const tries = [...live.buts].sort((a, b) => a.tempsJeuSecondes - b.tempsJeuSecondes || a.id - b.id);
  let s1 = 0;
  let s2 = 0;
  return tries.map((b) => {
    const cote = ctx.coteDe(b.equipeId);
    if (cote === 1) s1 += 1;
    if (cote === 2) s2 += 1;
    return {
      id: b.id,
      temps: formatMmSs(b.tempsJeuSecondes),
      cote,
      equipe: ctx.nomCote(cote),
      buteur: resoudreJoueur(ctx.joueurs, b.buteurId),
      passeurs: [b.assist1Id, b.assist2Id]
        .filter((id): id is number => id !== null && id !== undefined)
        .map((id) => resoudreJoueur(ctx.joueurs, id)),
      score: `${s1} – ${s2}`,
    };
  });
}

/** Pénalités triées par temps de jeu (puis id), libellé du type ou son code. */
export function journalPenalites(live: MatchLiveDetail, regles: ReglesMatch, ctx: Contexte): LignePenalite[] {
  const libelles = new Map(regles.typesPenalite.map((t) => [t.code, t.libelle]));
  const tries = [...live.penalites].sort((a, b) => a.tempsJeuDebut - b.tempsJeuDebut || a.id - b.id);
  return tries.map((p) => {
    const cote = ctx.coteDe(p.equipeId);
    return {
      id: p.id,
      temps: formatMmSs(p.tempsJeuDebut),
      cote,
      equipe: ctx.nomCote(cote),
      joueur: resoudreJoueur(ctx.joueurs, p.joueurId),
      type: libelles.get(p.typePenaliteCode) ?? p.typePenaliteCode,
      duree: formatMmSs(p.dureeSecondes),
    };
  });
}

function nomVainqueurTab(e: FeuilleMatchEntrees, ctx: Contexte): string | null {
  const id = e.validation?.validation?.vainqueurTabEquipeId;
  if (id === null || id === undefined) return null;
  const eq = e.validation?.equipes;
  if (eq?.equipeId1 === id) return eq.equipe1Nom;
  if (eq?.equipeId2 === id) return eq.equipe2Nom;
  const cote = ctx.coteDe(id);
  return cote ? ctx.nomCote(cote) : null;
}

// ---------------------------------------------------------------- Modèle

export function construireFeuilleMatch(e: FeuilleMatchEntrees, version: VersionFeuille): FeuilleMatchModele {
  const { match, effectifs, live, regles } = e;
  const ctx = contexte(match, effectifs);
  const etat = etatReference(live, match);
  const herite = resultatHerite(live, match);
  const avant = version === "avant";

  const enTete: EnTeteFeuille = {
    numMatch: match.numMatch,
    dateHeure: formatDateHeure(match.debut),
    glace: libelleGlace(match.surface),
    format: match.competitionType,
    phasePoule: libellePhasePoule(match),
    tempsReglementaire: formatDuree(regles.tempsReglementaireSecondes),
    equipe1: match.equipe1.nom,
    equipe2: match.equipe2.nom,
  };

  const effectifsFeuille: [EffectifFeuille, EffectifFeuille] = [
    effectifFeuille(1, match.equipe1, effectifs.equipe1, version),
    effectifFeuille(2, match.equipe2, effectifs.equipe2, version),
  ];

  let buts: JournalFeuille<LigneBut>;
  let penalites: JournalFeuille<LignePenalite>;
  if (avant) {
    buts = { statut: "vierge", lignesParEquipe: LIGNES_BUTS_VIERGES };
    penalites = { statut: "vierge", lignesParEquipe: LIGNES_PENALITES_VIERGES };
  } else if (herite && live.buts.length === 0 && live.penalites.length === 0) {
    buts = { statut: "non-disponible" };
    penalites = { statut: "non-disponible" };
  } else {
    const lb = journalButs(live, ctx);
    const lp = journalPenalites(live, regles, ctx);
    buts = lb.length ? { statut: "rempli", lignes: lb } : { statut: "vide" };
    penalites = lp.length ? { statut: "rempli", lignes: lp } : { statut: "vide" };
  }

  const score = avant
    ? null
    : herite
      ? { score1: match.score1 ?? 0, score2: match.score2 ?? 0, vainqueurTab: null }
      : {
          score1: live.matchLive.score1Cache,
          score2: live.matchLive.score2Cache,
          vainqueurTab: nomVainqueurTab(e, ctx),
        };

  const v = e.validation?.validation;
  const validation =
    !avant && etat === "VALIDE" && v ? { initiales: v.initiales, valideLe: formatHorodatage(v.valideAt) } : null;

  return {
    version,
    titreDocument: titreFeuille(match.numMatch, match, version),
    provisoire: !avant && etat === "TERMINE",
    enTete,
    effectifs: effectifsFeuille,
    buts,
    penalites,
    score,
    validation,
    editeLe: formatHorodatage(e.editeLe),
  };
}
