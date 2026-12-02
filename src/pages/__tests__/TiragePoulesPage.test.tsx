import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import TiragePoulesPage from '../TiragePoulesPage';
import { ServerError } from '../../api/errors';
import { MESSAGE_FORMULE_FIGEE } from '../../utils/editionRegles';
import type { PropositionAffectation } from '../../api/formatGraphe';
import {
  AFFECTATIONS_CRITERE_1,
  EQUIPES_2027,
  candidates2027,
  graphe2027,
} from '../../components/format/tirage/__tests__/tirage.fixtures';
import { planningSimulationQueryKey } from '../../hooks/usePlanningSimulation';

const mockUseInscriptionSession = vi.fn();
vi.mock('../../hooks/useInscriptionSession', () => ({
  EDITION_QUERY_KEY: ['inscription', 'edition-courante'],
  useInscriptionSession: () => mockUseInscriptionSession(),
}));

const mockUseEditionEnPreparation = vi.fn();
vi.mock('../../hooks/useEditionEnPreparation', () => ({
  EDITION_EN_PREPARATION_QUERY_KEY: ['inscription', 'edition-en-preparation'],
  useEditionEnPreparation: () => mockUseEditionEnPreparation(),
}));

vi.mock('../../api/formatGraphe', () => ({
  fetchFormatGraphe: vi.fn(),
  fetchEquipesCandidates: vi.fn(),
  enregistrerAffectations: vi.fn(),
  proposerAffectations: vi.fn(),
  affecterEquipePlace: vi.fn(),
}));

import * as api from '../../api/formatGraphe';
const mocked = api as unknown as Record<string, ReturnType<typeof vi.fn>>;

const nomDe = new Map(EQUIPES_2027.map((e) => [e.id, e.nom]));
const PROPOSITION: PropositionAffectation = {
  graine: 2,
  affectations: Object.entries(AFFECTATIONS_CRITERE_1).map(([placeId, ref]) => ({
    placeId: Number(placeId),
    groupeId: Number(placeId) < 200 ? 10 : 20,
    equipeRefId: ref,
    equipeLibelle: null,
    nom: nomDe.get(ref)!,
  })),
  repartitionRegionale: { 'Île-de-France': { 10: 3, 20: 2 } },
  tetesDeSerie: [],
  nonPlacees: [],
  avertissements: ['Groupe régional « X » : écart de plus d’une équipe entre poules.'],
};

let qc: QueryClient;

function session(etape = 'INSCRIPTIONS_OUVERTES', role = 'ORGANISATEUR') {
  mockUseInscriptionSession.mockReturnValue({
    role,
    token: 'tok',
    edition: { id: 2, etape },
    isLoading: false,
  });
}

function renderPage(chemin = '/admin/format-competition/tirage') {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[chemin]}>
      <QueryClientProvider client={qc}>
        <TiragePoulesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const bouton = (nom: string) => screen.getByRole('button', { name: nom });

