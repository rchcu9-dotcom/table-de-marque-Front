import type {
  SimulationResult,
  SuggestionCorrection,
  ViolationPlanning,
} from "../../api/planning";
import { useSuggestionsCorrection } from "../../hooks/useSuggestionsCorrection";
import {
  MESSAGE_SANS_SUGGESTION,
  TYPES_AVEC_SUGGESTIONS,
  equipeAReplacer,
  messageEvolution,
} from "../../utils/ajustementPlanning";

type Props = {
  simulation: SimulationResult;
  violation: ViolationPlanning;
  editionId: number;
  token: string;
  enCours: boolean;
  onAppliquer: (s: SuggestionCorrection) => void;
  onReplacer: (equipeRef: string, jour: number) => void;
};

/**
 * Détail d'une violation dans le panneau d'ajustement (spec
 * planning-violations-5, K12) : suggestions de correction calculées par le
 * back, applicables en un clic, et replacement automatique des activités de
 * l'équipe concernée.
 */
export default function PlanningSuggestionsCorrection({
  simulation,
  violation,
  editionId,
  token,
  enCours,
  onAppliquer,
  onReplacer,
}: Props) {
  const avecSuggestions = TYPES_AVEC_SUGGESTIONS.includes(violation.type);
  const suggestions = useSuggestionsCorrection(editionId, simulation.id, violation, token);
  const equipe = equipeAReplacer(violation, simulation);

  if (!avecSuggestions && !equipe) return null;

  return (
    <div className="space-y-2 border-t border-slate-700 pt-2">
      {avecSuggestions && (
        <section aria-label="Suggestions de correction" className="space-y-1">
          <p className="text-xs font-semibold text-slate-300">Suggestions de correction</p>
          {suggestions.isPending ? (
            <p className="text-xs text-slate-400">Recherche de corrections…</p>
          ) : suggestions.isError ? (
            <p className="text-xs text-slate-400">
              Suggestions indisponibles : ajuster à la main.
            </p>
          ) : suggestions.data.length === 0 ? (
            <p className="text-xs text-slate-400" data-testid="sans-suggestion">
              {MESSAGE_SANS_SUGGESTION}
            </p>
          ) : (
            <ul className="space-y-1">
              {suggestions.data.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-xs">
                  <span>
                    {s.libelle}
                    <span className="ml-2 text-slate-400">
                      {messageEvolution({
                        avant: s.delta.avant,
                        apres: s.delta.apres,
                        delta: s.delta.apres - s.delta.avant,
                        parType: [],
                      })}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Appliquer : ${s.libelle}`}
                    disabled={enCours}
                    onClick={() => onAppliquer(s)}
                    className="shrink-0 px-2 py-0.5 rounded bg-blue-700 border border-blue-500 text-white disabled:opacity-50"
                  >
                    Appliquer
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {equipe && (
        <button
          type="button"
          disabled={enCours}
          onClick={() => onReplacer(equipe.ref, equipe.jour)}
          className="px-3 py-0.5 rounded border border-slate-600 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          Replacer les activités de {equipe.nom}
        </button>
      )}
    </div>
  );
}
