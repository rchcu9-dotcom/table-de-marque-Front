import { useState } from "react";
import type { EquipeEffectifs, MatchPenaliteActive, ReglesMatch } from "../../../../api/tableDeMarque";
import { useAjouterPenalite, useModifierPenalite } from "../../../../hooks/useMatchLive";
import { validerPenalite, type ContexteControle } from "../../../../utils/controlesSaisie";
import { formatDuree, minutesEnSecondes, RACCOURCIS_DUREE } from "../../../../utils/saisie";
import GrilleNumeros from "./GrilleNumeros";
import ChampTempsJeu from "./ChampTempsJeu";
import MessagesControles from "./MessagesControles";
import ChoixEquipe from "./ChoixEquipe";

type Props = {
  numMatch: number;
  token: string;
  equipes: [EquipeEffectifs, EquipeEffectifs];
  equipeIdInitiale: number;
  /** Correction : pénalité existante (l'id est conservé). */
  penalite?: MatchPenaliteActive;
  regles: ReglesMatch;
  ctx: ContexteControle;
  /** Temps pré-rempli (s) ; null : à saisir (chrono en marche à l'ouverture). */
  tempsInitial: number | null;
  /** Temps du chrono figé à l'ouverture, proposé en un appui. */
  tempsFige?: number | null;
  onTermine: () => void;
};

/**
 * Saisie d'une pénalité (spec §2.3) : joueur, type (pré-remplit sa durée par défaut pour
 * l'édition), durée : raccourcis 1, 2, 5, 10 min ou champ libre de 0,5 à 20 min (pas 0,5).
 */
export default function SaisiePenalitePanel({
  numMatch,
  token,
  equipes,
  equipeIdInitiale,
  penalite,
  regles,
  ctx,
  tempsInitial,
  tempsFige = null,
  onTermine,
}: Props) {
  const typeInitial = penalite?.typePenaliteCode ?? regles.typesPenalite[0]?.code ?? "";
  const dureeDuType = (code: string) =>
    regles.typesPenalite.find((t) => t.code === code)?.dureeSecondesDefaut ?? null;

  const [equipeId, setEquipeId] = useState(penalite?.equipeId ?? equipeIdInitiale);
  const [joueurId, setJoueurId] = useState<number | null>(penalite?.joueurId ?? null);
  const [type, setType] = useState(typeInitial);
  const [duree, setDuree] = useState<number | null>(penalite?.dureeSecondes ?? dureeDuType(typeInitial));
  const [libre, setLibre] = useState(() => (duree !== null ? String(duree / 60).replace(".", ",") : ""));
  const [temps, setTemps] = useState<number | null>(penalite?.tempsJeuDebut ?? tempsInitial);
  const ajouter = useAjouterPenalite(numMatch);
  const modifier = useModifierPenalite(numMatch);
  const mutation = penalite ? modifier : ajouter;

  const equipe = equipes.find((e) => e.equipeId === equipeId) ?? equipes[0];

  const choisirDuree = (s: number) => {
    setDuree(s);
    setLibre(String(s / 60).replace(".", ","));
  };

  const choisirType = (code: string) => {
    setType(code);
    const d = dureeDuType(code);
    if (d !== null) choisirDuree(d);
  };

  const saisie =
    joueurId !== null && temps !== null && duree !== null && type
      ? { equipeId, joueurId, typePenaliteCode: type, dureeSecondes: duree, tempsJeuDebut: temps }
      : null;
  const controles = saisie ? validerPenalite(saisie, ctx, penalite?.id) : [];
  const bloque = !saisie || controles.some((c) => c.niveau === "bloquant");

  const enregistrer = () => {
    if (!saisie || bloque) return;
    const vars = { payload: saisie, token };
    if (penalite) modifier.mutate({ ...vars, id: penalite.id }, { onSuccess: onTermine });
    else ajouter.mutate(vars, { onSuccess: onTermine });
  };

  return (
    <section
      aria-label={penalite ? "Correction de la pénalité" : `Pénalité ${equipe.nom}`}
      data-testid="panneau-penalite"
      className="space-y-3 rounded-xl border border-[var(--tdm-bord)] bg-[var(--tdm-surface-2)] p-3 min-w-0"
    >
      <h3 className="text-sm font-semibold">
        {penalite ? "Corriger la pénalité" : "Pénalité"} · {equipe.nom}
      </h3>
      {penalite && (
        <ChoixEquipe
          equipes={equipes}
          equipeId={equipeId}
          onChoix={(id) => {
            setEquipeId(id);
            setJoueurId(null);
          }}
        />
      )}

      <p className="text-xs uppercase tracking-wide text-[var(--tdm-attenue)]">Joueur</p>
      <GrilleNumeros
        equipe={equipe}
        selection={joueurId !== null ? [joueurId] : []}
        onChoix={setJoueurId}
        libelle="Joueur pénalisé"
      />

      <div role="group" aria-label="Type de pénalité" className="flex flex-wrap gap-2">
        {regles.typesPenalite.map((t) => (
          <button
            key={t.code}
            type="button"
            aria-pressed={type === t.code}
            onClick={() => choisirType(t.code)}
            className={`rounded border px-3 py-1 text-sm ${
              type === t.code ? "border-[var(--tdm-accent)] bg-[var(--tdm-accent)] text-white" : "border-[var(--tdm-bord)]"
            }`}
          >
            {t.libelle} ({formatDuree(t.dureeSecondesDefaut)})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Durée" className="flex flex-wrap gap-2">
          {RACCOURCIS_DUREE.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={duree === s}
              onClick={() => choisirDuree(s)}
              className={`rounded border px-3 py-1 text-sm tabular-nums ${
                duree === s ? "border-[var(--tdm-accent)] bg-[var(--tdm-accent)] text-white" : "border-[var(--tdm-bord)]"
              }`}
            >
              {s / 60} min
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-[var(--tdm-attenue)]">Durée libre (min)</span>
          <input
            type="number"
            min={regles.dureePenaliteMin / 60}
            max={regles.dureePenaliteMax / 60}
            step={regles.dureePenalitePas / 60}
            aria-label="Durée libre en minutes"
            value={libre.replace(",", ".")}
            onChange={(e) => {
              setLibre(e.target.value);
              setDuree(minutesEnSecondes(e.target.value));
            }}
            className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 tabular-nums text-[var(--tdm-texte)]"
          />
        </label>
      </div>

      <ChampTempsJeu
        initial={temps}
        fige={tempsFige}
        max={regles.tempsReglementaireSecondes}
        onChange={setTemps}
        libelle="Début de la pénalité"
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
          {penalite ? "Enregistrer la correction" : "Enregistrer"}
        </button>
        <button type="button" onClick={onTermine} className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2">
          Annuler
        </button>
      </div>
    </section>
  );
}
