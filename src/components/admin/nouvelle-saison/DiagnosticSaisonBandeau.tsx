import { Link } from 'react-router-dom';
import type { RefusSaison } from '../../../api/saisonTa';
import { useEtatSaison } from '../../../hooks/useSaisonTa';

/**
 * Refus du garde-fou de confirmation (B3) avec un lien vers l'assistant.
 * Affiche le refus `refus` (corps d'un 409 reçu) s'il est fourni, sinon le
 * diagnostic courant de GET /saison/etat. Rien si la confirmation est autorisée.
 */
export default function DiagnosticSaisonBandeau({
  editionId,
  token,
  refus,
}: {
  editionId: number | undefined;
  token: string | null;
  refus?: RefusSaison | null;
}) {
  const { data: etat } = useEtatSaison(editionId, token);
  const message = refus?.message ?? etat?.refus?.message ?? null;
  if (!message) return null;
  const lien = refus?.lienAssistant ?? '/admin/nouvelle-saison';
  return (
    <div
      role="alert"
      aria-label="Garde-fou de saison"
      className="text-sm text-amber-300 bg-amber-950/30 border border-amber-800 rounded-lg px-3 py-2 flex flex-col gap-1"
    >
      <p>{message}</p>
      <Link to={lien} className="text-emerald-400 hover:text-emerald-300 underline self-start">
        Préparer la nouvelle saison →
      </Link>
    </div>
  );
}
