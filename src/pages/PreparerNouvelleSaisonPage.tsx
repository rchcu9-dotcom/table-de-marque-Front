import { Link } from 'react-router-dom';
import { useInscriptionSession } from '../hooks/useInscriptionSession';
import { useEtatSaison, useJournalBascules, useSynchroniserEquipes } from '../hooks/useSaisonTa';
import Spinner from '../components/ds/Spinner';
import Breadcrumbs from '../components/navigation/Breadcrumbs';
import { ACCUEIL_CRUMB, ADMIN_CRUMB } from '../components/navigation/breadcrumbItems';
import BasculeStepper from '../components/admin/nouvelle-saison/BasculeStepper';
import { indexEtapeCourante } from '../components/admin/nouvelle-saison/basculeEtapes';
import EtapeDump from '../components/admin/nouvelle-saison/EtapeDump';
import EtapePurge from '../components/admin/nouvelle-saison/EtapePurge';
import EtapeSynchroEquipes, {
  VolumesEquipesResume,
} from '../components/admin/nouvelle-saison/EtapeSynchroEquipes';
import EtapeConfirmation from '../components/admin/nouvelle-saison/EtapeConfirmation';
import JournalBascules from '../components/admin/nouvelle-saison/JournalBascules';
import {
  AIDE_JOUEURS_ULTERIEURS,
  messageErreurSaison,
} from '../components/admin/nouvelle-saison/messages';

/**
 * Assistant « Préparer la nouvelle saison » (spec planning-confirmation-garde-
 * fou-changement-saison §2.2) : dump, purge, équipes, confirmation. L'étape
 * affichée découle uniquement de l'état serveur (GET /planning/:id/saison/etat).
 */
export default function PreparerNouvelleSaisonPage() {
  const { role, token, edition, isLoading: sessionLoading } = useInscriptionSession();
  const editionId = edition?.id;
  const tokenOrganisateur = role === 'ORGANISATEUR' ? token : null;
  const etatQuery = useEtatSaison(editionId, tokenOrganisateur);
  const journalQuery = useJournalBascules(editionId, tokenOrganisateur);
  const resynchroniser = useSynchroniserEquipes(editionId ?? 0, token ?? '');

  if (sessionLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (role !== 'ORGANISATEUR') {
    return (
      <div className="max-w-lg mx-auto px-4 py-8 text-slate-400 text-sm text-center">
        Réservé à l'organisateur.
      </div>
    );
  }

  const etat = etatQuery.data;
  const bascule = etat?.basculeEnCours && etat.basculeEnCours.editionId === etat.editionId ? etat.basculeEnCours : null;
  const dejaProprietaire = !!etat && !bascule && etat.editionProprietaireId === etat.editionId;
  const index = dejaProprietaire ? 4 : indexEtapeCourante(bascule?.statut ?? null);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <Breadcrumbs items={[ACCUEIL_CRUMB, ADMIN_CRUMB, { label: 'Nouvelle saison' }]} />
      <div className="flex flex-col gap-1">
        <h1 className="text-slate-100 text-xl font-bold">Préparer la nouvelle saison</h1>
        {edition && (
          <p className="text-xs text-slate-400">
            Édition {edition.annee} — {edition.nom}. Les tables du tournoi (matchs, classement, équipes)
            passent de la saison sortante à cette édition.
          </p>
        )}
      </div>

      {etatQuery.isLoading && <Spinner />}
      {etatQuery.isError && (
        <p role="alert" className="text-sm text-red-400">
          Impossible de charger l'état de la saison.
        </p>
      )}

      {etat && token && (
        <>
          <BasculeStepper statut={dejaProprietaire ? 'TERMINEE' : (bascule?.statut ?? null)} />

          {/* Chaque étape garde la même position dans l'arbre d'une étape à la suivante :
              EtapeDump n'est pas remonté quand le dump fait passer à l'étape 2 (sans quoi
              le téléchargement automatique, déclenché à la fin de sa mutation, serait perdu). */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 flex flex-col gap-6">
            {index <= 1 && <EtapeDump etat={etat} bascule={index === 1 ? bascule : null} token={token} />}
            {index === 1 && bascule && <EtapePurge etat={etat} bascule={bascule} token={token} />}
            {(index === 2 || index === 3) && bascule && <EtapeSynchroEquipes bascule={bascule} token={token} />}
            {index === 3 && bascule && <EtapeConfirmation etat={etat} token={token} />}
            {index === 4 && (
              <section aria-label="Bascule terminée" className="flex flex-col gap-3">
                <p className="text-sm text-emerald-400">
                  Les tables du tournoi appartiennent à cette édition.{' '}
                  <Link to="/admin/planning/simulation" className="underline">
                    Simulation de planning →
                  </Link>
                </p>
                <p className="text-xs text-slate-400">
                  Une équipe a changé de poule après la confirmation ? Resynchronisez les fiches équipes ;
                  les matchs en attente de cette équipe sont complétés automatiquement.
                </p>
                <p className="text-xs text-slate-400">{AIDE_JOUEURS_ULTERIEURS}</p>
                <div>
                  <button
                    type="button"
                    onClick={() => resynchroniser.mutate()}
                    disabled={resynchroniser.isPending}
                    className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg px-4 py-2 text-sm text-white transition"
                  >
                    {resynchroniser.isPending ? 'Synchronisation…' : 'Resynchroniser les équipes et les joueurs'}
                  </button>
                </div>
                {resynchroniser.data && (
                  <>
                    <VolumesEquipesResume volumes={resynchroniser.data.volumes} />
                    <p className="text-xs text-slate-400">
                      {resynchroniser.data.nbSlotsResolus} place(s) de match résolue(s).
                    </p>
                  </>
                )}
                {resynchroniser.error && (
                  <p role="alert" className="text-sm text-red-400">
                    {messageErreurSaison(resynchroniser.error)}
                  </p>
                )}
              </section>
            )}
          </div>

          {etat.basculeEnCours && !bascule && (
            <p role="status" className="text-sm text-amber-400">
              {etat.basculeImpossibleRaison}
            </p>
          )}
        </>
      )}

      <section aria-label="Journal" className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Journal des bascules</h2>
        {journalQuery.data && <JournalBascules bascules={journalQuery.data} />}
      </section>
    </div>
  );
}