describe('TiragePoulesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockUseEditionEnPreparation.mockReturnValue({ data: null });
    mocked.fetchFormatGraphe.mockResolvedValue(graphe2027());
    mocked.fetchEquipesCandidates.mockResolvedValue(candidates2027());
    mocked.proposerAffectations.mockResolvedValue(PROPOSITION);
    mocked.enregistrerAffectations.mockResolvedValue(graphe2027(AFFECTATIONS_CRITERE_1));
    session();
  });

  afterEach(() => {
    // @ts-expect-error nettoyage du stub éventuel
    delete window.matchMedia;
  });

  it('réservé à l’organisateur', () => {
    session('INSCRIPTIONS_OUVERTES', 'RESPONSABLE_EQUIPE');
    renderPage();
    expect(screen.getByText("Réservé à l'organisateur.")).toBeInTheDocument();
    expect(mocked.fetchFormatGraphe).not.toHaveBeenCalled();
  });

  it('charge le graphe et les candidates de l’édition, fil d’Ariane « Formule › Tirage des poules »', async () => {
    renderPage();
    expect(await screen.findByTestId('tirage-compteur')).toHaveTextContent('0/12 places pourvues');
    expect(mocked.fetchFormatGraphe).toHaveBeenCalledWith(2, 'tok');
    expect(mocked.fetchEquipesCandidates).toHaveBeenCalledWith(2, 'tok');
    expect(screen.getByRole('button', { name: 'Formule' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Retour à la formule' })).toHaveAttribute(
      'href',
      '/admin/format-competition',
    );
    expect(screen.getByRole('heading', { name: 'Tirage des poules' })).toBeInTheDocument();
    expect(bouton('Enregistrer le tirage')).toBeDisabled();
  });

  it('cible l’édition en préparation quand elle existe', async () => {
    mockUseEditionEnPreparation.mockReturnValue({ data: { id: 5, etape: 'CREATION_NOUVEAU_TOURNOI' } });
    renderPage();
    await waitFor(() => expect(mocked.fetchFormatGraphe).toHaveBeenCalledWith(5, 'tok'));
  });

  it('« Proposer » : envoie graine, têtes de série et conservation, applique la suggestion sans enregistrer', async () => {
    window.localStorage.setItem('tirage-tetes-serie:2', JSON.stringify([1, 7]));
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.change(screen.getByLabelText('Graine'), { target: { value: '42' } });
    fireEvent.click(screen.getByLabelText('Garder les places déjà enregistrées'));
    fireEvent.click(bouton('Proposer une répartition équilibrée'));

    await screen.findByTestId('tirage-proposition');
    expect(mocked.proposerAffectations).toHaveBeenCalledWith(
      2,
      { graine: 42, tetesDeSerie: [1, 7], conserverAffectationsExistantes: false },
      'tok',
    );
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('12/12 places pourvues');
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('modifications non enregistrées');
    expect(screen.getByTestId('tirage-proposition')).toHaveTextContent(PROPOSITION.avertissements[0]);
    expect(within(screen.getByTestId('place-104')).getByText('Rennes')).toBeInTheDocument();
    expect(mocked.enregistrerAffectations).not.toHaveBeenCalled();
  });

  it('graine vide ou invalide : non transmise (défaut back = editionId)', async () => {
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.click(bouton('Proposer une répartition équilibrée'));
    await waitFor(() => expect(mocked.proposerAffectations).toHaveBeenCalled());
    expect(mocked.proposerAffectations.mock.calls[0][1]).toEqual({
      graine: undefined,
      tetesDeSerie: undefined,
      conserverAffectationsExistantes: true,
    });
  });

  it('« Enregistrer le tirage » : un seul PUT avec les 12 affectations, puis confirmation et simulation effacée', async () => {
    // Après l'enregistrement, le graphe relu porte le tirage.
    let enregistre = false;
    mocked.fetchFormatGraphe.mockImplementation(() =>
      Promise.resolve(enregistre ? graphe2027(AFFECTATIONS_CRITERE_1) : graphe2027()),
    );
    mocked.enregistrerAffectations.mockImplementation(() => {
      enregistre = true;
      return Promise.resolve(graphe2027(AFFECTATIONS_CRITERE_1));
    });
    renderPage();
    await screen.findByTestId('tirage-compteur');
    qc.setQueryData(planningSimulationQueryKey(2), { id: 'ancienne' });
    fireEvent.click(bouton('Proposer une répartition équilibrée'));
    await screen.findByTestId('tirage-proposition');
    fireEvent.click(bouton('Enregistrer le tirage'));

    await screen.findByText(/tirage enregistré/);
    expect(mocked.enregistrerAffectations).toHaveBeenCalledTimes(1);
    const [editionId, payload, token] = mocked.enregistrerAffectations.mock.calls[0];
    expect(editionId).toBe(2);
    expect(token).toBe('tok');
    expect(payload).toHaveLength(12);
    expect(payload).toContainEqual({ placeId: 104, equipeRefId: 4 });
    expect(qc.getQueryData(planningSimulationQueryKey(2))).toBeNull();
    expect(screen.queryByTestId('tirage-proposition')).not.toBeInTheDocument();
    expect(bouton('Enregistrer le tirage')).toBeDisabled();
  });

  it('« Annuler les modifications » revient à l’état enregistré', async () => {
    mocked.fetchFormatGraphe.mockResolvedValue(graphe2027({ 101: 1 }));
    renderPage();
    expect(await screen.findByTestId('tirage-compteur')).toHaveTextContent('1/12');
    fireEvent.click(bouton('Retirer Meudon de la poule Poule A'));
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('0/12');
    fireEvent.click(bouton('Annuler les modifications'));
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('1/12');
    expect(bouton('Annuler les modifications')).toBeDisabled();
  });

  it('un rechargement identique du graphe n’écrase pas le brouillon', async () => {
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.click(bouton('Proposer une répartition équilibrée'));
    await screen.findByTestId('tirage-proposition');
    await qc.refetchQueries();
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('12/12');
  });

  it('refus du back à l’enregistrement (409) : message affiché, brouillon conservé', async () => {
    mocked.enregistrerAffectations.mockRejectedValue(
      new ServerError(409, "L'équipe 4 est déjà placée dans une autre poule de l'édition"),
    );
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.click(bouton('Proposer une répartition équilibrée'));
    await screen.findByTestId('tirage-proposition');
    fireEvent.click(bouton('Enregistrer le tirage'));
    expect(await screen.findByRole('alert')).toHaveTextContent('déjà placée');
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('12/12');
  });

  it('critère 5 : formule figée → bandeau de verrou, aucune action d’écriture', async () => {
    session('TOURNOI_DEMARRE');
    mocked.fetchFormatGraphe.mockResolvedValue(graphe2027(AFFECTATIONS_CRITERE_1));
    renderPage();
    await screen.findByTestId('tirage-compteur');
    expect(screen.getByText(MESSAGE_FORMULE_FIGEE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enregistrer le tirage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proposer une répartition équilibrée' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retirer Meudon/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('equipe-chip-ref-1')).toHaveAttribute('draggable', 'false');
  });

  // Spec cloture-2, G3 / CA5 : planning publié → tirage figé.
  it('CLOTUREE avec le planning publié : bandeau de verrou, aucune action d’écriture', async () => {
    mockUseInscriptionSession.mockReturnValue({
      role: 'ORGANISATEUR',
      token: 'tok',
      edition: { id: 2, etape: 'CLOTUREE', affichagePlanningPublic: true },
      isLoading: false,
    });
    mocked.fetchFormatGraphe.mockResolvedValue(graphe2027(AFFECTATIONS_CRITERE_1));
    renderPage();
    await screen.findByTestId('tirage-compteur');
    expect(screen.getByText(MESSAGE_FORMULE_FIGEE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enregistrer le tirage' })).not.toBeInTheDocument();
  });

  it('phase 1 sans place : renvoie vers le constructeur', async () => {
    mocked.fetchFormatGraphe.mockResolvedValue({ ...graphe2027(), phases: [], groupes: [] });
    renderPage();
    expect(await screen.findByText(/n'a aucune place à pourvoir/)).toBeInTheDocument();
  });

  it('erreur de chargement : bouton Réessayer qui relance les deux requêtes', async () => {
    mocked.fetchEquipesCandidates.mockRejectedValueOnce(new Error('boom'));
    renderPage();
    expect(await screen.findByText('Impossible de charger le tirage des poules.')).toBeInTheDocument();
    fireEvent.click(bouton('Réessayer'));
    expect(await screen.findByTestId('tirage-compteur')).toBeInTheDocument();
  });

  it('mobile (pointeur grossier) : menu « Placer dans… » au lieu du glisser-déposer', async () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.change(screen.getByRole('combobox', { name: 'Placer Meudon dans…' }), {
      target: { value: '101' },
    });
    expect(screen.getByTestId('tirage-compteur')).toHaveTextContent('1/12');
    expect(screen.getByTestId('equipe-chip-ref-1')).toHaveAttribute('draggable', 'false');
  });

  it('têtes de série saisies : gardées en localStorage par édition', async () => {
    renderPage();
    await screen.findByTestId('tirage-compteur');
    fireEvent.change(screen.getByRole('combobox', { name: 'Ajouter une tête de série' }), {
      target: { value: '10' },
    });
    expect(window.localStorage.getItem('tirage-tetes-serie:2')).toBe('[10]');
    expect(within(screen.getByTestId('tetes-de-serie')).getByText('Brest')).toBeInTheDocument();
  });
});
