import { useState } from "react";
import { useParametresChallenge, useUpdateParametresChallenge } from "../../../hooks/useChallengeSaisie";
import { controlerPenalite } from "../../../utils/challengeSaisie/controlesChamp";

type Props = {
  editionId: number;
  token: string;
  onFermer?: () => void;
  /** Rendu en ligne (Paramètres sportifs) plutôt qu'en fenêtre. */
  enLigne?: boolean;
};

/** Pénalités du challenge : porte manquée (glisse) et but encaissé (mitraillette). */
export default function ParametresChallengeDialog({ editionId, token, onFermer, enLigne = false }: Props) {
  const parametres = useParametresChallenge(editionId, token);
  const maj = useUpdateParametresChallenge(editionId, token);
  const [porte, setPorte] = useState<string | null>(null);
  const [but, setBut] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const p = parametres.data;
  const valeurPorte = porte ?? (p ? String(p.penalitePorteS) : "");
  const valeurBut = but ?? (p ? String(p.penaliteButS) : "");
  const modifiable = p?.modifiable ?? false;

  const enregistrer = () => {
    const np = Number(valeurPorte);
    const nb = Number(valeurBut);
    for (const v of [np, nb]) {
      const c = controlerPenalite(v);
      if (!c.ok) {
        setErreur(c.message);
        return;
      }
    }
    setErreur(null);
    maj.mutate(
      { penalitePorteS: np, penaliteButS: nb },
      {
        onSuccess: () => {
          setPorte(null);
          setBut(null);
          onFermer?.();
        },
      },
    );
  };

  const corps = (
    <div data-testid="parametres-challenge" className="space-y-3">
      <h2 className="text-base font-semibold">Pénalités du challenge</h2>
      {parametres.isLoading && <p className="text-sm">Chargement…</p>}
      {parametres.isError && <p className="text-sm text-red-500">Paramètres indisponibles.</p>}
      {p && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <span className="w-56">Glisse & crosse : par porte manquée</span>
            <input
              data-testid="penalite-porte"
              type="number"
              min={0}
              max={30}
              step={1}
              value={valeurPorte}
              disabled={!modifiable}
              onChange={(e) => setPorte(e.target.value)}
              className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-right"
            />
            <span>s</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="w-56">Mitraillette : par but encaissé</span>
            <input
              data-testid="penalite-but"
              type="number"
              min={0}
              max={30}
              step={1}
              value={valeurBut}
              disabled={!modifiable}
              onChange={(e) => setBut(e.target.value)}
              className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-right"
            />
            <span>s</span>
          </label>
          <p className="text-xs text-[var(--tdm-attenue)]">
            Un changement recalcule les résultats déjà saisis et les classements.
          </p>
          {!modifiable && (
            <p className="text-xs text-amber-500">
              Valeurs par défaut : la migration des pénalités n'est pas encore appliquée.
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="parametres-enregistrer"
              disabled={!modifiable || maj.isPending}
              onClick={enregistrer}
              className="rounded bg-emerald-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
            >
              {maj.isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
            {onFermer && (
              <button type="button" onClick={onFermer} className="text-sm underline">
                Fermer
              </button>
            )}
          </div>
          {(erreur || maj.isError) && (
            <p role="alert" className="text-xs text-red-500">
              {erreur ?? (maj.error instanceof Error ? maj.error.message : "Échec de l'enregistrement.")}
            </p>
          )}
        </>
      )}
    </div>
  );

  if (enLigne) return corps;
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="tdm-ecran w-full max-w-md rounded-xl bg-[var(--tdm-surface)] p-4">{corps}</div>
    </div>
  );
}
