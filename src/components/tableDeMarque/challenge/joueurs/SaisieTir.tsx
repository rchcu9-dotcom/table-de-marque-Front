import { useState } from "react";
import type { FicheJoueur } from "../../../../api/challengeSaisie";
import { useEnregistrerResultatChamp } from "../../../../hooks/useChallengeSaisie";
import { TIR_VALEURS, controlerTirs } from "../../../../utils/challengeSaisie/controlesChamp";

type Props = {
  joueur: FicheJoueur;
  saisieOuverte: boolean;
  token: string;
  onSaisie: (saisieId: number | null, detail: string) => void;
};

/** Atelier 2 · Tir : 3 tirs notés 0, 1, 2 ou 3 points, total affiché. */
export default function SaisieTir({ joueur, saisieOuverte, token, onSaisie }: Props) {
  const mutation = useEnregistrerResultatChamp(token);
  const [tirs, setTirs] = useState<(number | null)[]>(joueur.tir.tirs ?? [null, null, null]);
  const [erreur, setErreur] = useState<string | null>(null);
  const total = tirs.reduce<number>((a, t) => a + (t ?? 0), 0);

  const noter = (i: number, v: number) => {
    setErreur(null);
    mutation.reset();
    setTirs((prev) => prev.map((t, j) => (j === i ? v : t)));
  };

  const enregistrer = () => {
    const controle = controlerTirs(tirs);
    if (!controle.ok) {
      setErreur(controle.message);
      return;
    }
    const valeurs = tirs as [number, number, number];
    mutation.mutate(
      { taJoueurId: joueur.taJoueurId, atelier: "tir", payload: { tirs: valeurs } },
      { onSuccess: (r) => onSaisie(r.saisieId, `${valeurs.join(" + ")} = ${total} pts`) },
    );
  };

  const message = erreur ?? (mutation.isError ? (mutation.error as Error).message : null);

  return (
    <div className="space-y-2" data-testid={`saisie-tir-${joueur.taJoueurId}`}>
      {tirs.map((t, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-12 text-xs text-[var(--tdm-attenue)]">Tir {i + 1}</span>
          {TIR_VALEURS.map((v) => (
            <button
              key={v}
              type="button"
              data-testid={`tir-${i + 1}-${v}`}
              aria-pressed={t === v}
              disabled={!saisieOuverte || mutation.isPending}
              onClick={() => noter(i, v)}
              className={`h-10 w-10 rounded text-lg font-bold disabled:opacity-50 ${
                t === v
                  ? "bg-[var(--tdm-accent,#2563eb)] text-white"
                  : "border border-[var(--tdm-bord)] bg-[var(--tdm-surface)]"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      ))}
      <div className="flex items-center gap-3">
        <span data-testid="tir-total" className="font-mono text-lg font-bold">
          Total : {total} pts
        </span>
        <button
          type="button"
          data-testid="tir-enregistrer"
          onClick={enregistrer}
          disabled={!saisieOuverte || mutation.isPending}
          className="rounded bg-emerald-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
        >
          {mutation.isPending ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      {message && (
        <p role="alert" className="text-xs text-red-500">
          {message}
        </p>
      )}
    </div>
  );
}
