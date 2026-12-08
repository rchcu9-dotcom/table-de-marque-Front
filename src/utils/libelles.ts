import type { Match, MatchStatus } from "../api/match";
import type { GroupeStructure, NatureGroupe, StructureTournoi } from "../api/tournoi";

/**
 * Libellés publics des équipes à déterminer, des groupes et des statuts
 * (spec ux-libelles-placeholders-groupes-statuts, Arch D1-D6). Fonctions pures, sans React.
 */

// ---------------------------------------------------------------------------
// Équipes à déterminer (R1, Arch D2)
// ---------------------------------------------------------------------------

const MOTIF_RANG = /^\d+\s*(?:er|re|e|ème|eme)\s+\S/i;
const MOTIF_VAINQUEUR_PERDANT = /^(?:vainqueur|perdant)\s+\S/i;

/** Vrai pour un libellé d'attente : « 1er Poule A », « 2e Groupe Poule B », « Vainqueur Demi-finale 1 »… */
export function estLibellePlaceholder(nom: string | null | undefined): boolean {
  const v = (nom ?? "").trim();
  if (!v) return false;
  return MOTIF_RANG.test(v) || MOTIF_VAINQUEUR_PERDANT.test(v);
}

/**
 * Nettoie un libellé d'attente écrit avant la spec (« 1er Groupe Poule A » → « 1er Poule A »,
 * « Vainqueur Groupe Demi 1 » → « Vainqueur Demi 1 »). Une équipe réelle est renvoyée telle quelle.
 */
export function libellePlaceholder(nom: string): string {
  if (!estLibellePlaceholder(nom)) return nom;
  // « Groupe » n'est retiré que devant un nom (« Poule A », « Demi 1 ») : un groupe nommé
  // « Groupe 1 » ou « Groupe A » garde son nom (« 1er Groupe 1 »).
  return nom
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(\d+\s*(?:er|re|e|ème|eme)|vainqueur|perdant)\s+groupe\s+(?=\p{L}{3})/iu, "$1 ");
}

/** Nom affichable d'un côté de match (équipe réelle ou libellé d'attente nettoyé). */
export function libelleEquipe(nom: string | null | undefined): string {
  return libellePlaceholder(nom ?? "");
}

// ---------------------------------------------------------------------------
// Groupes (R4, Arch D5)
// ---------------------------------------------------------------------------

export type GroupePourLibelle = Pick<GroupeStructure, "nom"> &
  Partial<Pick<GroupeStructure, "nature" | "placeMin" | "code">>;

const ordinalPlace = (n: number) => (n === 1 ? "1re" : `${n}e`);

/**
 * Retire un préfixe connu en tête du nom ; `retire` indique s'il y en avait un.
 * « Poule A » → { reste: "A", retire: true } ; « Carré Or A » → { reste: "Carré Or A", retire: false }.
 */
function sansPrefixe(nom: string, prefixes: RegExp): { reste: string; retire: boolean } {
  const reste = nom.replace(prefixes, "").trim();
  if (!reste || reste === nom) return { reste: nom, retire: false };
  return { reste, retire: true };
}

// « Groupe 1 » est un nom choisi par l'organisateur : on ne le réécrit pas en « Poule 1 ».
const PREFIXES_POULE = /^poule\s+/i;
const PREFIXES_DEMI = /^(?:demi-finale|demi\s+finale|demi)\s+/i;
const PREFIXES_QUART = /^(?:quart\s+de\s+finale|quart)\s+/i;

/** Nom court (« A », « 1 », « B2 ») : on peut le préfixer sans ambiguïté. */
const estCodeCourt = (v: string) => v.length <= 3;

function avecPrefixe(nom: string, prefixe: string, prefixes: RegExp): string {
  if (/^groupe\b/i.test(nom)) return nom;
  const { reste, retire } = sansPrefixe(nom, prefixes);
  return retire || estCodeCourt(reste) ? `${prefixe} ${reste}` : nom;
}

/**
 * Libellé public d'un groupe selon sa nature : « Poule A », « Demi-finale 1 », « Match 5e place »,
 * « Finale ». Jamais de préfixe doublé (« Poule Poule A »).
 */
export function libelleGroupe(g: GroupePourLibelle): string {
  const nom = (g.nom ?? "").trim().replace(/\s+/g, " ");
  const nature: NatureGroupe | null | undefined = g.nature;
  switch (nature) {
    case "POULE":
      return avecPrefixe(nom || (g.code ?? ""), "Poule", PREFIXES_POULE);
    case "DEMI":
      return avecPrefixe(nom, "Demi-finale", PREFIXES_DEMI);
    case "QUART":
      return avecPrefixe(nom, "Quart de finale", PREFIXES_QUART);
    case "MATCH_CLASSEMENT":
      if (/^match\b/i.test(nom)) return nom;
      if (g.placeMin != null) return `Match ${ordinalPlace(g.placeMin)} place`;
      return nom;
    default:
      return nom;
  }
}

/** Libellé legacy (édition 2026, sans nature) : « Poule A », « Carré Or 1 », « Poule Or E ». */
function libelleGroupeLegacy(nomOuCode: string): string {
  const v = nomOuCode.trim();
  if (!v) return v;
  // `\b` ne fonctionne pas après « é » (caractère non ASCII) : fin de mot explicite.
  if (/^(?:poule|carr[ée])(?=\s|$)/i.test(v)) return v;
  return `Poule ${v}`;
}

/** Groupe de la structure auquel le match est rattaché (mode graphe), sinon null. */
export function groupeDuMatch(s: StructureTournoi | null | undefined, m: Pick<Match, "groupeId">): GroupeStructure | null {
  if (!s || m.groupeId == null) return null;
  for (const phase of s.phases ?? []) {
    const g = phase.groupes.find((x) => x.id === m.groupeId);
    if (g) return g;
  }
  return null;
}

/** Libellé de groupe d'un match : graphe (groupeId), sinon legacy (pouleName/pouleCode), null si aucun. */
export function libelleGroupeDuMatch(
  s: StructureTournoi | null | undefined,
  m: Pick<Match, "groupeId" | "groupeNom" | "pouleName" | "pouleCode">,
): string | null {
  const g = groupeDuMatch(s, m);
  if (g) return libelleGroupe(g) || null;
  if (m.groupeNom?.trim()) return libelleGroupe({ nom: m.groupeNom });
  const brut = (m.pouleName || m.pouleCode || "").trim();
  return brut ? libelleGroupeLegacy(brut) : null;
}

// ---------------------------------------------------------------------------
// Statuts (R5, Arch D6) — écrans publics uniquement
// ---------------------------------------------------------------------------

export const LIBELLE_STATUT: Record<MatchStatus, string> = {
  planned: "À venir",
  ongoing: "En direct",
  finished: "Terminé",
  deleted: "Supprimé",
};

export const COULEUR_STATUT: Record<MatchStatus, "muted" | "warning" | "info"> = {
  planned: "muted",
  ongoing: "warning",
  finished: "info",
  deleted: "muted",
};

export function libelleStatut(statut: MatchStatus): string {
  return LIBELLE_STATUT[statut] ?? "";
}
