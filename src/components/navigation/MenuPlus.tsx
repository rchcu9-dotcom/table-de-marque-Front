import React from "react";
import { createPortal } from "react-dom";
import type { TabItem } from "./tabsConfig";
import OngletIcone from "./OngletIcone";
import { estOngletActif } from "../../utils/navigation";

type Props = {
  /** Onglets principaux qui ne tiennent pas dans la barre, dans l'ordre (R3 : en tête). */
  debordants: TabItem[];
  /** Entrées toujours dans « Plus » (Arch D1). */
  secondaires: TabItem[];
  pathname: string;
  presentation: "menu" | "feuille";
  /** Menu : position sous le bouton, aligné sur son bord droit. */
  ancre?: { top: number; right: number };
  /** Bouton qui ouvre le menu : un clic dessus n'est pas un « clic extérieur ». */
  declencheurRef?: React.RefObject<HTMLElement | null>;
  onSelect: (path: string) => void;
  onClose: () => void;
};

/**
 * Contenu de « Plus » (spec ux-nav-onglets-debordement-vers-plus R3/R4, Arch D5) :
 * menu déroulant en haut (≥ md), feuille en bas d'écran en mobile.
 * Fermeture : choix d'une entrée, clic extérieur, Échap.
 */
export default function MenuPlus({
  debordants,
  secondaires,
  pathname,
  presentation,
  ancre,
  declencheurRef,
  onSelect,
  onClose,
}: Props) {
  const panneauRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (panneauRef.current?.contains(cible)) return;
      if (declencheurRef?.current?.contains(cible)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [onClose, declencheurRef]);

  const entree = (tab: TabItem) => {
    const actif = estOngletActif(tab.path, pathname);
    return (
      <button
        key={tab.id}
        type="button"
        role={presentation === "menu" ? "menuitem" : undefined}
        onClick={() => onSelect(tab.path)}
        aria-current={actif ? "page" : undefined}
        data-testid={`menu-plus-item-${tab.id}`}
        className={`flex items-center gap-3 rounded-lg border px-4 py-2 text-left text-sm font-semibold text-slate-100 hover:bg-slate-800/70 ${
          actif ? "border-slate-600 bg-slate-800" : "border-slate-800"
        }`}
      >
        <OngletIcone item={tab} taille="menu" />
        <span>{tab.label}</span>
      </button>
    );
  };

  const liste = (
    <nav
      className="flex flex-col gap-2"
      aria-label="Autres pages"
      role={presentation === "menu" ? "menu" : undefined}
    >
      {debordants.map(entree)}
      {debordants.length > 0 && secondaires.length > 0 ? (
        <hr className="border-slate-800" data-testid="menu-plus-separateur" />
      ) : null}
      {secondaires.map(entree)}
    </nav>
  );

  // Portail : les barres ont `backdrop-blur`, qui ferait de leur boîte le repère des éléments `fixed`.
  if (presentation === "feuille") {
    return createPortal(
      <div className="fixed inset-0 z-[1000] md:hidden print:hidden">
        <div className="absolute inset-0 bg-slate-950/60" aria-hidden="true" data-testid="feuille-plus-fond" />
        <div
          ref={panneauRef}
          role="dialog"
          aria-modal="true"
          aria-label="Plus"
          data-testid="feuille-plus"
          className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-slate-800 bg-slate-950/95 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl backdrop-blur"
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-700" aria-hidden="true" />
          {liste}
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={panneauRef}
      data-testid="menu-plus"
      className="fixed z-[999] print:hidden w-64 max-w-[95vw] max-h-[70vh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/95 p-3 shadow-lg backdrop-blur"
      style={{ top: `${ancre?.top ?? 64}px`, right: `${ancre?.right ?? 12}px` }}
    >
      {liste}
    </div>,
    document.body,
  );
}
