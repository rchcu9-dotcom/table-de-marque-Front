import type { TabItem } from "./tabsConfig";

type Props = {
  item: Pick<TabItem, "iconUrl">;
  taille: "top" | "bottom" | "menu";
};

const TAILLES: Record<Props["taille"], string> = {
  top: "h-6 w-6",
  bottom: "h-7 w-7",
  menu: "h-7 w-7 bg-slate-900",
};

/**
 * Icône d'onglet (spec ux-nav-onglets-debordement-vers-plus R6) : toujours une image, plus de
 * repli « 2 lettres ». Les icônes ont une marge interne : elles sont agrandies à 140 %, en image
 * de fond plutôt qu'en `transform` sur un `<img>` — un `<img>` agrandi dépassait de sa boîte
 * (`scrollWidth` 29 pour 24 px), ce que CA1 interdit dans la `header`. Décorative (le bouton
 * porte le nom de l'onglet).
 */
export default function OngletIcone({ item, taille }: Props) {
  return (
    <span
      aria-hidden="true"
      data-testid="onglet-icone"
      className={`block shrink-0 rounded-md bg-center bg-no-repeat ${TAILLES[taille]}`}
      style={{ backgroundImage: `url("${item.iconUrl}")`, backgroundSize: "140%" }}
    />
  );
}
