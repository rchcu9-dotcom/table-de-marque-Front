import { useEffect, useMemo, useReducer, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInscriptionSession } from '../hooks/useInscriptionSession';
import { useEditionEnPreparation } from '../hooks/useEditionEnPreparation';
import { useFormatGraphe } from '../hooks/useFormatGraphe';
import {
  useEnregistrerAffectations,
  useEquipesCandidates,
  useProposerAffectations,
} from '../hooks/useTiragePoules';
import { useConflitVerrou } from '../hooks/useConflitVerrou';
import { useModeTactile } from '../hooks/useModeTactile';
import Spinner from '../components/ds/Spinner';
import BandeauVerrou from '../components/admin/BandeauVerrou';
import Breadcrumbs from '../components/navigation/Breadcrumbs';
import {
  ACCUEIL_CRUMB,
  ADMIN_CRUMB,
  PARAMETRES_SPORTIFS_CRUMB,
} from '../components/navigation/breadcrumbItems';
import { formuleSportiveModifiable, MESSAGE_FORMULE_FIGEE } from '../utils/editionRegles';
import TirageBoard from '../components/format/tirage/TirageBoard';
import TetesDeSerieEditor from '../components/format/tirage/TetesDeSerieEditor';
import { useTetesDeSerie } from '../hooks/useTetesDeSerie';
import {
  estModifie,
  etatDepuisGraphe,
  groupesPhase1 as extraireGroupesPhase1,
  placesAffectablesPhase1,
  tirageReducer,
  versPayload,
} from '../components/format/tirage/tirageReducer';
import type { FormatGraphe, PropositionAffectation } from '../api/formatGraphe';

const GRAPHE_VIDE: FormatGraphe = {
  editionId: 0,
  phases: [],
  groupes: [],
  liens: [],
  modifieManuellement: false,
  genereDepuisPreset: null,
};

function messageErreur(erreur: unknown): string | null {
  if (!erreur) return null;
  return erreur instanceof Error && erreur.message
    ? erreur.message
    : "Erreur lors de l'opération. Réessaie.";
}

/**
 * Écran « Tirage des poules » (spec §2.2) : affectation des vraies équipes
 * aux places ALIAS de la phase 1, en glisser-déposer (menu « Placer dans… »
 * sur mobile), avec une aide à l'équilibrage. Tout se fait sur un brouillon
 * local ; « Enregistrer le tirage » écrit l'ensemble en une fois.
 */
