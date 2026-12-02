import { useState } from "react";
import type { EffectifsMatch, ImpactResultat } from "../../../../api/tableDeMarque";
import { useValidation, useValiderResultat } from "../../../../hooks/useValidation";
import type { CibleControle, Controle } from "../../../../utils/controlesSaisie";
import { initialesValides, normaliserInitiales, tabRequis } from "../../../../utils/validation";
import AuditValidation from "./AuditValidation";

type Props = {
  numMatch: number;
  token: string;
  score1: number;
  score2: number;
  effectifs: EffectifsMatch | undefined;
  /** Contrôles du journal calculés au front (feature 3) : seuls les bloquants empêchent la validation. */
  controles: Controle[];
  onAller: (cible: NonNullable<CibleControle>) => void;
  /** Appelé au clic sur « Valider » : l'écran ne bascule pas avant l'affichage de l'impact. */
  onDebut?: () => void;
  onValide?: (impact: ImpactResultat) => void;
  onEchec?: () => void;
};

/**
 * Validation du résultat d'un match TERMINE (spec tdm-validation-resultat-et-impact §2.1) :
 * aucun contrôle bloquant, initiales de l'arbitre (2 à 4 lettres) et, pour un match à
 * élimination à égalité, vainqueur aux tirs au but. Les refus du back (400, 409, 422)
 * sont affichés tels quels.
 */
export default function ValidationPanel({
  numMatch,
  token,
  score1,
  score2,
  effectifs,
  controles,
  onAller,
  onDebut,
  onValide,
  onEchec,
}: Props) {
  const [initiales, setInitiales] = useState("");
  const [vainqueurTab, setVainqueurTab] = useState<number | null>(null);
  const { data: info } = useValidation(numMatch, token, "TERMINE");
  const valider = useValiderResultat(numMatch);

  const bloquantsFront = controles.filter((c) => c.niveau === "bloquant");
  const blocagesBack = info?.blocages ?? [];
  const aBloquants = bloquantsFront.length > 0 || blocagesBack.length > 0;
  const tab = tabRequis(score1, score2, info?.aElimination ?? false);
  const equipes = effectifs ? [effectifs.equipe1, effectifs.equipe2] : [];

  const manque: string[] = [];
  if (aBloquants) manque.push("corriger les contrôles bloquants");
  if (!initialesValides(initiales)) manque.push("saisir les initiales de l'arbitre (2 à 4 lettres)");
  if (tab && vainqueurTab === null) manque.push("désigner le vainqueur aux tirs au but");
  const pret = manque.length === 0 && !!info;

  const envoyer = () => {
    if (!pret) return;
    onDebut?.();
    valider.mutate(
      {
        payload: { initiales: normaliserInitiales(initiales), ...(tab ? { vainqueurTabEquipeId: vainqueurTab } : {}) },
        token,
      },
      { onSuccess: (r) => onValide?.(r.impact), onError: () => onEchec?.() },
    );
  };

  return (
    <section
      aria-label="Validation du résultat"
      data-testid="panneau-validation"
      className="space-y-3 rounded-xl border-2 border-[var(--tdm-accent)] bg-[var(--tdm-surface-2)] p-3 min-w-0"
    >
      <h3 className="text-sm font-semibold">
        Valider le résultat ·{" "}
        <span data-testid="validation-score" className="tabular-nums">
          {effectifs?.equipe1.nom ?? "Équipe 1"} {score1} – {score2} {effectifs?.equipe2.nom ?? "Équipe 2"}
        </span>
      </h3>

      {aBloquants && (
        <div role="alert" data-testid="validation-bloquants" className="space-y-1 text-sm text-red-500">
          <p className="font-semibold">Contrôles bloquants à corriger avant de valider :</p>
          <ul className="space-y-1">
            {bloquantsFront.map((c, i) => (
              <li key={`f-${c.code}-${i}`} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0">{c.message}</span>
                {c.cible && (
                  <button type="button" onClick={() => onAller(c.cible!)} className="underline">
                    Aller à l'événement
                  </button>
                )}
              </li>
            ))}
            {bloquantsFront.length === 0 &&
              blocagesBack.map((b, i) => (
                <li key={`b-${b.code}-${i}`} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0">{b.message}</span>
                  <button type="button" onClick={() => onAller(b.cible)} className="underline">
                    Aller à l'événement
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}

      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[var(--tdm-attenue)]">Initiales de l'arbitre</span>
        <input
          value={initiales}
          maxLength={4}
          autoCapitalize="characters"
          aria-label="Initiales de l'arbitre"
          aria-invalid={initiales !== "" && !initialesValides(initiales)}
          onChange={(e) => setInitiales(e.target.value.toUpperCase())}
          className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 font-mono uppercase text-[var(--tdm-texte)]"
        />
      </label>

      {tab && (
        <div className="space-y-1">
          <p className="text-sm font-semibold">
            Égalité ({score1}–{score2}) dans un match à élimination : vainqueur aux tirs au but
          </p>
          <div role="group" aria-label="Vainqueur aux tirs au but" className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
            {equipes.map((e) => (
              <button
                key={e.equipeId}
                type="button"
                aria-pressed={vainqueurTab === e.equipeId}
                onClick={() => setVainqueurTab(e.equipeId)}
                className={`min-w-0 truncate rounded border px-2 py-2 text-sm font-semibold ${
                  vainqueurTab === e.equipeId
                    ? "border-[var(--tdm-accent)] bg-[var(--tdm-accent)] text-white"
                    : "border-[var(--tdm-bord)]"
                }`}
              >
                {e.nom}
              </button>
            ))}
          </div>
        </div>
      )}

      {!pret && manque.length > 0 && (
        <p data-testid="validation-manque" className="text-xs text-[var(--tdm-attenue)]">
          Pour valider : {manque.join(", ")}.
        </p>
      )}
      {valider.isError && (
        <p role="alert" className="text-sm text-red-500">
          {valider.error instanceof Error ? valider.error.message : "Échec de la validation."}
        </p>
      )}

      <button
        type="button"
        onClick={envoyer}
        disabled={!pret || valider.isPending}
        className="w-full rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
      >
        {valider.isPending ? "Validation…" : "Valider le résultat"}
      </button>

      {info && info.audit.length > 0 && <AuditValidation audit={info.audit} />}
    </section>
  );
}
