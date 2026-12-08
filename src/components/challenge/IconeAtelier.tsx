import vitesseIcon from "../../assets/icons/nav/vitesse.png";
import tirIcon from "../../assets/icons/nav/tir.png";
import agiliteIcon from "../../assets/icons/nav/agilite.png";

/**
 * Icône d'atelier du challenge (spec ux-etats-vides-et-microcopie, R5) : importée dans le
 * bundle Vite, décorative (le libellé voisin porte le sens).
 */
export type AtelierIcone = "vitesse" | "tir" | "agilite";

const ICONES: Record<AtelierIcone, string> = {
  vitesse: vitesseIcon,
  tir: tirIcon,
  agilite: agiliteIcon,
};

export default function IconeAtelier({ atelier, className }: { atelier: AtelierIcone; className?: string }) {
  return (
    <img
      src={ICONES[atelier]}
      alt=""
      aria-hidden="true"
      data-testid={`icone-atelier-${atelier}`}
      className={className ?? "h-5 w-5 object-contain"}
    />
  );
}
