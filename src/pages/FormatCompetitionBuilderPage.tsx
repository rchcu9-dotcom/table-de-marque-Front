import { Link, useSearchParams } from 'react-router-dom';
import { useInscriptionSession } from '../hooks/useInscriptionSession';
import { useEditionEnPreparation } from '../hooks/useEditionEnPreparation';
import {
  useFormatGraphe,
  useCreerPhase,
  useModifierPhase,
  useSupprimerPhase,
  useCreerGroupe,
  useModifierGroupe,
  useSupprimerGroupe,
  useAjouterPlaceAlias,
  useSupprimerPlace,
  useDefinirLien,
  useMarquerElimine,
  useReinitialiserLien,
  useGenererPreset,
  useAssocierPhaseJour,
  useDissocierPhaseJour,
  useModifierToursPhaseJour,
} from '../hooks/useFormatGraphe';
import { useEditionJours } from '../hooks/useEditionJours';
import PhaseJoursPanel from '../components/format/PhaseJoursPanel';
import { useAffecterEquipePlace, useEquipesCandidates } from '../hooks/useTiragePoules';
import FormatGrapheCanvas from '../components/format/FormatGrapheCanvas';
import Spinner from '../components/ds/Spinner';
import BandeauVerrou from '../components/admin/BandeauVerrou';
import { useConflitVerrou } from '../hooks/useConflitVerrou';
import { formuleSportiveModifiable, MESSAGE_FORMULE_FIGEE } from '../utils/editionRegles';
import Breadcrumbs from '../components/navigation/Breadcrumbs';
import {
  ACCUEIL_CRUMB,
  ADMIN_CRUMB,
  PARAMETRES_SPORTIFS_CRUMB,
} from '../components/navigation/breadcrumbItems';
import type { GenererPresetPayload } from '../api/formatGraphe';

