import { useQueryClient } from '@tanstack/react-query';
import type { EtatSaisonTa } from '../../../api/saisonTa';
import {
  useConfirmerPlanning,
  usePlanningSimulationState,
  useSimulerPlanning,
} from '../../../hooks/usePlanningSimulation';
import { etatSaisonQueryKey, journalBasculesQueryKey } from '../../../hooks/useSaisonTa';
import { messageErreurSaison } from './messages';

/**
 * Étape 4 (B11) : récapitulatif (diagnostic, simulation relancée) puis
 * confirmation du planning, qui passe désormais le garde-fou et termine la bascule.
 */
export default function EtapeConfirmation({ etat, token }: { etat: EtatSaisonTa; token: string }) {
  const editionId = etat.editionId;
  const queryClient = useQueryClient();
  const { data: simulation } = usePlanningSimulationState(editionId);
  const simuler = useSimulerPlanning(editionId, token);
  const confirmer = useConfirmerPlanning(editionId, token);

  const nbFictives = simulation?.equipes.filter((e) => e.fictive).length ?? 0;
  const nbReelles = (simulation?.equipes.length ?? 0) - nbFictives;
  const nbNonSynchronisees = simulation?.mode.nbNonSynchronisees ?? 0;

  const lancerConfirmation = () =>
    confirmer.mutate(nbFictives > 0, {
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: etatSaisonQueryKey(editionId) }),
          queryClient.invalidateQueries({ queryKey: journalBasculesQueryKey(editionId) }),
        ]),
    });

  return (
    <section aria-label="Étape 4 : confirmation" className="flex flex-col gap-3">
      <ul className="text-sm text-slate-300 flex flex-col gap-1">
        <li>
          Matchs actuellement en base : {etat.statsMatchs?.total ?? 0} (hors saison :{' '}
          {etat.statsMatchs?.horsPlage ?? 0})
        </li>
        <li>
          Garde-fou de confirmation :{' '}
          {etat.confirmationAutorisee ? (
            <span className="text-emerald-400">confirmation autorisée</span>
          ) : (
            <span className="text-amber-400">{etat.refus?.message ?? 'confirmation refusée'}</span>
          )}
        </li>
      </ul>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => simuler.mutate(undefined)}
          disabled={simuler.isPending || confirmer.isPending}
          className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg px-4 py-2 text-sm text-white transition"
        >
          {simuler.isPending ? 'Simulation…' : simulation ? 'Relancer la simulation' : 'Simuler le planning'}
        </button>
      </div>
      {simuler.error && (
        <p role="alert" className="text-sm text-red-400">
          {messageErreurSaison(simuler.error)}
        </p>
      )}

      {simulation && (
        <div aria-label="Récapitulatif de la simulation" className="flex flex-col gap-2 text-sm text-slate-300">
          <p>
            {simulation.matches.length} match(s), {nbReelles} équipe(s) réelle(s), {nbFictives} fictive(s),{' '}
            {nbNonSynchronisees} non synchronisée(s).
          </p>
          {nbNonSynchronisees > 0 && (
            <p className="text-amber-400 text-xs">
              Des équipes n'ont pas de fiche : relancez l'étape 3 avant de confirmer.
            </p>
          )}
          {simulation.violations.length > 0 && (
            <ul aria-label="Violations" className="list-disc pl-5 text-xs text-amber-300">
              {/* Index : deux équipes homonymes peuvent donner deux textes identiques (S6). */}
              {simulation.violations.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
          )}
          <div>
            <button
              type="button"
              onClick={lancerConfirmation}
              disabled={confirmer.isPending || !etat.confirmationAutorisee}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 rounded-lg px-4 py-2 text-sm font-semibold text-slate-950 transition"
            >
              {confirmer.isPending
                ? 'Confirmation…'
                : nbFictives > 0
                  ? 'Confirmer malgré les équipes fictives'
                  : 'Confirmer le planning'}
            </button>
          </div>
        </div>
      )}

      {confirmer.isSuccess && (
        <p className="text-emerald-400 text-sm">
          Planning confirmé : {confirmer.data.nbMatchsCrees} match(s), {confirmer.data.nbActivitesCrees}{' '}
          activité(s). La bascule de saison est terminée.
        </p>
      )}
      {confirmer.error && (
        <p role="alert" className="text-sm text-red-400">
          {messageErreurSaison(confirmer.error)}
        </p>
      )}
    </section>
  );
}
