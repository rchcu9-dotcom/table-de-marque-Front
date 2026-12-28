import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  abonner,
  abonnerTick,
  arreter,
  demarrer,
  ecoulerEtat,
  lire,
  reinitialiser,
  type ChronoEtat,
} from "../utils/chrono/chronoStore";

export type UseChrono = {
  etat: ChronoEtat["etat"];
  /** Temps écoulé (défile pendant la course, figé à l'arrêt). */
  ecouleMs: number;
  demarrer: () => void;
  arreter: () => void;
  reinitialiser: () => void;
};

/**
 * Chrono identifié par `cle`, adossé au store de module : il survit au
 * démontage du composant et tourne en parallèle des autres chronos.
 */
export function useChrono(cle: string): UseChrono {
  const etat = useSyncExternalStore(
    abonner,
    () => lire(cle),
    () => lire(cle),
  );
  const [, setTick] = useState(0);

  useEffect(() => {
    if (etat.etat !== "en_cours") return;
    return abonnerTick(() => setTick((n) => (n + 1) % 1_000_000));
  }, [etat.etat]);

  return {
    etat: etat.etat,
    ecouleMs: ecoulerEtat(etat),
    demarrer: useCallback(() => demarrer(cle), [cle]),
    arreter: useCallback(() => arreter(cle), [cle]),
    reinitialiser: useCallback(() => reinitialiser(cle), [cle]),
  };
}
