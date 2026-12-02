import { useState } from "react";
import type { RouvrirResultatReponse } from "../../../../api/tableDeMarque";
import { ServerError } from "../../../../api/errors";
import { useRouvrirResultat } from "../../../../hooks/useValidation";
import { MOTIF_MIN, motifValide } from "../../../../utils/validation";

type Props = {
  numMatch: number;
  token: string;
  onFerme: () => void;
  onRouvert: (r: RouvrirResultatReponse) => void;
};

/**
 * Réouverture pour correction (spec §2.4) : motif obligatoire (5 caractères au moins).
 * 409 « résultat utilisé » : un match dépendant a commencé, la correction passe par
 * l'administration (organisateur).
 */
export default function RouvrirDialog({ numMatch, token, onFerme, onRouvert }: Props) {
  const [motif, setMotif] = useState("");
  const rouvrir = useRouvrirResultat(numMatch);
  const valide = motifValide(motif);
  // 409 RESULTAT_UTILISE (un match dépendant a commencé) ; un autre 409 (état) n'invite pas à l'admin.
  const refusUtilise =
    rouvrir.error instanceof ServerError && rouvrir.error.status === 409 && /déjà commencé/.test(rouvrir.error.message);

  const envoyer = () => {
    if (!valide) return;
    rouvrir.mutate({ motif: motif.trim(), token }, { onSuccess: onRouvert });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`rouvrir-titre-${numMatch}`}
      data-testid={`rouvrir-dialog-${numMatch}`}
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 px-3"
    >
      <div className="w-full max-w-[min(100%,28rem)] space-y-3 rounded-xl bg-[var(--tdm-surface)] p-4 text-[var(--tdm-texte)] shadow-lg">
        <h2 id={`rouvrir-titre-${numMatch}`} className="text-base font-semibold">
          Rouvrir le N°{numMatch} pour correction
        </h2>
        <p className="text-sm text-[var(--tdm-attenue)]">
          Le résultat est retiré du classement et les places qui en dépendent repassent en attente.
        </p>
        <label className="block space-y-1 text-sm">
          <span>Motif (obligatoire)</span>
          <textarea
            value={motif}
            maxLength={500}
            rows={3}
            aria-label="Motif de la réouverture"
            onChange={(e) => setMotif(e.target.value)}
            className="w-full rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface-2)] px-2 py-1"
          />
          <span className="text-xs text-[var(--tdm-attenue)]">
            {motif.trim().length} / {MOTIF_MIN} caractères minimum
          </span>
        </label>

        {rouvrir.isError && (
          <div role="alert" className="space-y-1 text-sm text-red-500">
            <p>{rouvrir.error instanceof Error ? rouvrir.error.message : "Échec de la réouverture."}</p>
            {refusUtilise && <p className="font-semibold">Correction depuis l'administration (organisateur).</p>}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onFerme} className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2">
            Annuler
          </button>
          <button
            type="button"
            onClick={envoyer}
            disabled={!valide || rouvrir.isPending}
            className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            Rouvrir pour correction
          </button>
        </div>
      </div>
    </div>
  );
}
