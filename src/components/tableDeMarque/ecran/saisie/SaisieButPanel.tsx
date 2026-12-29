import { useState } from "react";
import type { EquipeEffectifs, MatchBut } from "../../../../api/tableDeMarque";
import { useAjouterBut, useModifierBut } from "../../../../hooks/useMatchLive";
import { validerBut, type ContexteControle } from "../../../../utils/controlesSaisie";
import GrilleNumeros from "./GrilleNumeros";
import ChampTempsJeu from "./ChampTempsJeu";
import MessagesControles from "./MessagesControles";
import ChoixEquipe from "./ChoixEquipe";

type Props = {
  numMatch: number;
  token: string;
  equipes: [EquipeEffectifs, EquipeEffectifs];
  equipeIdInitiale: number;
  /** Correction : but existant (pré-remplit le panneau, l'id est conservé). */
  but?: MatchBut;
  ctx: ContexteControle;
  /** Temps pré-rempli (s) ; null : à saisir (chrono en marche à l'ouverture). */
  tempsInitial: number | null;
  /** Temps du chrono figé à l'ouverture, proposé en un appui. */
  tempsFige?: number | null;
  onTermine: () => void;
};

/**
 * Saisie d'un but (spec §2.2) : buteur (1 tap), puis 0 à 2 passeurs dans l'ordre, puis
 * « Enregistrer ». Temps obligatoire, voir ChampTempsJeu. Bloquants : envoi impossible ;
 * alertes : affichées, envoi possible.
 */
export default function SaisieButPanel({
  numMatch,
  token,
  equipes,
  equipeIdInitiale,
  but,
  ctx,
  tempsInitial,
  tempsFige = null,
  onTermine,
}: Props) {
  const [equipeId, setEquipeId] = useState(but?.equipeId ?? equipeIdInitiale);
  const [buteurId, setButeurId] = useState<number | null>(but?.buteurId ?? null);
  const [passeurs, setPasseurs] = useState<number[]>(
    [but?.assist1Id, but?.assist2Id].filter((x): x is number => x != null),
  );
  const [temps, setTemps] = useState<number | null>(but?.tempsJeuSecondes ?? tempsInitial);
  const ajouter = useAjouterBut(numMatch);
  const modifier = useModifierBut(numMatch);
  const mutation = but ? modifier : ajouter;

  const equipe = equipes.find((e) => e.equipeId === equipeId) ?? equipes[0];

  const changerEquipe = (id: number) => {
    setEquipeId(id);
    setButeurId(null);
    setPasseurs([]);
  };

  const basculerPasseur = (id: number) =>
    setPasseurs((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 2 ? [...p, id] : p));

  const saisie =
    buteurId !== null && temps !== null
      ? {
          equipeId,
          buteurId,
          assist1Id: passeurs[0] ?? null,
          assist2Id: passeurs[1] ?? null,
          tempsJeuSecondes: temps,
        }
      : null;
  const controles = saisie ? validerBut(saisie, ctx, but?.id) : [];
  const bloque = !saisie || controles.some((c) => c.niveau === "bloquant");

  const enregistrer = () => {
    if (!saisie || bloque) return;
    const vars = { payload: saisie, token };
    if (but) modifier.mutate({ ...vars, id: but.id }, { onSuccess: onTermine });
    else ajouter.mutate(vars, { onSuccess: onTermine });
  };

  return (
    <section
      aria-label={but ? "Correction du but" : `But ${equipe.nom}`}
      data-testid="panneau-but"
      className="space-y-3 rounded-xl border border-[var(--tdm-bord)] bg-[var(--tdm-surface-2)] p-3 min-w-0"
    >
      <h3 className="text-sm font-semibold">
        {but ? "Corriger le but" : "But"} · {equipe.nom}
      </h3>
      {but && <ChoixEquipe equipes={equipes} equipeId={equipeId} onChoix={changerEquipe} />}

      {buteurId === null ? (
        <>
          <p className="text-xs uppercase tracking-wide text-[var(--tdm-attenue)]">Buteur</p>
          <GrilleNumeros equipe={equipe} selection={[]} onChoix={setButeurId} libelle="Buteur" />
        </>
      ) : (
        <>
          <p className="text-sm">
            Buteur :{" "}
            <button
              type="button"
              onClick={() => {
                setButeurId(null);
                setPasseurs([]);
              }}
              className="font-semibold underline"
            >
              n°{equipe.joueurs.find((j) => j.id === buteurId)?.numero ?? "?"} (changer)
            </button>
          </p>
          <p className="text-xs uppercase tracking-wide text-[var(--tdm-attenue)]">
            Passeurs (facultatif, dans l'ordre) : {passeurs.length}/2
          </p>
          <GrilleNumeros
            equipe={equipe}
            selection={passeurs}
            desactives={[buteurId]}
            onChoix={basculerPasseur}
            libelle="Passeurs"
          />
        </>
      )}

      <ChampTempsJeu
        initial={temps}
        fige={tempsFige}
        max={ctx.regles.tempsReglementaireSecondes}
        onChange={setTemps}
      />
      <MessagesControles controles={controles} />
      {mutation.isError && (
        <p role="alert" className="text-sm text-red-500">
          {mutation.error instanceof Error ? mutation.error.message : "Échec de l'enregistrement."}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={enregistrer}
          disabled={bloque || mutation.isPending}
          className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {but ? "Enregistrer la correction" : "Enregistrer"}
        </button>
        <button type="button" onClick={onTermine} className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2">
          Annuler
        </button>
      </div>
    </section>
  );
}
