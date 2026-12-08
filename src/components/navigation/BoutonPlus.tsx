import React from "react";
import type { TabItem } from "./tabsConfig";
import { CLASSES_ACTIF, CLASSES_INACTIF, CLASSES_ONGLET } from "./ongletClasses";

type Props = {
  variant: "top" | "bottom";
  /** Page courante si elle est dans « Plus » (R3, CA5) : bouton actif + sous-titre. */
  actif: TabItem | null;
  ouvert: boolean;
  onClick?: () => void;
  /** Rendu dans la rangée de mesure. */
  mesure?: boolean;
};

function Hamburger({ petit }: { petit?: boolean }) {
  const barre = `block ${petit ? "w-4" : "w-5"} h-0.5 bg-slate-100`;
  return (
    <span className={`flex shrink-0 flex-col justify-center gap-1 ${petit ? "h-7" : "h-6"}`} aria-hidden="true">
      <span className={barre} />
      <span className={barre} />
      <span className={barre} />
    </span>
  );
}

/**
 * Bouton « Plus » (spec ux-nav-onglets-debordement-vers-plus R3/R4, Arch D5-D6).
 * En haut : « Plus » + sous-titre de la page courante si elle est dans le menu.
 * En bas (64 px) : le libellé court de la page courante remplace « Plus ».
 */
const BoutonPlus = React.forwardRef<HTMLButtonElement, Props>(function BoutonPlus(
  { variant, actif, ouvert, onClick, mesure = false },
  ref,
) {
  const nom = actif ? `Plus, page actuelle : ${actif.label}` : "Plus";
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={nom}
      aria-haspopup={variant === "top" ? "menu" : "dialog"}
      aria-expanded={ouvert}
      data-actif={actif ? "true" : undefined}
      data-testid={mesure ? undefined : variant === "top" ? "nav-plus" : "nav-bas-plus"}
      data-onglet-plus={mesure ? "" : undefined}
      tabIndex={mesure ? -1 : undefined}
      className={`${CLASSES_ONGLET[variant]} ${actif || ouvert ? CLASSES_ACTIF : CLASSES_INACTIF}`}
    >
      <Hamburger petit={variant === "bottom"} />
      {variant === "top" ? (
        <span className="flex flex-col items-start leading-tight">
          <span className="whitespace-nowrap">Plus</span>
          {actif ? (
            <span className="whitespace-nowrap text-[10px] text-slate-300" data-testid={mesure ? undefined : "nav-plus-sous-titre"}>
              {actif.label}
            </span>
          ) : null}
        </span>
      ) : (
        <span
          className="max-w-full truncate text-[10px] leading-none text-slate-200"
          data-testid={actif && !mesure ? "nav-plus-sous-titre" : undefined}
        >
          {actif ? actif.shortLabel : "Plus"}
        </span>
      )}
    </button>
  );
});

export default BoutonPlus;
