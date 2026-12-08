import React from "react";
import { repartirOnglets } from "../utils/navigation";

/**
 * Menu « priority+ » (spec ux-nav-onglets-debordement-vers-plus, R2, Arch D2-D3).
 *
 * Les largeurs viennent d'une rangée fantôme (portail dans `document.body`, `position: fixed`,
 * invisible) qui rend les mêmes boutons : enfants `[data-onglet-id]` et `[data-onglet-plus]`.
 * La largeur disponible est la largeur intérieure de `containerRef`, qui ne dépend pas de
 * son contenu (`flex-1 min-w-0`). Recalcul au redimensionnement (ResizeObserver), au
 * changement de liste et au chargement des polices.
 *
 * Avant la première mesure (ou sans ResizeObserver / mise en page, ex. jsdom) : tout est
 * visible ; le conteneur est `overflow-hidden`, jamais de défilement.
 */
type Mesures = { largeurs: Record<string, number>; largeurPlus: number; disponible: number };

function largeurInterieure(el: HTMLElement): number {
  const style = window.getComputedStyle(el);
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return el.clientWidth - padding;
}

export function useOverflowSplit<T extends { id: string }>(
  items: T[],
  containerRef: React.RefObject<HTMLElement | null>,
  options: { secondaires: number; gap?: number },
): {
  visibles: T[];
  debordants: T[];
  plus: boolean;
  mesureRef: React.RefCallback<HTMLElement>;
} {
  const { secondaires, gap = 4 } = options;
  const [mesureEl, setMesureEl] = React.useState<HTMLElement | null>(null);
  const [mesures, setMesures] = React.useState<Mesures | null>(null);
  const mesureRef = React.useCallback((el: HTMLElement | null) => setMesureEl(el), []);
  const cle = items.map((i) => i.id).join("|");

  const mesurer = React.useCallback(() => {
    const conteneur = containerRef.current;
    if (!conteneur || !mesureEl) return;
    const largeurs: Record<string, number> = {};
    mesureEl.querySelectorAll<HTMLElement>("[data-onglet-id]").forEach((el) => {
      largeurs[el.dataset.ongletId ?? ""] = el.getBoundingClientRect().width;
    });
    const plus = mesureEl.querySelector<HTMLElement>("[data-onglet-plus]");
    const suivant: Mesures = {
      largeurs,
      largeurPlus: plus ? plus.getBoundingClientRect().width : 0,
      disponible: largeurInterieure(conteneur),
    };
    setMesures((prec) =>
      prec &&
      prec.disponible === suivant.disponible &&
      prec.largeurPlus === suivant.largeurPlus &&
      JSON.stringify(prec.largeurs) === JSON.stringify(suivant.largeurs)
        ? prec
        : suivant,
    );
  }, [containerRef, mesureEl]);

  React.useLayoutEffect(() => {
    mesurer();
  }, [mesurer, cle]);

  React.useEffect(() => {
    const conteneur = containerRef.current;
    let actif = true;
    const relancer = () => {
      if (actif) mesurer();
    };
    let observateur: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observateur = new ResizeObserver(relancer);
      if (conteneur) observateur.observe(conteneur);
      if (mesureEl) observateur.observe(mesureEl);
    } else {
      window.addEventListener("resize", relancer);
    }
    const polices = typeof document !== "undefined" ? document.fonts : undefined;
    polices?.ready?.then(relancer).catch(() => undefined);
    return () => {
      actif = false;
      observateur?.disconnect();
      window.removeEventListener("resize", relancer);
    };
  }, [containerRef, mesureEl, mesurer]);

  return React.useMemo(() => {
    const largeurs = mesures ? items.map((i) => mesures.largeurs[i.id]) : [];
    const mesure =
      mesures !== null && mesures.disponible > 0 && largeurs.every((l) => typeof l === "number" && l > 0);
    if (!mesure) {
      return { visibles: items, debordants: [], plus: secondaires > 0, mesureRef };
    }
    const { nbVisibles, plus } = repartirOnglets({
      largeurs,
      disponible: mesures.disponible,
      largeurPlus: mesures.largeurPlus,
      gap,
      secondaires,
    });
    return { visibles: items.slice(0, nbVisibles), debordants: items.slice(nbVisibles), plus, mesureRef };
  }, [items, mesures, gap, secondaires, mesureRef]);
}
