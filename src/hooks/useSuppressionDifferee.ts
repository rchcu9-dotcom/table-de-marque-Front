import { useCallback, useEffect, useRef, useState } from "react";

export type Suppression = {
  /** Identifiant stable de l'événement (ex. « but-12 »). */
  cle: string;
  /** Texte du toast (ex. « But de Rennes (12:05) supprimé »). */
  libelle: string;
  /** Appel réel (DELETE), lancé à l'échéance. */
  executer: () => void;
};

export const DELAI_ANNULATION_MS = 8000;

/**
 * Suppression annulable (spec tdm-saisie-ergonomique-et-controles §2.4) : le DELETE part
 * après `delaiMs`, sauf annulation. Au démontage (changement de match, bascule), les
 * suppressions en attente sont exécutées immédiatement : l'intention était de supprimer.
 * Onglet fermé pendant le délai : l'événement reste en base (échec sans perte).
 */
export function useSuppressionDifferee(delaiMs = DELAI_ANNULATION_MS) {
  const [enAttente, setEnAttente] = useState<Suppression[]>([]);
  const minuteurs = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; s: Suppression }>());

  const retirer = useCallback((cle: string) => {
    minuteurs.current.delete(cle);
    setEnAttente((l) => l.filter((x) => x.cle !== cle));
  }, []);

  const programmer = useCallback(
    (s: Suppression) => {
      if (minuteurs.current.has(s.cle)) return;
      const timer = setTimeout(() => {
        retirer(s.cle);
        s.executer();
      }, delaiMs);
      minuteurs.current.set(s.cle, { timer, s });
      setEnAttente((l) => [...l, s]);
    },
    [delaiMs, retirer],
  );

  const annuler = useCallback(
    (cle: string) => {
      const m = minuteurs.current.get(cle);
      if (!m) return;
      clearTimeout(m.timer);
      retirer(cle);
    },
    [retirer],
  );

  useEffect(() => {
    const map = minuteurs.current;
    return () => {
      for (const { timer, s } of map.values()) {
        clearTimeout(timer);
        s.executer();
      }
      map.clear();
    };
  }, []);

  const estEnAttente = useCallback((cle: string) => enAttente.some((s) => s.cle === cle), [enAttente]);

  return { enAttente, programmer, annuler, estEnAttente };
}