export default function FormatCompetitionBuilderPage() {
  const { role, token, edition, isLoading: sessionLoading } = useInscriptionSession();
  const { data: editionEnPreparation } = useEditionEnPreparation(token);
  const [searchParams] = useSearchParams();
  // ?edition=demarree : même convention que ParametresSportifsPage — consultation en
  // lecture seule de l'édition démarrée, atteinte depuis le lien "Constructeur graphique"
  // de FormatCompetitionForm quand ParametresSportifsPage est lui-même en lecture seule.
  const consultationEditionDemarree = searchParams.get('edition') === 'demarree';
  const editionCible = consultationEditionDemarree
    ? edition
    : (editionEnPreparation ?? edition);
  const editionId = editionCible?.id;
  // Formule sportive figée au lancement du tournoi (règle appliquée aussi côté back, 409).
  const formuleFigee = !!editionCible && !formuleSportiveModifiable(editionCible.etape, editionCible.affichagePlanningPublic === true);
  const readOnly = consultationEditionDemarree || formuleFigee;

  const {
    data: graphe,
    isLoading: grapheLoading,
    isError: grapheError,
    refetch,
  } = useFormatGraphe(editionId, token);

  const mutationOpts = { editionId: editionId ?? 0, token: token ?? '' };
  const creerPhase = useCreerPhase(mutationOpts.editionId, mutationOpts.token);
  const modifierPhase = useModifierPhase(mutationOpts.editionId, mutationOpts.token);
  const supprimerPhase = useSupprimerPhase(mutationOpts.editionId, mutationOpts.token);
  const creerGroupe = useCreerGroupe(mutationOpts.editionId, mutationOpts.token);
  const modifierGroupe = useModifierGroupe(mutationOpts.editionId, mutationOpts.token);
  const supprimerGroupe = useSupprimerGroupe(mutationOpts.editionId, mutationOpts.token);
  const ajouterPlace = useAjouterPlaceAlias(mutationOpts.editionId, mutationOpts.token);
  const supprimerPlace = useSupprimerPlace(mutationOpts.editionId, mutationOpts.token);
  const definirLien = useDefinirLien(mutationOpts.editionId, mutationOpts.token);
  const marquerElimine = useMarquerElimine(mutationOpts.editionId, mutationOpts.token);
  const reinitialiserLien = useReinitialiserLien(mutationOpts.editionId, mutationOpts.token);
  const genererPreset = useGenererPreset(mutationOpts.editionId, mutationOpts.token);
  const affecterEquipe = useAffecterEquipePlace(mutationOpts.editionId, mutationOpts.token);
  const { data: equipesCandidates } = useEquipesCandidates(editionId, token);
  // Jours des phases et tours par jour (spec planning-phase-sur-plusieurs-jours, P11).
  const { data: jours } = useEditionJours(editionId, token);
  const associerPhaseJour = useAssocierPhaseJour(mutationOpts.editionId, mutationOpts.token);
  const dissocierPhaseJour = useDissocierPhaseJour(mutationOpts.editionId, mutationOpts.token);
  const modifierToursPhaseJour = useModifierToursPhaseJour(
    mutationOpts.editionId,
    mutationOpts.token,
  );
  const conflit = useConflitVerrou([
    creerPhase.error,
    modifierPhase.error,
    supprimerPhase.error,
    creerGroupe.error,
    modifierGroupe.error,
    supprimerGroupe.error,
    ajouterPlace.error,
    supprimerPlace.error,
    definirLien.error,
    marquerElimine.error,
    reinitialiserLien.error,
    genererPreset.error,
    affecterEquipe.error,
    associerPhaseJour.error,
    dissocierPhaseJour.error,
    modifierToursPhaseJour.error,
  ]);

  const isLoading =
    creerPhase.isPending ||
    modifierPhase.isPending ||
    supprimerPhase.isPending ||
    creerGroupe.isPending ||
    modifierGroupe.isPending ||
    supprimerGroupe.isPending ||
    ajouterPlace.isPending ||
    supprimerPlace.isPending ||
    definirLien.isPending ||
    marquerElimine.isPending ||
    reinitialiserLien.isPending ||
    genererPreset.isPending ||
    affecterEquipe.isPending ||
    associerPhaseJour.isPending ||
    dissocierPhaseJour.isPending ||
    modifierToursPhaseJour.isPending;
  // Erreur d'affectation hors verrou (équipe déjà placée, place non affectable…).
  const erreurAffectation =
    affecterEquipe.error && affecterEquipe.error !== conflit
      ? affecterEquipe.error instanceof Error
        ? affecterEquipe.error.message
        : "Affectation impossible."
      : null;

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
        Reserve a l'organisateur.
      </div>
    );
  }

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-6 space-y-6">
      <Breadcrumbs
        items={[
          ACCUEIL_CRUMB,
          ADMIN_CRUMB,
          PARAMETRES_SPORTIFS_CRUMB,
          { label: 'Format de competition' },
        ]}
      />
      <div className="flex items-baseline gap-4 flex-wrap">
        <h1 className="text-slate-100 text-xl font-bold">
          Constructeur de format de competition
        </h1>
        <Link
          to={
            consultationEditionDemarree
              ? '/admin/format-competition/tirage?edition=demarree'
              : '/admin/format-competition/tirage'
          }
          className="text-sm text-blue-400 hover:text-blue-300"
        >
          Tirage des poules →
        </Link>
      </div>

      {formuleFigee ? (
        <BandeauVerrou message={MESSAGE_FORMULE_FIGEE} />
      ) : (
        readOnly && (
          <div className="bg-blue-950/40 border border-blue-800 rounded-lg px-4 py-2 text-sm text-blue-300">
            Consultation en lecture seule de l'édition démarrée — référence pour construire
            la nouvelle édition.
          </div>
        )
      )}

      {conflit && !formuleFigee && (
        <p role="alert" className="text-sm text-red-400">
          {conflit.message}
        </p>
      )}

      {erreurAffectation && (
        <p role="alert" className="text-sm text-red-400">
          {erreurAffectation}
        </p>
      )}

      {grapheError ? (
        <div className="flex flex-col items-start gap-3 text-sm">
          <p className="text-red-400">Impossible de charger le graphe de competition.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="bg-slate-800 hover:bg-slate-700 rounded-lg px-4 py-2 text-sm font-semibold text-white transition"
          >
            Reessayer
          </button>
        </div>
      ) : grapheLoading || !graphe ? (
        <div className="flex items-center gap-2 text-slate-300 text-sm">
          <Spinner />
          <span>Chargement…</span>
        </div>
      ) : (
        <>
          {/* Panneau hors du canevas gelé : il gère lui-même la lecture seule (P11). */}
          <PhaseJoursPanel
            graphe={graphe}
            jours={jours ?? []}
            readOnly={readOnly}
            onAssocier={(phaseId, editionJourId) =>
              associerPhaseJour.mutate({ phaseId, editionJourId })
            }
            onDissocier={(phaseId, editionJourId) =>
              dissocierPhaseJour.mutate({ phaseId, editionJourId })
            }
            onModifierTours={(phaseId, editionJourId, nbTours) =>
              modifierToursPhaseJour.mutate({ phaseId, editionJourId, nbTours })
            }
          />
          {/* Lecture seule : gel CSS de tout le canevas plutôt que de propager readOnly à
              travers FormatGrapheCanvas/PhaseColumn (arbre profond, décision Arch — cf.
              track.md) — un canevas figé (pointer-events-none) satisfait "consulter comme
              référence" sans réécrire la logique interactive de tous les niveaux imbriqués. */}
        <div
          className={readOnly ? 'pointer-events-none opacity-75 select-none' : undefined}
          aria-disabled={readOnly || undefined}
        >
          <FormatGrapheCanvas
            graphe={graphe}
            isLoading={isLoading}
            onCreerPhase={(nom) =>
              creerPhase.mutate({ nom, ordre: graphe.phases.length + 1 })
            }
            onModifierPhaseNom={(phaseId, nom) =>
              modifierPhase.mutate({ phaseId, payload: { nom } })
            }
            onSupprimerPhase={(phaseId) => supprimerPhase.mutate(phaseId)}
            onCreerGroupe={(phaseId, nom) =>
              creerGroupe.mutate({ phaseId, payload: { nom } })
            }
            onModifierGroupeNom={(groupeId, nom) =>
              modifierGroupe.mutate({ groupeId, payload: { nom } })
            }
            onModifierGroupeFormule={(groupeId, formule) =>
              modifierGroupe.mutate({ groupeId, payload: { formule } })
            }
            onSupprimerGroupe={(groupeId) => supprimerGroupe.mutate(groupeId)}
            onAjouterPlace={(groupeId) => {
              const label = window.prompt('Nom du participant (ex : Equipe A)');
              if (label) {
                ajouterPlace.mutate({ groupeId, aliasLabel: label });
              }
            }}
            onSupprimerPlace={(placeId) => supprimerPlace.mutate(placeId)}
            onDefinirLien={(groupeSourceId, rangSource, groupeCibleId) =>
              definirLien.mutate({ groupeSourceId, rangSource, groupeCibleId })
            }
            onEliminer={(groupeSourceId, rangSource) =>
              marquerElimine.mutate({ groupeSourceId, rangSource })
            }
            onReinitialiserLien={(groupeSourceId, rangSource) =>
              reinitialiserLien.mutate({ groupeSourceId, rangSource })
            }
            onGenererPreset={(payload: GenererPresetPayload) =>
              genererPreset.mutate(payload)
            }
            equipesCandidates={equipesCandidates ?? []}
            onAffecterEquipe={(placeId, payload) =>
              affecterEquipe.mutate({ placeId, payload })
            }
            affectationDesactivee={readOnly}
          />
        </div>
        </>
      )}
    </div>
  );
}
