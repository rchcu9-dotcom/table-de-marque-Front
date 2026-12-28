import React from "react";
import { createPortal } from "react-dom";
import BlocNotifications from "./BlocNotifications";

/** Largeur du panneau (w-72), pour le garder dans l'écran sur un téléphone. */
export const LARGEUR_MENU_PX = 288;

type Props = {
  id: string;
  equipe: { name: string; logoUrl?: string };
  ancre: { top: number; right: number };
  /** Bouton logo : un clic dessus n'est pas un « clic extérieur ». */
  declencheurRef: React.RefObject<HTMLElement | null>;
  onChanger: () => void;
  onNePlusSuivre: () => void;
  onClose: () => void;
};

const ACTION =
  "min-h-[40px] w-full rounded-lg border border-slate-800 px-4 py-2 text-left text-sm font-semibold text-slate-100 hover:bg-slate-800/70";

/** Menu de l'équipe suivie, ouvert par son logo. Fermeture : choix, clic extérieur, Échap. */
export default function MenuEquipeSuivie({
  id,
  equipe,
  ancre,
  declencheurRef,
  onChanger,
  onNePlusSuivre,
  onClose,
}: Props) {
  const panneauRef = React.useRef<HTMLDivElement | null>(null);

  // Le panneau est en fin de page (portail) : sans cela, le clavier devrait la traverser pour l'atteindre.
  React.useEffect(() => {
    panneauRef.current?.focus({ preventScroll: true });
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (panneauRef.current?.contains(cible)) return;
      if (declencheurRef.current?.contains(cible)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [onClose, declencheurRef]);

  // Portail : l'en-tête a `backdrop-blur`, qui ferait de sa boîte le repère des éléments `fixed`.
  return createPortal(
    <div
      ref={panneauRef}
      id={id}
      role="dialog"
      aria-label={`Équipe suivie : ${equipe.name}`}
      tabIndex={-1}
      data-testid="menu-equipe-suivie"
      className="fixed z-[999] print:hidden w-72 max-h-[80vh] max-w-[calc(100vw-16px)] space-y-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/95 p-3 shadow-lg outline-none backdrop-blur"
      style={{ top: `${ancre.top}px`, right: `${ancre.right}px` }}
    >
      <div className="flex items-center gap-3">
        {equipe.logoUrl ? (
          <img src={equipe.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
        ) : null}
        <span className="min-w-0 break-words text-sm font-semibold text-white">{equipe.name}</span>
      </div>
      <BlocNotifications />
      <div className="flex flex-col gap-2">
        <button type="button" className={ACTION} onClick={onChanger}>
          Changer d'équipe
        </button>
        <button type="button" className={ACTION} onClick={onNePlusSuivre}>
          Ne plus suivre
        </button>
      </div>
    </div>,
    document.body,
  );
}
