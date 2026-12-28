import { useEffect, useState } from "react";
import { useAnnulerSaisie } from "../../../../hooks/useChallengeSaisie";

/** Délai affiché (le back tolère jusqu'à 15 s pour la latence réseau). */
export const DELAI_ANNULATION_MS = 8_000;

export type DerniereSaisie = { saisieId: number; libelle: string; a: number };

type Props = {
  saisie: DerniereSaisie | null;
  token: string;
  onFermer: () => void;
};

/** « Enregistré : … — Annuler » pendant 8 s après chaque saisie. */
export default function BandeauAnnulation({ saisie, token, onFermer }: Props) {
  const annuler = useAnnulerSaisie(token);
  const [maintenant, setMaintenant] = useState(() => Date.now());

  useEffect(() => {
    if (!saisie) return;
    annuler.reset();
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- réinitialisé à chaque nouvelle saisie
  }, [saisie?.saisieId]);

  const restantMs = saisie ? saisie.a + DELAI_ANNULATION_MS - maintenant : 0;
  useEffect(() => {
    if (saisie && restantMs <= 0 && !annuler.isPending && !annuler.isError) onFermer();
  }, [saisie, restantMs, annuler.isPending, annuler.isError, onFermer]);

  if (!saisie) return null;
  return (
    <div
      role="status"
      data-testid="bandeau-annulation"
      className="flex flex-wrap items-center gap-3 rounded-lg bg-emerald-600/15 px-3 py-2 text-sm"
    >
      <span className="min-w-0 flex-1 truncate">Enregistré : {saisie.libelle}</span>
      {annuler.isError ? (
        <span role="alert" className="text-xs text-red-500">
          {annuler.error instanceof Error ? annuler.error.message : "Annulation impossible."}
        </span>
      ) : (
        <button
          type="button"
          data-testid="bandeau-annuler"
          disabled={annuler.isPending || restantMs <= 0}
          onClick={() => annuler.mutate(saisie.saisieId, { onSuccess: onFermer })}
          className="rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs font-semibold disabled:opacity-50"
        >
          Annuler ({Math.max(0, Math.ceil(restantMs / 1000))} s)
        </button>
      )}
      {annuler.isError && (
        <button type="button" onClick={onFermer} className="text-xs underline">
          Fermer
        </button>
      )}
    </div>
  );
}