export default function TiragePoulesPage() {
  const { role, token, edition, isLoading: sessionLoading } = useInscriptionSession();
  const { data: editionEnPreparation } = useEditionEnPreparation(token);
  const [searchParams] = useSearchParams();
  const consultationEditionDemarree = searchParams.get('edition') === 'demarree';
  const editionCible = consultationEditionDemarree
    ? edition
    : (editionEnPreparation ?? edition);
  const editionId = editionCible?.id;
  const formuleFigee = !!editionCible && !formuleSportiveModifiable(editionCible.etape, editionCible.affichagePlanningPublic === true);
  const readOnly = consultationEditionDemarree || formuleFigee;

  // Aucune requête pour un autre rôle (les routes format-graphe sont réservées à l'organisateur).
  const tokenOrganisateur = role === 'ORGANISATEUR' ? token : null;
  const grapheQuery = useFormatGraphe(editionId, tokenOrganisateur);
  const candidatesQuery = useEquipesCandidates(editionId, tokenOrganisateur);
  const graphe = grapheQuery.data;
  const candidates = useMemo(() => candidatesQuery.data ?? [], [candidatesQuery.data]);

  const enregistrer = useEnregistrerAffectations(editionId ?? 0, token ?? '');
  const proposer = useProposerAffectations(editionId ?? 0, token ?? '');
  const conflit = useConflitVerrou([enregistrer.error]);
  const mobile = useModeTactile();
  const [tetesDeSerie, setTetesDeSerie] = useTetesDeSerie(editionId);
  const [graine, setGraine] = useState('');
  const [conserver, setConserver] = useState(true);
  const [proposition, setProposition] = useState<PropositionAffectation | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  // Référence = état enregistré ; le brouillon repart de là à chaque rechargement du graphe.
  // Un rechargement à l'identique (retour sur l'onglet) ne doit pas écraser le brouillon :
  // seule une référence réellement différente (enregistrement, formule modifiée) le réinitialise.
  const referenceCalculee = useMemo(() => etatDepuisGraphe(graphe ?? GRAPHE_VIDE), [graphe]);
  const [reference, setReference] = useState(referenceCalculee);
  if (
    referenceCalculee !== reference &&
    (estModifie(referenceCalculee, reference) ||
      JSON.stringify(versPayload(referenceCalculee)) !== JSON.stringify(versPayload(reference)))
  ) {
    setReference(referenceCalculee);
  }
  const [state, dispatch] = useReducer(tirageReducer, reference);
  useEffect(() => {
    dispatch({ type: 'REINITIALISER', etat: reference });
  }, [reference]);

  const groupes = useMemo(() => (graphe ? extraireGroupesPhase1(graphe) : []), [graphe]);
  const nbPlaces = graphe ? placesAffectablesPhase1(graphe).length : 0;
  const modifie = estModifie(state, reference);
  const nbPlacees = [...state.places.values()].filter(Boolean).length;

  // Quitter la page avec un brouillon non enregistré : confirmation du navigateur.
  useEffect(() => {
    if (!modifie || readOnly) return;
    const avertir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [modifie, readOnly]);

  function handleProposer() {
    setEnregistre(false);
    const g = graine.trim() === '' ? undefined : Number(graine);
    proposer.mutate(
      {
        graine: g !== undefined && Number.isInteger(g) && g >= 0 ? g : undefined,
        tetesDeSerie: tetesDeSerie.length > 0 ? tetesDeSerie : undefined,
        conserverAffectationsExistantes: conserver,
      },
      {
        onSuccess: (resultat) => {
          setProposition(resultat);
          setGraine(String(resultat.graine));
          dispatch({ type: 'APPLIQUER_PROPOSITION', proposition: resultat });
        },
      },
    );
  }

  function handleEnregistrer() {
    setEnregistre(false);
    enregistrer.mutate(versPayload(state), {
      onSuccess: () => {
        setEnregistre(true);
        setProposition(null);
      },
    });
  }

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

  const lienFormule = consultationEditionDemarree
    ? '/admin/format-competition?edition=demarree'
    : '/admin/format-competition';
  const erreur = conflit?.message ?? messageErreur(enregistrer.error) ?? messageErreur(proposer.error);
  const occupe = enregistrer.isPending || proposer.isPending;

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-6 space-y-6">
      <Breadcrumbs
        items={[
          ACCUEIL_CRUMB,
          ADMIN_CRUMB,
          PARAMETRES_SPORTIFS_CRUMB,
          { label: 'Formule', path: lienFormule },
          { label: 'Tirage des poules' },
        ]}
      />
      <div className="flex items-baseline gap-4 flex-wrap">
        <h1 className="text-slate-100 text-xl font-bold">Tirage des poules</h1>
        <Link to={lienFormule} className="text-xs text-blue-400 hover:text-blue-300">
          ← Retour à la formule
        </Link>
      </div>

      {formuleFigee ? (
        <BandeauVerrou message={MESSAGE_FORMULE_FIGEE} />
      ) : (
        readOnly && (
          <div className="bg-blue-950/40 border border-blue-800 rounded-lg px-4 py-2 text-sm text-blue-300">
            Consultation en lecture seule de l'édition démarrée.
          </div>
        )
      )}

      {grapheQuery.isError || candidatesQuery.isError ? (
        <div className="flex flex-col items-start gap-3 text-sm">
          <p className="text-red-400">Impossible de charger le tirage des poules.</p>
          <button
            type="button"
            onClick={() => {
              void grapheQuery.refetch();
              void candidatesQuery.refetch();
            }}
            className="bg-slate-800 hover:bg-slate-700 rounded-lg px-4 py-2 text-sm font-semibold text-white transition"
          >
            Réessayer
          </button>
        </div>
      ) : grapheQuery.isLoading || candidatesQuery.isLoading || !graphe ? (
        <div className="flex items-center gap-2 text-slate-300 text-sm">
          <Spinner />
          <span>Chargement…</span>
        </div>
      ) : groupes.length === 0 || nbPlaces === 0 ? (
        <p className="text-slate-400 text-sm">
          La phase 1 n'a aucune place à pourvoir. Construisez d'abord la formule (poules et
          places) dans le <Link to={lienFormule} className="text-blue-400 underline">constructeur</Link>.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <p className="text-sm text-slate-300 mr-auto" data-testid="tirage-compteur">
              {nbPlacees}/{nbPlaces} places pourvues
              {modifie && !readOnly && (
                <span className="ml-2 text-amber-400">· modifications non enregistrées</span>
              )}
              {enregistre && !modifie && (
                <span role="status" className="ml-2 text-emerald-400">
                  · tirage enregistré
                </span>
              )}
            </p>
            {!readOnly && (
              <>
                <label className="flex items-center gap-1 text-xs text-slate-400">
                  Graine
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={graine}
                    placeholder={String(editionId ?? '')}
                    onChange={(e) => setGraine(e.target.value)}
                    className="w-20 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-slate-100"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={conserver}
                    onChange={(e) => setConserver(e.target.checked)}
                  />
                  Garder les places déjà enregistrées
                </label>
                <button
                  type="button"
                  onClick={handleProposer}
                  disabled={occupe}
                  className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white text-sm px-3 py-1.5 rounded-lg transition"
                >
                  {proposer.isPending ? 'Calcul…' : 'Proposer une répartition équilibrée'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'REINITIALISER', etat: reference });
                    setProposition(null);
                  }}
                  disabled={occupe || !modifie}
                  className="text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 rounded-lg transition"
                >
                  Annuler les modifications
                </button>
                <button
                  type="button"
                  onClick={handleEnregistrer}
                  disabled={occupe || !modifie}
                  className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm px-3 py-1.5 rounded-lg transition"
                >
                  {enregistrer.isPending ? 'Enregistrement…' : 'Enregistrer le tirage'}
                </button>
              </>
            )}
          </div>

          {erreur && (
            <p role="alert" className="text-sm text-red-400">
              {erreur}
            </p>
          )}

          {proposition && (
            <div
              role="status"
              data-testid="tirage-proposition"
              className="bg-blue-950/40 border border-blue-800 rounded-lg px-4 py-2 text-sm text-blue-200 space-y-1"
            >
              <p>
                Proposition appliquée au brouillon (graine {proposition.graine}) : vérifiez-la,
                ajustez-la si besoin, puis enregistrez le tirage.
              </p>
              {proposition.avertissements.map((a) => (
                <p key={a} className="text-amber-300">
                  {a}
                </p>
              ))}
            </div>
          )}

          <TirageBoard
            groupesPhase1={groupes}
            candidates={candidates}
            state={state}
            dispatch={readOnly ? () => {} : dispatch}
            tetesDeSerie={tetesDeSerie}
            mobile={mobile}
            disabled={readOnly || occupe}
          />

          <div className="max-w-md">
            <TetesDeSerieEditor
              tetesDeSerie={tetesDeSerie}
              candidates={candidates}
              onChange={setTetesDeSerie}
              disabled={readOnly}
            />
          </div>
        </>
      )}
    </div>
  );
}
