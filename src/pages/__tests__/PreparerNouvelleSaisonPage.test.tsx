import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PreparerNouvelleSaisonPage from '../PreparerNouvelleSaisonPage';
import { bascule, etat, VOLUMES_12 } from '../../components/admin/nouvelle-saison/__tests__/saison.fixtures';

const mockUseInscriptionSession = vi.fn();
vi.mock('../../hooks/useInscriptionSession', () => ({
  useInscriptionSession: () => mockUseInscriptionSession(),
}));
vi.mock('../../api/saisonTa', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/saisonTa')>()),
  fetchEtatSaison: vi.fn(),
  fetchJournalBascules: vi.fn(),
  demarrerBascule: vi.fn(),
  telechargerDumpBascule: vi.fn(),
  purgerSaison: vi.fn(),
  synchroniserEquipesBascule: vi.fn(),
  abandonnerBascule: vi.fn(),
  synchroniserEquipes: vi.fn(),
}));
vi.mock('../../api/planning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/planning')>()),
  simulerPlanning: vi.fn(),
  confirmerPlanning: vi.fn(),
}));

import * as apiSaison from '../../api/saisonTa';
const saison = apiSaison as unknown as Record<string, ReturnType<typeof vi.fn>>;

function session(role = 'ORGANISATEUR', isLoading = false) {
  mockUseInscriptionSession.mockReturnValue({
    role,
    token: 'tok',
    edition: { id: 2, annee: 2027, nom: 'Tournoi RCHC U11', etape: 'CLOTUREE' },
    isLoading,
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={['/admin/nouvelle-saison']}>
      <QueryClientProvider client={qc}>
        <PreparerNouvelleSaisonPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const etapeCourante = () => screen.getByRole('listitem', { current: 'step' });

beforeEach(() => {
  vi.clearAllMocks();
  session();
  saison.fetchJournalBascules.mockResolvedValue([]);
});

describe('PreparerNouvelleSaisonPage', () => {
  it('réservé à l’organisateur, sans requête pour un autre rôle', () => {
    session('REFERENT');
    renderPage();
    expect(screen.getByText("Réservé à l'organisateur.")).toBeInTheDocument();
    expect(saison.fetchEtatSaison).not.toHaveBeenCalled();
  });

  it('chargement de la session : spinner', () => {
    session('ORGANISATEUR', true);
    renderPage();
    expect(screen.queryByRole('heading', { name: 'Préparer la nouvelle saison' })).not.toBeInTheDocument();
  });

  it('sans bascule : étape 1 (dump), fil d’Ariane Admin › Nouvelle saison, journal vide', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat());
    renderPage();
    expect(screen.getByRole('heading', { name: 'Préparer la nouvelle saison' })).toBeInTheDocument();
    expect(screen.getByText('Nouvelle saison')).toBeInTheDocument();
    expect(screen.getByText(/Édition 2027 — Tournoi RCHC U11/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Faire le dump' })).toBeEnabled();
    expect(etapeCourante()).toHaveTextContent('Sauvegarde (dump)');
    expect(await screen.findByText(/Aucune bascule enregistrée/)).toBeInTheDocument();
  });

  it('régression : le dump fait passer à l’étape 2 sans perdre le téléchargement automatique', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    saison.fetchEtatSaison.mockResolvedValueOnce(etat()).mockResolvedValue(etat({ basculeEnCours: bascule() }));
    saison.demarrerBascule.mockResolvedValue(bascule());
    saison.telechargerDumpBascule.mockResolvedValue({ blob: new Blob(['{}']), filename: 'dump.json' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Faire le dump' }));
    // L'état relu fait apparaître l'étape 2…
    expect(await screen.findByRole('button', { name: 'Purger la saison sortante' })).toBeInTheDocument();
    // … et le fichier stocké est quand même téléchargé.
    await waitFor(() => expect(saison.telechargerDumpBascule).toHaveBeenCalledWith(2, 7, 'tok'));
    expect(await screen.findByText('Dump téléchargé.')).toBeInTheDocument();
    expect(clic).toHaveBeenCalled();
    clic.mockRestore();
  });

  it('reprise après rechargement : l’étape vient de l’état serveur (DUMP_OK → dump + purge)', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ basculeEnCours: bascule() }));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Purger la saison sortante' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Télécharger le dump' })).toBeInTheDocument();
    expect(etapeCourante()).toHaveTextContent('Purge de la saison sortante');
  });

  it('PURGEE → étape 3 ; EQUIPES_SYNCHRONISEES → étapes 3 et 4', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ basculeEnCours: bascule({ statut: 'PURGEE' }) }));
    const { unmount } = renderPage();
    expect(await screen.findByRole('button', { name: 'Synchroniser les équipes et les joueurs' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Simuler/ })).not.toBeInTheDocument();
    unmount();

    saison.fetchEtatSaison.mockResolvedValue(
      etat({
        basculeEnCours: bascule({ statut: 'EQUIPES_SYNCHRONISEES', volumesEquipes: VOLUMES_12 }),
        confirmationAutorisee: true,
        refus: null,
        editionProprietaireId: 2,
      }),
    );
    renderPage();
    expect(await screen.findByRole('button', { name: 'Resynchroniser les équipes et les joueurs' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simuler le planning' })).toBeInTheDocument();
    expect(etapeCourante()).toHaveTextContent('Récapitulatif et confirmation');
  });

  it('bascule terminée (édition propriétaire) : resynchronisation rejouable', async () => {
    saison.fetchEtatSaison.mockResolvedValue(
      etat({ editionProprietaireId: 2, confirmationAutorisee: true, refus: null, basculePossible: false }),
    );
    saison.synchroniserEquipes.mockResolvedValue({ editionId: 2, basculeId: null, volumes: VOLUMES_12, nbSlotsResolus: 2 });
    renderPage();
    expect(await screen.findByRole('region', { name: 'Bascule terminée' })).toHaveTextContent(
      'Les tables du tournoi appartiennent à cette édition.',
    );
    expect(screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('(terminée)'))).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Resynchroniser les équipes et les joueurs' }));
    expect(await screen.findByText('2 place(s) de match résolue(s).')).toBeInTheDocument();
    expect(saison.synchroniserEquipes).toHaveBeenCalledWith(2, 'tok');
    expect(screen.getByText(/6 créée\(s\)/)).toBeInTheDocument();
  });

  it('cloture-1 : la resynchronisation affiche les volumes joueurs et le texte sur les joueurs ajoutés ensuite', async () => {
    saison.fetchEtatSaison.mockResolvedValue(
      etat({ editionProprietaireId: 2, confirmationAutorisee: true, refus: null, basculePossible: false }),
    );
    saison.synchroniserEquipes.mockResolvedValue({
      editionId: 2,
      basculeId: null,
      volumes: {
        ...VOLUMES_12,
        joueurs: { crees: 2, misAJour: 1, supprimes: 0, conservesAvecPerformances: 0, postesInconnus: 0, total: 150 },
      },
      nbSlotsResolus: 0,
    });
    renderPage();
    const region = await screen.findByRole('region', { name: 'Bascule terminée' });
    expect(region).toHaveTextContent(/nouvelle synchronisation, automatique à la publication et au lancement/);
    fireEvent.click(screen.getByRole('button', { name: 'Resynchroniser les équipes et les joueurs' }));
    expect(await screen.findByText(/Joueurs : 2 créé\(s\), 1 mis à jour/)).toHaveTextContent('total 150.');
  });

  it('resynchronisation refusée : message du serveur', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ editionProprietaireId: 2, refus: null }));
    saison.synchroniserEquipes.mockRejectedValue(
      new apiSaison.RefusSaisonError(409, {
        code: 'SAISON_TA_AUTRE_EDITION',
        message: 'Resynchronisation impossible.',
        details: {},
        lienAssistant: '/admin/nouvelle-saison',
      }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser les équipes et les joueurs' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Resynchronisation impossible.');
  });

  it('bascule en cours pour une autre édition : raison affichée', async () => {
    saison.fetchEtatSaison.mockResolvedValue(
      etat({
        basculeEnCours: bascule({ editionId: 5 }),
        basculePossible: false,
        basculeImpossibleRaison: "Une bascule de saison est déjà en cours pour l'édition n° 5.",
      }),
    );
    renderPage();
    await waitFor(() => expect(screen.getAllByRole('status').length).toBeGreaterThan(0));
    expect(screen.getAllByRole('status')[0]).toHaveTextContent("l'édition n° 5");
    expect(screen.getByRole('button', { name: 'Faire le dump' })).toBeDisabled();
  });

  it('erreur de chargement de l’état', async () => {
    saison.fetchEtatSaison.mockRejectedValue(new Error('réseau'));
    renderPage();
    expect(await screen.findByText("Impossible de charger l'état de la saison.")).toBeInTheDocument();
  });

  it('journal affiché', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat());
    saison.fetchJournalBascules.mockResolvedValue([bascule({ id: 1, statut: 'ABANDONNEE' })]);
    renderPage();
    expect(await screen.findByRole('table', { name: 'Journal des bascules' })).toHaveTextContent('Abandonnée');
  });
});
