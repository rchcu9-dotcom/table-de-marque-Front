import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LigneCloture } from '../../api/cloture';
import {
  useDepublierPlanning,
  useEtatCloture,
  useInvalidationCloture,
  usePublierPlanning,
} from '../../hooks/useCloture';
import { useSynchroniserEquipes } from '../../hooks/useSaisonTa';
import { TITRES_CLOTURE, phraseLigne, phrasesPublication } from '../../utils/cloture';
import ConfirmModal from './ConfirmModal';

const LIEN = 'text-xs text-emerald-400 hover:text-emerald-300 underline';
const BOUTON_SECONDAIRE =
  'text-left text-xs text-slate-300 hover:text-white underline disabled:opacity-50 disabled:no-underline';

/**
 * Check-list ordonnée de l'étape « Inscriptions clôturées »
 * (docs/specs/cloture-2-checklist-publication-planning.md §3) : 6 lignes,
 * chacune avec ✓ / !, une phrase d'état et une seule action. L'état vient
 * uniquement de GET /inscription/editions/:id/cloture.
 */
export default function ChecklistCloture({ editionId, token }: { editionId: number; token: string }) {
  const { data: etat, isError, refetch } = useEtatCloture(editionId, token);
  const publier = usePublierPlanning(editionId, token);
  const depublier = useDepublierPlanning(editionId, token);
  const resynchroniser = useSynchroniserEquipes(editionId, token);
  const invaliderCloture = useInvalidationCloture(editionId);
  const [confirmerPublication, setConfirmerPublication] = useState(false);

  if (isError) {
    return (
      <p role="alert" className="text-xs text-red-400">
        Impossible de charger la check-list de clôture.{' '}
        <button type="button" className="underline" onClick={() => void refetch()}>
          Réessayer
        </button>
      </p>
    );
  }
  if (!etat) {
    return <p className="text-xs text-slate-400">Chargement de la check-list…</p>;
  }

  const occupe = publier.isPending || depublier.isPending || resynchroniser.isPending;
  const lignePlanning = etat.lignes.find((l) => l.cle === 'PLANNING_CONFIRME');
  const erreur = publier.error ?? depublier.error ?? resynchroniser.error;

  const action = (ligne: LigneCloture) => {
    switch (ligne.cle) {
      case 'EQUIPES_INSCRITES':
        return (
          <Link to="/inscription" className={LIEN}>
            Gérer les candidatures →
          </Link>
        );
      case 'FORMULE_POULES':
        return (
          <Link to="/admin/parametres-sportifs" className={LIEN}>
            Paramètres sportifs →
          </Link>
        );
      case 'SAISON_ARCHIVEE':
        return ligne.fait ? null : (
          <Link to="/admin/nouvelle-saison" className={LIEN}>
            Archiver la saison précédente →
          </Link>
        );
      case 'EQUIPES_JOUEURS_SITE':
        return ligne.fait ? (
          <button
            type="button"
            className={BOUTON_SECONDAIRE}
            disabled={occupe}
            onClick={() => {
              resynchroniser.reset();
              resynchroniser.mutate(undefined, { onSettled: () => void invaliderCloture() });
            }}
          >
            {resynchroniser.isPending ? 'Resynchronisation…' : 'Resynchroniser'}
          </button>
        ) : (
          <Link to="/admin/nouvelle-saison" className={LIEN}>
            Synchroniser les équipes et les joueurs →
          </Link>
        );
      case 'PLANNING_CONFIRME':
        return (
          <Link to="/admin/planning/simulation" className={LIEN}>
            Ouvrir le simulateur →
          </Link>
        );
      case 'PLANNING_PUBLIE':
        return ligne.fait ? (
          <span className="flex items-center gap-2 text-xs">
            <span className="text-emerald-400">Publié</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className={BOUTON_SECONDAIRE}
              disabled={occupe}
              onClick={() => {
                depublier.reset();
                depublier.mutate();
              }}
            >
              {depublier.isPending ? 'Dépublication…' : 'Dépublier'}
            </button>
          </span>
        ) : (
          <span className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                publier.reset();
                setConfirmerPublication(true);
              }}
              disabled={!etat.publiable || occupe}
              aria-describedby={ligne.motifBlocage ? 'motif-publication' : undefined}
              className="self-start bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-950 transition"
            >
              Publier le planning
            </button>
            {ligne.motifBlocage && (
              <span id="motif-publication" className="text-xs text-slate-500">
                {ligne.motifBlocage}
              </span>
            )}
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <ol aria-label="Check-list de clôture" className="flex flex-col gap-2 text-xs text-slate-300">
        {etat.lignes.map((ligne, index) => {
          const ok = ligne.fait && !ligne.avertissement;
          return (
            <li key={ligne.cle} className="flex gap-2">
              <span aria-hidden="true" className={ok ? 'text-emerald-400' : 'text-amber-400'}>
                {ok ? '✓' : '!'}
              </span>
              <span className="sr-only">{ligne.fait ? 'Fait : ' : 'À faire : '}</span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span>
                  <span className="font-semibold text-white">
                    {index + 1}. {TITRES_CLOTURE[ligne.cle]}
                  </span>{' '}
                  — {phraseLigne(ligne)}
                </span>
                {ligne.cle === 'PLANNING_CONFIRME' && ligne.avertissement && (
                  <span className="text-amber-400">
                    Confirmation forcée avec des équipes fictives.
                  </span>
                )}
                {ligne.cle === 'EQUIPES_INSCRITES' && ligne.avertissement && (
                  <span className="text-amber-400">
                    Des dossiers sont incomplets ou des paiements sont en attente (non bloquant).
                  </span>
                )}
                {action(ligne)}
              </div>
            </li>
          );
        })}
      </ol>

      {erreur && (
        <p role="alert" className="text-xs text-red-400">
          {erreur.message || 'Action impossible.'}
        </p>
      )}

      {confirmerPublication && (
        <ConfirmModal
          title="Publier le planning ?"
          message={
            <ul className="list-disc pl-5 flex flex-col gap-1">
              {phrasesPublication(lignePlanning).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          }
          confirmingLabel="Publication…"
          onClose={() => setConfirmerPublication(false)}
          onConfirm={() =>
            publier.mutate(undefined, { onSettled: () => setConfirmerPublication(false) })
          }
          submitting={publier.isPending}
        />
      )}
    </div>
  );
}
