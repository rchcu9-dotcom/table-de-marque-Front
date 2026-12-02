import { useEffect, useState } from "react";
import type { MatchLiveState } from "../api/tableDeMarque";
import { tempsDeJeuCourant } from "../utils/chrono";

/** Temps de jeu courant (s), rafraîchi chaque seconde quand le chrono est en marche. */
export function useTempsDeJeu(ml: MatchLiveState | null | undefined): number {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const enMarche = !!ml?.chronoEnCours;

  useEffect(() => {
    if (!enMarche) return;
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enMarche]);

  return tempsDeJeuCourant(ml, enMarche ? maintenant : undefined);
}
