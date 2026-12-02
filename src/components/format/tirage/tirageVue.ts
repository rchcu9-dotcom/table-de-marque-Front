import type { EquipeCandidate, StatutInscriptionCandidate } from '../../../api/formatGraphe';
import { refDeCle, type CleEquipe, type TirageState } from './tirageReducer';

/** Ce que l'écran affiche d'une équipe du brouillon, quelle que soit sa nature. */
export type EquipeVue = {
  cle: CleEquipe;
  nom: string;
  groupeRegional: string | null;
  statutInscription: StatutInscriptionCandidate | null;
  libre: boolean;
  retenue: boolean;
  sansFicheSaison: boolean;
  teteDeSerie: number | null;
};

export function construireVues(
  candidates: EquipeCandidate[],
  state: TirageState,
  tetesDeSerie: number[],
): Map<CleEquipe, EquipeVue> {
  const rang = new Map<number, number>();
  tetesDeSerie.forEach((id, i) => {
    if (!rang.has(id)) rang.set(id, i + 1);
  });
  const vues = new Map<CleEquipe, EquipeVue>();
  for (const c of candidates) {
    const cle: CleEquipe = `ref:${c.equipeRefId}`;
    vues.set(cle, {
      cle,
      nom: c.nom,
      groupeRegional: c.groupeRegional,
      statutInscription: c.statutInscription,
      libre: false,
      retenue: c.retenue,
      sansFicheSaison: c.taEquipeId == null,
      teteDeSerie: rang.get(c.equipeRefId) ?? null,
    });
  }
  for (const [cle, libelle] of state.libres) {
    vues.set(cle, {
      cle,
      nom: libelle,
      groupeRegional: null,
      statutInscription: null,
      libre: true,
      retenue: true,
      sansFicheSaison: true,
      teteDeSerie: null,
    });
  }
  return vues;
}

/** Vue d'une clé inconnue des candidates (équipe placée puis désactivée…) : repli lisible. */
export function vueDe(vues: Map<CleEquipe, EquipeVue>, cle: CleEquipe): EquipeVue {
  return (
    vues.get(cle) ?? {
      cle,
      nom: refDeCle(cle) != null ? `Équipe #${refDeCle(cle)}` : cle.slice(6),
      groupeRegional: null,
      statutInscription: null,
      libre: refDeCle(cle) == null,
      retenue: true,
      sansFicheSaison: true,
      teteDeSerie: null,
    }
  );
}

/** Groupe régional → nombre d'équipes par poule (groupeId), pour les compteurs. */
export function compterRegions(
  state: TirageState,
  groupeParPlace: Map<number, number>,
  vues: Map<CleEquipe, EquipeVue>,
): Map<string, Map<number, number>> {
  const res = new Map<string, Map<number, number>>();
  for (const [placeId, cle] of state.places) {
    if (!cle) continue;
    const region = vues.get(cle)?.groupeRegional;
    const groupeId = groupeParPlace.get(placeId);
    if (!region || groupeId == null) continue;
    const parGroupe = res.get(region) ?? new Map<number, number>();
    parGroupe.set(groupeId, (parGroupe.get(groupeId) ?? 0) + 1);
    res.set(region, parGroupe);
  }
  return res;
}
