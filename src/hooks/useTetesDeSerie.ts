import { useCallback, useState } from 'react';

/** Clé localStorage des têtes de série d'une édition (architecture A10 : non persistées en base). */
export function cleStockageTetesDeSerie(editionId: number): string {
  return `tirage-tetes-serie:${editionId}`;
}

function lire(editionId: number | undefined): number[] {
  if (editionId === undefined) return [];
  try {
    const brut = window.localStorage.getItem(cleStockageTetesDeSerie(editionId));
    const v: unknown = brut ? JSON.parse(brut) : [];
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}

/**
 * Têtes de série du tirage : equipeRefId ordonnés par rang de l'édition
 * précédente (1er = vainqueur), gardés sur ce navigateur, par édition.
 */
export function useTetesDeSerie(editionId: number | undefined) {
  const [etat, setEtat] = useState(() => ({ editionId, liste: lire(editionId) }));
  // Changement d'édition : relecture du stockage (état dérivé, sans effet).
  if (etat.editionId !== editionId) {
    setEtat({ editionId, liste: lire(editionId) });
  }

  const modifier = useCallback(
    (suivante: number[]) => {
      setEtat({ editionId, liste: suivante });
      if (editionId === undefined) return;
      try {
        window.localStorage.setItem(cleStockageTetesDeSerie(editionId), JSON.stringify(suivante));
      } catch {
        // Stockage indisponible (navigation privée) : la liste reste en mémoire.
      }
    },
    [editionId],
  );

  const liste = etat.editionId === editionId ? etat.liste : lire(editionId);
  return [liste, modifier] as const;
}
