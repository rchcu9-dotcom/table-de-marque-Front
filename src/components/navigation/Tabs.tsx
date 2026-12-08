import React from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import type { TabItem } from "./tabsConfig";
import OngletBouton from "./OngletBouton";
import BoutonPlus from "./BoutonPlus";
import MenuPlus from "./MenuPlus";
import { useNavigationItems } from "../../hooks/useNavigationItems";
import { useOverflowSplit } from "../../hooks/useOverflowSplit";
import { estOngletActif, nbOngletsBas } from "../../utils/navigation";

type Props = {
  variant: "top" | "bottom";
};

/**
 * Navigation « priority+ » (spec ux-nav-onglets-debordement-vers-plus) : autant d'onglets que la
 * largeur le permet, le reste en tête de « Plus », jamais de défilement horizontal.
 * - `top` (≥ md) : largeurs mesurées (Arch D2-D3), « Plus » = menu déroulant.
 * - `bottom` (< md) : onglets de 64 px, au plus 5 (Arch D4), « Plus » = feuille en bas d'écran.
 */
export default function Tabs({ variant }: Props) {
  const { principaux, secondaires } = useNavigationItems();
  const location = useLocation();
  const navigate = useNavigate();
  // Le menu est lié à la page où il a été ouvert : il se ferme de lui-même au changement de route.
  const [ouvertSur, setOuvertSur] = React.useState<string | null>(null);
  const ouvert = ouvertSur === location.pathname;
  const fermer = React.useCallback(() => setOuvertSur(null), []);
  const basculer = () => setOuvertSur(ouvert ? null : location.pathname);
  const aller = (path: string) => {
    setOuvertSur(null);
    navigate(path);
  };

  return variant === "top" ? (
    <BarreHaut
      principaux={principaux}
      secondaires={secondaires}
      pathname={location.pathname}
      ouvert={ouvert}
      basculer={basculer}
      fermer={fermer}
      aller={aller}
    />
  ) : (
    <BarreBas
      principaux={principaux}
      secondaires={secondaires}
      pathname={location.pathname}
      ouvert={ouvert}
      basculer={basculer}
      fermer={fermer}
      aller={aller}
    />
  );
}

type BarreProps = {
  principaux: TabItem[];
  secondaires: TabItem[];
  pathname: string;
  ouvert: boolean;
  basculer: () => void;
  fermer: () => void;
  aller: (path: string) => void;
};

const actifParmi = (items: TabItem[], pathname: string) =>
  items.find((i) => estOngletActif(i.path, pathname)) ?? null;

function BarreHaut({ principaux, secondaires, pathname, ouvert, basculer, fermer, aller }: BarreProps) {
  const navRef = React.useRef<HTMLElement | null>(null);
  const boutonRef = React.useRef<HTMLButtonElement | null>(null);
  const [ancre, setAncre] = React.useState<{ top: number; right: number }>({ top: 64, right: 12 });
  const { visibles, debordants, plus, mesureRef } = useOverflowSplit(principaux, navRef, {
    secondaires: secondaires.length,
  });
  const actifPlus = actifParmi([...debordants, ...secondaires], pathname);
  // La réservation de « Plus » se mesure avec le sous-titre le plus long : elle ne varie pas
  // quand la page courante entre dans le menu.
  const plusLong = [...principaux, ...secondaires].reduce<TabItem | null>(
    (max, i) => (!max || i.label.length > max.label.length ? i : max),
    null,
  );

  const ouvrir = () => {
    const rect = boutonRef.current?.getBoundingClientRect();
    if (rect) setAncre({ top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) });
    basculer();
  };

  return (
    <>
      <nav
        ref={navRef}
        data-testid="nav-haut"
        aria-label="Navigation principale"
        className="hidden md:flex min-w-0 flex-1 items-center justify-end gap-1 overflow-hidden px-1 py-2"
      >
        {visibles.map((tab) => (
          <OngletBouton
            key={tab.id}
            item={tab}
            variant="top"
            actif={estOngletActif(tab.path, pathname)}
            onClick={() => aller(tab.path)}
          />
        ))}
        {plus ? <BoutonPlus ref={boutonRef} variant="top" actif={actifPlus} ouvert={ouvert} onClick={ouvrir} /> : null}
      </nav>
      {ouvert && plus ? (
        <MenuPlus
          debordants={debordants}
          secondaires={secondaires}
          pathname={pathname}
          presentation="menu"
          ancre={ancre}
          declencheurRef={boutonRef}
          onSelect={aller}
          onClose={fermer}
        />
      ) : null}
      {typeof document !== "undefined"
        ? createPortal(
            // Arch D3 : rangée de mesure hors de la `header` (un élément `fixed` ne crée pas de
            // débordement de page) ; pas un <nav>, invisible, masquée aux technologies d'assistance.
            <div
              ref={mesureRef}
              aria-hidden="true"
              data-testid="nav-mesure"
              className="pointer-events-none invisible fixed left-0 top-0 flex w-max items-center gap-1 print:hidden"
            >
              {principaux.map((tab) => (
                <OngletBouton key={tab.id} item={tab} variant="top" actif={false} mesure />
              ))}
              <BoutonPlus variant="top" actif={plusLong} ouvert={false} mesure />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function BarreBas({ principaux, secondaires, pathname, ouvert, basculer, fermer, aller }: BarreProps) {
  const navRef = React.useRef<HTMLElement | null>(null);
  const boutonRef = React.useRef<HTMLButtonElement | null>(null);
  const [largeur, setLargeur] = React.useState<number | null>(null);

  React.useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const mesurer = () => {
      const style = window.getComputedStyle(nav);
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const l = nav.clientWidth - padding;
      setLargeur(l > 0 ? l : null);
    };
    mesurer();
    if (typeof ResizeObserver !== "undefined") {
      const observateur = new ResizeObserver(mesurer);
      observateur.observe(nav);
      return () => observateur.disconnect();
    }
    window.addEventListener("resize", mesurer);
    return () => window.removeEventListener("resize", mesurer);
  }, []);

  // Sans mesure (jsdom, premier rendu) : largeur de la fenêtre moins le px-2 du conteneur de LayoutRoot.
  const place = largeur ?? (typeof window !== "undefined" ? window.innerWidth - 16 : 344);
  const { nbVisibles, plus } = nbOngletsBas(place, principaux.length, secondaires.length);
  const visibles = principaux.slice(0, nbVisibles);
  const debordants = principaux.slice(nbVisibles);
  const actifPlus = actifParmi([...debordants, ...secondaires], pathname);

  return (
    <>
      <nav
        ref={navRef}
        data-testid="nav-bas"
        aria-label="Navigation principale"
        // Onglets de 64 px jointifs (pas de gap ni de padding) : N × 64 ≤ largeur, exactement la règle R4.
        className="flex items-center justify-between overflow-hidden py-2"
      >
        {visibles.map((tab) => (
          <OngletBouton
            key={tab.id}
            item={tab}
            variant="bottom"
            actif={estOngletActif(tab.path, pathname)}
            onClick={() => aller(tab.path)}
          />
        ))}
        {plus ? (
          <BoutonPlus ref={boutonRef} variant="bottom" actif={actifPlus} ouvert={ouvert} onClick={basculer} />
        ) : null}
      </nav>
      {ouvert && plus ? (
        <MenuPlus
          debordants={debordants}
          secondaires={secondaires}
          pathname={pathname}
          presentation="feuille"
          declencheurRef={boutonRef}
          onSelect={aller}
          onClose={fermer}
        />
      ) : null}
    </>
  );
}
