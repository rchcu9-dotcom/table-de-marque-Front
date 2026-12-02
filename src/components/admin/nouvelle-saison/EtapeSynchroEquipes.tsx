import type { BasculeSaison, VolumesEquipes } from '../../../api/saisonTa';
import { useSynchroniserEquipesBascule } from '../../../hooks/useSaisonTa';
import { AIDE_JOUEURS_ULTERIEURS, messageErreurSaison } from './messages';

const LIBELLE_ACTION = { CREEE: 'créée', LIEE: 'liée', MISE_A_JOUR: 'mise à jour' } as const;

export function VolumesEquipesResume({ volumes }: { volumes: VolumesEquipes }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-300">
        {volumes.creees} créée(s), {volumes.liees} liée(s), {volumes.misesAJour} mise(s) à jour,{' '}
        {volumes.supprimees} supprimée(s).
      </p>
      {volumes.joueurs && (
        <p className="text-sm text-slate-300">
          Joueurs : {volumes.joueurs.crees} créé(s), {volumes.joueurs.misAJour} mis à jour,{' '}
          {volumes.joueurs.supprimes} supprimé(s), {volumes.joueurs.conservesAvecPerformances}{' '}
          conservé(s) (performances saisies) — total {volumes.joueurs.total}.
          {volumes.joueurs.postesInconnus > 0 && (
            <span className="block text-xs text-amber-400">
              {volumes.joueurs.postesInconnus} poste(s) inconnu(s) traité(s) comme attaquant.
            </span>
          )}
        </p>
      )}
      {volumes.equipes.length > 0 && (
        <ul aria-label="Équipes synchronisées" className="text-xs text-slate-400 grid sm:grid-cols-2 gap-x-4">
          {volumes.equipes.map((e) => (
            <li key={e.cle}>
              {e.nom} <span className="text-slate-500">— {LIBELLE_ACTION[e.action]} (n° {e.taEquipeId})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Étape 3 (B8, B9) : création / liaison des ta_equipes des équipes placées en
 * phase 1. Rejouable tant que le planning n'est pas confirmé.
 */
export default function EtapeSynchroEquipes({
  bascule,
  token,
}: {
  bascule: BasculeSaison;
  token: string;
}) {
  const synchro = useSynchroniserEquipesBascule(bascule.editionId, token);
  const dejaFaite = bascule.statut === 'EQUIPES_SYNCHRONISEES';

  return (
    <section aria-label="Étape 3 : équipes et joueurs" className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        Crée ou met à jour les fiches des équipes placées dans les poules de la phase 1, et leurs
        joueurs à partir des dossiers d'inscription. Les fiches de la saison sortante qui ne jouent
        pas sont supprimées (elles restent dans le dump).
      </p>
      <p className="text-xs text-slate-400">{AIDE_JOUEURS_ULTERIEURS}</p>
      {bascule.volumesEquipes && <VolumesEquipesResume volumes={bascule.volumesEquipes} />}
      <div>
        <button
          type="button"
          onClick={() => synchro.mutate(bascule.id)}
          disabled={synchro.isPending}
          className={`${
            dejaFaite ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold'
          } disabled:opacity-50 rounded-lg px-4 py-2 text-sm transition`}
        >
          {synchro.isPending
            ? 'Synchronisation…'
            : dejaFaite
              ? 'Resynchroniser les équipes et les joueurs'
              : 'Synchroniser les équipes et les joueurs'}
        </button>
      </div>
      {synchro.error && (
        <p role="alert" className="text-sm text-red-400">
          {messageErreurSaison(synchro.error)}
        </p>
      )}
    </section>
  );
}
