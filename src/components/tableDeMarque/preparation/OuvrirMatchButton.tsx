import type { MatchLiveEtat } from "../../../api/tableDeMarque";
import { useAnnoncerMatch } from "../../../hooks/useMatchLive";
import { useMatchPreparation } from "../../../hooks/useMatchPreparation";
import { mentionOuvrirMatch } from "../../../utils/preparation";

type Props = {
  numMatch: number;
  etat: MatchLiveEtat;
  token: string;
  /** Appelé une fois le match ouvert (passage en mode « En direct »). */
  onOuvert?: () => void;
};

/**
 * « Ouvrir le match » : passe le match à ANNONCE (transition `annoncer`), chrono
 * à 0. Si le match est déjà ANNONCE (ouvert depuis un autre poste), aucun appel.
 * Jamais bloqué par la préparation : simple mention « Préparation incomplète ».
 */
export default function OuvrirMatchButton({ numMatch, etat, token, onOuvert }: Props) {
  const { data: prep } = useMatchPreparation(numMatch, token);
  const { mutate: annoncer, isPending, isError } = useAnnoncerMatch(numMatch);

  if (etat !== "PLANIFIE" && etat !== "ANNONCE") return null;

  const mention = mentionOuvrirMatch(prep);

  const ouvrir = () => {
    if (etat === "ANNONCE") {
      onOuvert?.();
      return;
    }
    annoncer(token, { onSuccess: () => onOuvert?.() });
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        data-testid={`ouvrir-match-${numMatch}`}
        onClick={ouvrir}
        disabled={isPending}
        className="px-4 py-2 rounded font-medium text-white text-sm bg-blue-700 hover:bg-blue-600 disabled:opacity-50"
      >
        Ouvrir le match
      </button>
      {mention && (
        <span data-testid="preparation-incomplete" className="text-xs text-amber-400">
          {mention}
        </span>
      )}
      {isError && <span className="text-xs text-red-400">Ouverture impossible, réessayer.</span>}
    </div>
  );
}
