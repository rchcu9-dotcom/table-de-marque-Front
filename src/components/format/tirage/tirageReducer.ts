import type {
  AffectationPayload,
  FormatGraphe,
  FormatGroupe,
  FormatPlace,
  PropositionAffectation,
} from '../../../api/formatGraphe';
import { normaliserRecherche } from '../../../utils/recherche';

/**
 * Brouillon du tirage des poules (architecture A12) : rien n'est écrit tant
 * que l'organisateur n'a pas cliqué sur « Enregistrer le tirage ».
 *
 * Clé d'équipe :
 * - `ref:<equipeRefId>` : équipe du référentiel ;
 * - `libre:<libellé>`   : équipe libre, nommée seulement.
 */
export type CleEquipe = `ref:${number}` | `libre:${string}`;

export type TirageState = {
  /** placeId → équipe placée (null = place vide). Toutes les places affectables y figurent. */
  places: Map<number, CleEquipe | null>;
  /** Équipes libres connues du brouillon (placées ou non) : clé → libellé. */
  libres: Map<CleEquipe, string>;
};

export type TirageAction =
  | { type: 'PLACER'; cle: CleEquipe; placeId: number }
  | { type: 'RETIRER'; placeId: number }
  | { type: 'ECHANGER'; placeA: number; placeB: number }
  | { type: 'AJOUTER_LIBRE'; libelle: string }
  | { type: 'SUPPRIMER_LIBRE'; cle: CleEquipe }
  | { type: 'APPLIQUER_PROPOSITION'; proposition: PropositionAffectation }
  | { type: 'REINITIALISER'; etat: TirageState };

export const cleRef = (equipeRefId: number): CleEquipe => `ref:${equipeRefId}`;
export const cleLibre = (libelle: string): CleEquipe => `libre:${libelle.trim()}`;

export function refDeCle(cle: CleEquipe): number | null {
  return cle.startsWith('ref:') ? Number(cle.slice(4)) : null;
}

/** Comparaison des libellés libres insensible à la casse et aux accents (règle A2 du back). */
export function normaliserLibelle(libelle: string): string {
  return normaliserRecherche(libelle);
}

export const LIBELLE_LIBRE_MAX = 100;

// ─── Lecture du graphe ────────────────────────────────────────────────────────

/** Groupes de la phase d'ordre minimal (la « phase 1 »), triés par ordre. */
export function groupesPhase1(graphe: FormatGraphe): FormatGroupe[] {
  if (graphe.phases.length === 0) return [];
  const phase1 = [...graphe.phases].sort((a, b) => a.ordre - b.ordre)[0];
  return graphe.groupes
    .filter((g) => g.phaseId === phase1.id)
    .sort((a, b) => a.ordre - b.ordre);
}

/** Places ALIAS d'un groupe, dans l'ordre des positions. */
export function placesAffectables(groupe: FormatGroupe): FormatPlace[] {
  return [...groupe.places]
    .filter((p) => p.origine === 'ALIAS')
    .sort((a, b) => a.position - b.position);
}

export function placesAffectablesPhase1(graphe: FormatGraphe): FormatPlace[] {
  return groupesPhase1(graphe).flatMap(placesAffectables);
}

/** État initial du brouillon : les affectations enregistrées. */
export function etatDepuisGraphe(graphe: FormatGraphe): TirageState {
  const places = new Map<number, CleEquipe | null>();
  const libres = new Map<CleEquipe, string>();
  for (const p of placesAffectablesPhase1(graphe)) {
    if (p.equipeRefId != null) {
      places.set(p.id, cleRef(p.equipeRefId));
    } else if (p.equipeLibelle) {
      const cle = cleLibre(p.equipeLibelle);
      places.set(p.id, cle);
      libres.set(cle, p.equipeLibelle.trim());
    } else {
      places.set(p.id, null);
    }
  }
  return { places, libres };
}

