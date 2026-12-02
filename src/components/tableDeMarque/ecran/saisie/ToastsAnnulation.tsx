import type { Suppression } from "../../../../hooks/useSuppressionDifferee";
import { DELAI_ANNULATION_MS } from "../../../../hooks/useSuppressionDifferee";

/** Toasts « … supprimé · Annuler » pendant le délai d'annulation (spec §2.4). */
export default function ToastsAnnulation({
  enAttente,
  onAnnuler,
  delaiMs = DELAI_ANNULATION_MS,
}: {
  enAttente: Suppression[];
  onAnnuler: (cle: string) => void;
  delaiMs?: number;
}) {
  if (enAttente.length === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-20 z-[300] flex flex-col items-center gap-2 px-3 pointer-events-none md:bottom-6">
      {enAttente.map((s) => (
        <div
          key={s.cle}
          role="status"
          data-testid={`toast-${s.cle}`}
          className="pointer-events-auto w-full max-w-[min(100%,24rem)] overflow-hidden rounded-lg bg-slate-900 text-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm min-w-0">
            <span className="min-w-0 truncate">{s.libelle}</span>
            <button
              type="button"
              onClick={() => onAnnuler(s.cle)}
              className="shrink-0 font-semibold text-sky-300 underline"
            >
              Annuler
            </button>
          </div>
          <div
            className="tdm-toast-barre h-1 bg-sky-400"
            style={{ ["--tdm-toast-duree" as string]: `${delaiMs}ms` }}
          />
        </div>
      ))}
    </div>
  );
}
