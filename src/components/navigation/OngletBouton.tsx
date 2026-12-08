import type { TabItem } from "./tabsConfig";
import OngletIcone from "./OngletIcone";
import { CLASSES_ACTIF, CLASSES_INACTIF, CLASSES_ONGLET } from "./ongletClasses";

type Props = {
  item: TabItem;
  variant: "top" | "bottom";
  actif: boolean;
  onClick?: () => void;
  /** Rendu dans la rangée de mesure (portail invisible) : pas de testid, pas de focus. */
  mesure?: boolean;
};

/** Onglet unique, partagé par la barre du haut, la barre du bas et la rangée de mesure. */
export default function OngletBouton({ item, variant, actif, onClick, mesure = false }: Props) {
  const label = variant === "bottom" ? item.shortLabel : item.label;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${CLASSES_ONGLET[variant]} ${actif ? CLASSES_ACTIF : CLASSES_INACTIF}`}
      aria-label={item.label}
      aria-current={actif ? "page" : undefined}
      data-testid={mesure ? undefined : `nav-onglet-${item.id}`}
      data-onglet-id={mesure ? item.id : undefined}
      tabIndex={mesure ? -1 : undefined}
    >
      <OngletIcone item={item} taille={variant} />
      <span
        className={
          variant === "bottom"
            ? "max-w-full truncate text-[10px] leading-none text-slate-200"
            : "whitespace-nowrap"
        }
      >
        {label}
      </span>
    </button>
  );
}