/** Corps du PUT /affectations : une entrée par place occupée. */
export function versPayload(state: TirageState): AffectationPayload[] {
  const payload: AffectationPayload[] = [];
  for (const [placeId, cle] of state.places) {
    if (cle == null) continue;
    const ref = refDeCle(cle);
    if (ref != null) payload.push({ placeId, equipeRefId: ref });
    else payload.push({ placeId, equipeLibelle: state.libres.get(cle) ?? cle.slice(6) });
  }
  return payload.sort((a, b) => a.placeId - b.placeId);
}

/** Le brouillon diffère-t-il de l'état enregistré ? */
export function estModifie(state: TirageState, reference: TirageState): boolean {
  if (state.places.size !== reference.places.size) return true;
  for (const [placeId, cle] of state.places) {
    if ((reference.places.get(placeId) ?? null) !== cle) return true;
  }
  return false;
}

/** placeId où se trouve l'équipe, null si non placée. */
export function placeDe(state: TirageState, cle: CleEquipe): number | null {
  for (const [placeId, c] of state.places) if (c === cle) return placeId;
  return null;
}

export function clesPlacees(state: TirageState): Set<CleEquipe> {
  const set = new Set<CleEquipe>();
  for (const cle of state.places.values()) if (cle) set.add(cle);
  return set;
}

// ─── Reducer ──────────────────────────────────────────────────────────────────

export function tirageReducer(state: TirageState, action: TirageAction): TirageState {
  switch (action.type) {
    case 'PLACER': {
      if (!state.places.has(action.placeId)) return state;
      const origine = placeDe(state, action.cle);
      if (origine === action.placeId) return state;
      const places = new Map(state.places);
      const occupant = places.get(action.placeId) ?? null;
      places.set(action.placeId, action.cle);
      // Équipe venant d'une autre place : échange avec l'occupant éventuel.
      // Équipe venant de la liste : l'occupant retourne dans la liste.
      if (origine != null) places.set(origine, occupant);
      return { ...state, places };
    }
    case 'RETIRER': {
      if (!state.places.get(action.placeId)) return state;
      const places = new Map(state.places);
      places.set(action.placeId, null);
      return { ...state, places };
    }
    case 'ECHANGER': {
      if (
        action.placeA === action.placeB ||
        !state.places.has(action.placeA) ||
        !state.places.has(action.placeB)
      ) {
        return state;
      }
      const places = new Map(state.places);
      const a = places.get(action.placeA) ?? null;
      places.set(action.placeA, places.get(action.placeB) ?? null);
      places.set(action.placeB, a);
      return { ...state, places };
    }
    case 'AJOUTER_LIBRE': {
      const libelle = action.libelle.trim().slice(0, LIBELLE_LIBRE_MAX);
      if (!libelle) return state;
      const cible = normaliserLibelle(libelle);
      for (const existant of state.libres.values()) {
        if (normaliserLibelle(existant) === cible) return state;
      }
      const libres = new Map(state.libres);
      libres.set(cleLibre(libelle), libelle);
      return { ...state, libres };
    }
    case 'SUPPRIMER_LIBRE': {
      if (!state.libres.has(action.cle)) return state;
      const libres = new Map(state.libres);
      libres.delete(action.cle);
      const places = new Map(state.places);
      for (const [placeId, cle] of places) if (cle === action.cle) places.set(placeId, null);
      return { places, libres };
    }
    case 'APPLIQUER_PROPOSITION': {
      // La proposition couvre toutes les places : les places absentes sont vides.
      const places = new Map<number, CleEquipe | null>();
      for (const placeId of state.places.keys()) places.set(placeId, null);
      const libres = new Map(state.libres);
      for (const a of action.proposition.affectations) {
        if (!places.has(a.placeId)) continue;
        if (a.equipeRefId != null) {
          places.set(a.placeId, cleRef(a.equipeRefId));
        } else if (a.equipeLibelle) {
          const cle = cleLibre(a.equipeLibelle);
          libres.set(cle, a.equipeLibelle.trim());
          places.set(a.placeId, cle);
        }
      }
      return { places, libres };
    }
    case 'REINITIALISER':
      return action.etat;
    default:
      return state;
  }
}
