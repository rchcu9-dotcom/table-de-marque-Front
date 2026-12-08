import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

export type MiseEnPageBlocHaut = { topOffset: number; paddingTop: number };

const INITIAL: MiseEnPageBlocHaut = { topOffset: 64, paddingTop: 320 };

/**
 * Mise en page « bloc haut fixe + zone défilante » (spec ux-page-tournoi-5v5-ergonomie
 * R1, Arch A1) : mesure l'en-tête de l'application et le bloc haut, et recalcule à
 * chaque changement de taille réel (ResizeObserver), au redimensionnement de la
 * fenêtre et au chargement des polices. Sans ResizeObserver (jsdom) : resize seul.
 */
export function useHauteurBlocHaut(
  blocRef: RefObject<HTMLElement | null>,
  opts?: { ecart?: number },
): MiseEnPageBlocHaut {
  const ecart = opts?.ecart ?? 8;
  const [layout, setLayout] = useState<MiseEnPageBlocHaut>(INITIAL);

  const recalculer = useCallback(() => {
    const header = document.querySelector("header");
    const hauteurHeader = header ? header.getBoundingClientRect().height : 64;
    const hauteurBloc = blocRef.current ? blocRef.current.getBoundingClientRect().height : 220;
    const topOffset = hauteurHeader + ecart;
    const paddingTop = topOffset + hauteurBloc + ecart;
    // Pas de nouveau rendu pour une variation inférieure au pixel (évite une boucle).
    setLayout((prev) =>
      Math.abs(prev.topOffset - topOffset) < 1 && Math.abs(prev.paddingTop - paddingTop) < 1
        ? prev
        : { topOffset, paddingTop },
    );
  }, [blocRef, ecart]);

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mesure du DOM après rendu
    recalculer();
    window.addEventListener("resize", recalculer);
    let actif = true;
    document.fonts?.ready.then(() => {
      if (actif) recalculer();
    });
    let observateur: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observateur = new ResizeObserver(() => recalculer());
      const header = document.querySelector("header");
      if (header) observateur.observe(header);
      if (blocRef.current) observateur.observe(blocRef.current);
    }
    return () => {
      actif = false;
      window.removeEventListener("resize", recalculer);
      observateur?.disconnect();
    };
  }, [recalculer, blocRef]);

  return layout;
}
