import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { FiltresMatchs } from "../utils/filtresMatchs";

/**
 * Filtres de `/matches` dans l'URL (`?q=&jour=&groupe=&equipe=`), spec
 * ux-liste-matchs-mobile Arch D4 : ils survivent au retour depuis une fiche match,
 * au F5 et au partage de lien. Écritures en `replace` (une frappe ne doit pas
 * empiler une entrée d'historique), comme `useListControls`.
 *
 * `initial` (prop historique `searchQuery` de `MatchListPage`) ne sert que si
 * l'URL ne porte pas le paramètre ; effacer la recherche écrit alors `q=` pour
 * ne pas y retomber.
 */
const CLES = ["q", "jour", "groupe", "equipe"] as const;

export function useFiltresMatchs(initial?: Partial<FiltresMatchs>): {
  filtres: FiltresMatchs;
  modifier: (patch: Partial<FiltresMatchs>) => void;
  reinitialiser: () => void;
} {
  const [searchParams, setSearchParams] = useSearchParams();
  const qInitial = initial?.q ?? "";

  const filtres = useMemo<FiltresMatchs>(
    () => ({
      q: searchParams.has("q") ? (searchParams.get("q") ?? "") : qInitial,
      jour: searchParams.get("jour") || initial?.jour || null,
      groupe: searchParams.get("groupe") || initial?.groupe || null,
      equipe: searchParams.get("equipe") || initial?.equipe || null,
    }),
    [searchParams, qInitial, initial?.jour, initial?.groupe, initial?.equipe],
  );

  const modifier = useCallback(
    (patch: Partial<FiltresMatchs>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const cle of CLES) {
            if (!(cle in patch)) continue;
            const valeur = patch[cle];
            if (valeur) next.set(cle, valeur);
            else if (cle === "q" && qInitial) next.set(cle, "");
            else next.delete(cle);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams, qInitial],
  );

  const reinitialiser = useCallback(
    () => modifier({ q: "", jour: null, groupe: null, equipe: null }),
    [modifier],
  );

  return { filtres, modifier, reinitialiser };
}
