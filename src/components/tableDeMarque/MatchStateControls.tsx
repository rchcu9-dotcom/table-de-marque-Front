import {
  useAnnoncerMatch,
  useDemarrerMatch,
  usePauserMatch,
  useTerminerMatch,
} from "../../hooks/useMatchLive";
import type { MatchLiveEtat } from "../../api/tableDeMarque";
import { statutChrono } from "../../utils/statutChrono";

type Props = {
  numMatch: number;
  etat: MatchLiveEtat;
  token: string;
  /**
   * Alerte éventuelle avant « Terminer le match » (ex. chrono arrêté avant 90 % du temps
   * réglementaire) : si un message est renvoyé, une confirmation est demandée.
   */
  avantTerminer?: () => string | null;
};

/**
 * Actions du match. Le bouton du chrono (Démarrer / Pause / Reprendre) porte la couleur du
 * bandeau de statut ; « Reprendre » appelle la même route que « Démarrer ».
 */
export default function MatchStateControls({ numMatch, etat, token, avantTerminer }: Props) {
  const { mutate: annoncer, isPending: pendingAnnoncer } = useAnnoncerMatch(numMatch);
  const { mutate: demarrer, isPending: pendingDemarrer } = useDemarrerMatch(numMatch);
  const { mutate: pauser, isPending: pendingPauser } = usePauserMatch(numMatch);
  const { mutate: terminer, isPending: pendingTerminer } = useTerminerMatch(numMatch);

  if (etat === "TERMINE" || etat === "VALIDE") {
    return (
      <div data-testid="etat-match-fin" className="text-slate-400 text-sm text-center py-2">
        {etat === "TERMINE" ? "Match terminé : valide le résultat ci-dessous." : "Résultat validé."}
      </div>
    );
  }

  const anyPending = pendingAnnoncer || pendingDemarrer || pendingPauser || pendingTerminer;

  const { ton, action } = statutChrono(etat);
  const classeBouton = "px-4 py-2 rounded font-medium text-sm transition disabled:opacity-50";

  const demanderFin = () => {
    const alerte = avantTerminer?.() ?? null;
    if (alerte && !window.confirm(`${alerte}\n\nTerminer le match quand même ?`)) return;
    terminer(token);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {etat === "PLANIFIE" && (
        <button
          type="button"
          onClick={() => annoncer(token)}
          disabled={anyPending}
          className={`${classeBouton} bg-blue-700 text-white hover:bg-blue-600`}
        >
          Lancer l'annonce
        </button>
      )}
      {action && (
        <button
          type="button"
          data-testid="bouton-chrono"
          data-ton={ton}
          onClick={() => (action.id === "pauser" ? pauser(token) : demarrer(token))}
          disabled={anyPending}
          className={`${classeBouton} bg-[var(--tdm-ton-fond)] text-[var(--tdm-ton-texte)] hover:brightness-110`}
        >
          {action.libelle}
        </button>
      )}
      {etat === "EN_PAUSE" && (
        <button
          type="button"
          onClick={demanderFin}
          disabled={anyPending}
          className={`${classeBouton} tdm-bouton-neutre`}
        >
          Terminer le match
        </button>
      )}
    </div>
  );
}
