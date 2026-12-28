import { useState } from "react";
import type { GardienMitraillette } from "../../../../api/challengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import { libelleButs, libelleResultatMitraillette } from "../../../../utils/challengeSaisie/controlesMitraillette";
import CompteurButs from "./CompteurButs";

type Props = {
  gardien: GardienMitraillette;
  suivant: GardienMitraillette | null;
  /** Gardien déjà passé, choisi par « Repasser ». */
  repasse: boolean;
  penaliteButS: number;
  saisieOuverte: boolean;
  enCours: boolean;
  onEnregistrer: (buts: number) => void;
  onAbsent: () => void;
  onFinRepasse: () => void;
};

/**
 * Gardien en piste et ses buts encaissés. Le compteur repart à 0 à chaque
 * gardien : le parent remonte la fiche (`key`) quand le gardien change.
 */
export default function GardienEnPiste({
  gardien,
  suivant,
  repasse,
  penaliteButS,
  saisieOuverte,
  enCours,
  onEnregistrer,
  onAbsent,
  onFinRepasse,
}: Props) {
  const [buts, setButs] = useState(0);
  const bloque = !saisieOuverte || enCours;
  return (
    <section
      data-testid="gardien-en-piste"
      data-gardien={gardien.taJoueurId}
      className="min-w-0 space-y-4 rounded-lg border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs uppercase text-[var(--tdm-attenue)]">{repasse ? "Repasser" : "En piste"}</p>
          <p className="truncate text-lg font-bold">{nomJoueur(gardien)}</p>
          <p className="truncate text-sm text-[var(--tdm-attenue)]">
            {gardien.equipeNom} · Gammes J1 :{" "}
            {gardien.tempsGammesMs === null ? "non saisi" : `${formatSecondes(gardien.tempsGammesMs)} s`}
          </p>
          {repasse && gardien.buts !== null && (
            <p className="text-sm text-amber-500">Résultat remplacé : {libelleButs(gardien.buts)}</p>
          )}
        </div>
        {repasse ? (
          <button
            type="button"
            data-testid="fin-repasse"
            onClick={onFinRepasse}
            className="text-xs text-[var(--tdm-attenue)] underline"
          >
            Retour au gardien en piste
          </button>
        ) : (
          <button
            type="button"
            data-testid="gardien-absent"
            disabled={bloque}
            onClick={onAbsent}
            className="rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs disabled:opacity-50"
          >
            Absent
          </button>
        )}
      </header>
      <div className="space-y-2">
        <p className="text-sm font-semibold">Buts encaissés</p>
        <CompteurButs buts={buts} desactive={bloque} onChanger={setButs} />
        <p data-testid="resultat-mitraillette" className="font-mono text-sm">
          {libelleResultatMitraillette(buts, penaliteButS)}
        </p>
      </div>
      <button
        type="button"
        data-testid="enregistrer-mitraillette"
        disabled={bloque}
        onClick={() => onEnregistrer(buts)}
        className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-40"
      >
        {enCours ? "Enregistrement…" : "Enregistrer"}
      </button>
      {!repasse && suivant && (
        <p data-testid="gardien-suivant" className="text-xs text-[var(--tdm-attenue)]">
          Suivant : {nomJoueur(suivant)} · {suivant.equipeNom}
        </p>
      )}
    </section>
  );
}
