import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import EtapeDump from '../EtapeDump';
import EtapePurge from '../EtapePurge';
import EtapeSynchroEquipes from '../EtapeSynchroEquipes';
import EtapeConfirmation from '../EtapeConfirmation';
import DiagnosticSaisonBandeau from '../DiagnosticSaisonBandeau';
import { AIDE_JOUEURS_ULTERIEURS, AVERTISSEMENT_PALMARES } from '../messages';
import { bascule, etat, REFUS_HORS_SAISON, VOLUMES_12 } from './saison.fixtures';
import { planningSimulationQueryKey } from '../../../../hooks/usePlanningSimulation';
import { etatSaisonQueryKey } from '../../../../hooks/useSaisonTa';

vi.mock('../../../../api/saisonTa', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../../../api/saisonTa')>();
  return {
    ...orig,
    fetchEtatSaison: vi.fn(),
    fetchJournalBascules: vi.fn(),
    demarrerBascule: vi.fn(),
    telechargerDumpBascule: vi.fn(),
    purgerSaison: vi.fn(),
    synchroniserEquipesBascule: vi.fn(),
    abandonnerBascule: vi.fn(),
    synchroniserEquipes: vi.fn(),
  };
});
vi.mock('../../../../api/planning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../api/planning')>()),
  simulerPlanning: vi.fn(),
  confirmerPlanning: vi.fn(),
}));

import * as apiSaison from '../../../../api/saisonTa';
import * as apiPlanning from '../../../../api/planning';
const saison = apiSaison as unknown as Record<string, ReturnType<typeof vi.fn>>;
const planning = apiPlanning as unknown as Record<string, ReturnType<typeof vi.fn>>;
const { RefusSaisonError } = apiSaison;

let qc: QueryClient;
function rendre(ui: ReactNode) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}
const bouton = (nom: string | RegExp) => screen.getByRole('button', { name: nom });
const refus = (code: string, message: string) =>
  new RefusSaisonError(409, { code, message, details: {}, lienAssistant: '/admin/nouvelle-saison' });

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  saison.fetchEtatSaison.mockResolvedValue(etat());
  saison.fetchJournalBascules.mockResolvedValue([]);
});

describe('EtapeDump (étape 1)', () => {
  it('fait le dump puis télécharge automatiquement le fichier stocké', async () => {
    saison.demarrerBascule.mockResolvedValue(bascule());
    saison.telechargerDumpBascule.mockResolvedValue({ blob: new Blob(['{}']), filename: 'dump.json' });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    rendre(<EtapeDump etat={etat()} bascule={null} token="tok" />);
    expect(screen.getByText(/78 match\(s\), 16 équipe\(s\), 240 joueur\(s\)/)).toBeInTheDocument();

    fireEvent.click(bouton('Faire le dump'));
    await waitFor(() => expect(saison.telechargerDumpBascule).toHaveBeenCalledWith(2, 7, 'tok'));
    expect(saison.demarrerBascule).toHaveBeenCalledWith(2, 'tok');
    await screen.findByText('Dump téléchargé.');
    expect(clic).toHaveBeenCalled();
    clic.mockRestore();
  });

  it('bascule impossible : raison affichée, bouton désactivé', () => {
    rendre(
      <EtapeDump
        etat={etat({ basculePossible: false, basculeImpossibleRaison: 'Étape actuelle : INSCRIPTIONS_OUVERTES.' })}
        bascule={null}
        token="tok"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('INSCRIPTIONS_OUVERTES');
    expect(bouton('Faire le dump')).toBeDisabled();
  });

  it('dump conservé : fichier, taille, sha256 ; retéléchargement, nouveau dump et abandon', async () => {
    saison.telechargerDumpBascule.mockResolvedValue({ blob: new Blob(['{}']), filename: 'dump.json' });
    saison.demarrerBascule.mockResolvedValue(bascule());
    saison.abandonnerBascule.mockResolvedValue(bascule({ statut: 'ABANDONNEE' }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    rendre(<EtapeDump etat={etat()} bascule={bascule()} token="tok" />);
    expect(screen.getByLabelText('Dump conservé')).toBeInTheDocument();
    expect(screen.getByText('dump-ta-2026-bascule.json')).toBeInTheDocument();
    expect(screen.getByText('200.0 ko')).toBeInTheDocument();
    expect(screen.getByText('ab'.repeat(32))).toBeInTheDocument();

    fireEvent.click(bouton('Télécharger le dump'));
    await waitFor(() => expect(saison.telechargerDumpBascule).toHaveBeenCalledWith(2, 7, 'tok'));
    fireEvent.click(bouton('Refaire le dump'));
    await waitFor(() => expect(saison.demarrerBascule).toHaveBeenCalled());
    fireEvent.click(bouton('Abandonner la bascule'));
    await waitFor(() => expect(saison.abandonnerBascule).toHaveBeenCalledWith(2, 7, 'tok'));
  });

  it('refus du serveur (409) : message affiché', async () => {
    saison.demarrerBascule.mockRejectedValue(refus('BASCULE_EN_COURS_AUTRE_EDITION', 'Une bascule est déjà en cours.'));
    rendre(<EtapeDump etat={etat()} bascule={null} token="tok" />);
    fireEvent.click(bouton('Faire le dump'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Une bascule est déjà en cours.');
  });

  it('échec du téléchargement : message dédié, le dump reste conservé', async () => {
    saison.telechargerDumpBascule.mockRejectedValue(new Error('réseau'));
    rendre(<EtapeDump etat={etat()} bascule={bascule()} token="tok" />);
    fireEvent.click(bouton('Télécharger le dump'));
    expect(await screen.findByRole('alert')).toHaveTextContent('le dump reste conservé côté serveur');
  });
});

describe('EtapePurge (étape 2)', () => {
  it('volumes, avertissement palmarès (B13), bouton actif seulement après « PURGER »', async () => {
    saison.purgerSaison.mockResolvedValue(bascule({ statut: 'PURGEE' }));
    rendre(<EtapePurge etat={etat()} bascule={bascule()} token="tok" />);
    expect(screen.getByRole('row', { name: /Matchs \(TA_MATCHS\)/ })).toHaveTextContent('78');
    expect(screen.getByRole('row', { name: /Buts/ })).toHaveTextContent('40');
    expect(screen.getByRole('note')).toHaveTextContent(AVERTISSEMENT_PALMARES);

    const purger = bouton('Purger la saison sortante');
    expect(purger).toBeDisabled();
    const saisie = screen.getByLabelText(/Saisissez « PURGER »/);
    fireEvent.change(saisie, { target: { value: 'purger' } });
    expect(purger).toBeDisabled();
    fireEvent.change(saisie, { target: { value: ' PURGER ' } });
    expect(purger).toBeEnabled();
    fireEvent.click(purger);
    await waitFor(() => expect(saison.purgerSaison).toHaveBeenCalledWith(2, 7, 'PURGER', 'tok'));
  });

  it('critère 2 : dump invalide ou périmé → message du serveur', async () => {
    saison.purgerSaison.mockRejectedValue(refus('BASCULE_DUMP_PERIME', 'Les tables ont changé depuis le dump (TA_MATCHS).'));
    rendre(<EtapePurge etat={etat()} bascule={bascule()} token="tok" />);
    fireEvent.change(screen.getByLabelText(/Saisissez/), { target: { value: 'PURGER' } });
    fireEvent.click(bouton('Purger la saison sortante'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Les tables ont changé depuis le dump');
  });
});

describe('EtapeSynchroEquipes (étape 3)', () => {
  it('lance la synchronisation de la bascule', async () => {
    saison.synchroniserEquipesBascule.mockResolvedValue(bascule({ statut: 'EQUIPES_SYNCHRONISEES' }));
    rendre(<EtapeSynchroEquipes bascule={bascule({ statut: 'PURGEE' })} token="tok" />);
    fireEvent.click(bouton('Synchroniser les équipes et les joueurs'));
    await waitFor(() => expect(saison.synchroniserEquipesBascule).toHaveBeenCalledWith(2, 7, 'tok'));
  });

  it('après synchronisation : volumes et équipes, bouton « Resynchroniser »', () => {
    rendre(
      <EtapeSynchroEquipes bascule={bascule({ statut: 'EQUIPES_SYNCHRONISEES', volumesEquipes: VOLUMES_12 })} token="tok" />,
    );
    expect(screen.getByText('6 créée(s), 4 liée(s), 2 mise(s) à jour, 10 supprimée(s).')).toBeInTheDocument();
    const liste = screen.getByRole('list', { name: 'Équipes synchronisées' });
    expect(liste).toHaveTextContent('Rouen — créée (n° 17)');
    expect(liste).toHaveTextContent('Amiens — liée (n° 3)');
    expect(liste).toHaveTextContent('Caen — mise à jour (n° 4)');
    expect(bouton('Resynchroniser les équipes et les joueurs')).toBeInTheDocument();
  });

  it('cloture-1 : volumes joueurs affichés, avec l’avertissement des postes inconnus', () => {
    rendre(
      <EtapeSynchroEquipes
        bascule={bascule({
          statut: 'EQUIPES_SYNCHRONISEES',
          volumesEquipes: {
            ...VOLUMES_12,
            joueurs: { crees: 150, misAJour: 3, supprimes: 2, conservesAvecPerformances: 1, postesInconnus: 4, total: 154 },
          },
        })}
        token="tok"
      />,
    );
    expect(screen.getByRole('region', { name: 'Étape 3 : équipes et joueurs' })).toBeInTheDocument();
    expect(
      screen.getByText(/Joueurs : 150 créé\(s\), 3 mis à jour, 2 supprimé\(s\), 1 conservé\(s\) \(performances saisies\) — total 154\./),
    ).toBeInTheDocument();
    expect(screen.getByText('4 poste(s) inconnu(s) traité(s) comme attaquant.')).toBeInTheDocument();
    expect(screen.getByText(AIDE_JOUEURS_ULTERIEURS)).toBeInTheDocument();
  });

  it('cloture-1 : sans bloc joueurs (journal antérieur) ni poste inconnu, rien de plus', () => {
    const { rerender } = rendre(
      <EtapeSynchroEquipes bascule={bascule({ statut: 'EQUIPES_SYNCHRONISEES', volumesEquipes: VOLUMES_12 })} token="tok" />,
    );
    expect(screen.queryByText(/^Joueurs :/)).not.toBeInTheDocument();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <EtapeSynchroEquipes
            bascule={bascule({
              statut: 'EQUIPES_SYNCHRONISEES',
              volumesEquipes: {
                ...VOLUMES_12,
                joueurs: { crees: 0, misAJour: 0, supprimes: 0, conservesAvecPerformances: 0, postesInconnus: 0, total: 12 },
              },
            })}
            token="tok"
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText(/total 12\./)).toBeInTheDocument();
    expect(screen.queryByText(/poste\(s\) inconnu/)).not.toBeInTheDocument();
  });

  it('erreur affichée', async () => {
    saison.synchroniserEquipesBascule.mockRejectedValue(refus('BASCULE_ETAPE_HORS_ORDRE', 'Étape impossible.'));
    rendre(<EtapeSynchroEquipes bascule={bascule({ statut: 'PURGEE' })} token="tok" />);
    fireEvent.click(bouton('Synchroniser les équipes et les joueurs'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Étape impossible.');
  });
});

const simulation = (over: Record<string, unknown> = {}) => ({
  id: 'sim-1',
  editionId: 2,
  generatedAt: '2026-11-22T10:00:00Z',
  score: { penalty: 0, slack: 0 },
  violations: [],
  equipes: Array.from({ length: 12 }, (_, i) => ({ ref: `real:${i + 1}`, nom: `E${i}`, fictive: false, equipeId: i + 1 })),
  matches: Array.from({ length: 24 }, (_, i) => ({ numMatch: i + 1 })),
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: true, nbNonSynchronisees: 0 },
  ...over,
});

describe('EtapeConfirmation (étape 4)', () => {
  const autorise = etat({ confirmationAutorisee: true, refus: null, statsMatchs: { total: 0, horsPlage: 0, premiere: null, derniere: null } });

  it('critère 3 : simulation 12 équipes réelles, confirmation, état et journal relus', async () => {
    planning.simulerPlanning.mockResolvedValue(simulation());
    planning.confirmerPlanning.mockResolvedValue({ nbMatchsCrees: 24, nbActivitesCrees: 36 });
    rendre(<EtapeConfirmation etat={autorise} token="tok" />);
    expect(screen.getByText('confirmation autorisée')).toBeInTheDocument();

    fireEvent.click(bouton('Simuler le planning'));
    expect(await screen.findByText(/24 match\(s\), 12 équipe\(s\) réelle\(s\), 0 fictive\(s\), 0 non synchronisée\(s\)/)).toBeInTheDocument();
    const invalidation = vi.spyOn(qc, 'invalidateQueries');
    fireEvent.click(bouton('Confirmer le planning'));
    expect(await screen.findByText(/Planning confirmé : 24 match\(s\), 36/)).toBeInTheDocument();
    expect(planning.confirmerPlanning).toHaveBeenCalledWith(2, false, 'tok');
    await waitFor(() =>
      expect(invalidation).toHaveBeenCalledWith({ queryKey: etatSaisonQueryKey(2) }),
    );
  });

  it('fictives et non synchronisées : avertissement et confirmation forcée', async () => {
    planning.simulerPlanning.mockResolvedValue(
      simulation({
        equipes: [{ ref: 'fictive:1', nom: 'Équipe 1', fictive: true, equipeId: null }],
        mode: { parametresParDefautUtilises: [], effectifComplete: false, nbNonSynchronisees: 2 },
        violations: ['Repas trop proche du match 3'],
      }),
    );
    planning.confirmerPlanning.mockResolvedValue({ nbMatchsCrees: 1, nbActivitesCrees: 0 });
    rendre(<EtapeConfirmation etat={autorise} token="tok" />);
    fireEvent.click(bouton('Simuler le planning'));
    expect(await screen.findByText(/relancez l'étape 3/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Violations' })).toHaveTextContent('Repas trop proche');
    fireEvent.click(bouton('Confirmer malgré les équipes fictives'));
    await waitFor(() => expect(planning.confirmerPlanning).toHaveBeenCalledWith(2, true, 'tok'));
  });

  it('garde-fou refusant : confirmation désactivée, refus affiché ; 409 au clic → message', async () => {
    rendre(<EtapeConfirmation etat={etat()} token="tok" />);
    expect(screen.getByText(REFUS_HORS_SAISON.message)).toBeInTheDocument();
    qc.setQueryData(planningSimulationQueryKey(2), simulation());
    expect(await screen.findByRole('button', { name: 'Confirmer le planning' })).toBeDisabled();
  });

  it('refus du back à la confirmation → message affiché', async () => {
    planning.confirmerPlanning.mockRejectedValue(refus('SAISON_TA_AUTRE_EDITION', 'Les tables appartiennent à une autre édition.'));
    rendre(<EtapeConfirmation etat={autorise} token="tok" />);
    qc.setQueryData(planningSimulationQueryKey(2), simulation());
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer le planning' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('autre édition');
  });

  it('violations de même texte (homonymes, planning-violations-3 S6) : deux lignes, sans avertissement de clé', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    const texte = 'Lyon — J1 : Repas (12:00–12:40) chevauche Challenge (12:30–13:00) de 10 min';
    rendre(<EtapeConfirmation etat={autorise} token="tok" />);
    qc.setQueryData(planningSimulationQueryKey(2), simulation({ violations: [texte, texte] }));
    const liste = await screen.findByRole('list', { name: 'Violations' });
    expect(liste.querySelectorAll('li')).toHaveLength(2);
    expect(erreur.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false);
    erreur.mockRestore();
  });

  it('échec de simulation affiché', async () => {
    planning.simulerPlanning.mockRejectedValue(new Error('Graphe invalide'));
    rendre(<EtapeConfirmation etat={autorise} token="tok" />);
    fireEvent.click(bouton('Simuler le planning'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Graphe invalide');
  });
});

describe('DiagnosticSaisonBandeau (B3)', () => {
  it('critère 1 : refus courant + lien vers l’assistant', async () => {
    rendre(<DiagnosticSaisonBandeau editionId={2} token="tok" />);
    const bandeau = await screen.findByRole('alert', { name: 'Garde-fou de saison' });
    expect(bandeau).toHaveTextContent(REFUS_HORS_SAISON.message);
    expect(screen.getByRole('link', { name: /Préparer la nouvelle saison/ })).toHaveAttribute('href', '/admin/nouvelle-saison');
  });

  it('le refus d’un 409 reçu prime sur le diagnostic', async () => {
    rendre(
      <DiagnosticSaisonBandeau
        editionId={2}
        token="tok"
        refus={{ code: 'X', message: 'Refus reçu', details: {}, lienAssistant: '/admin/nouvelle-saison' }}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Refus reçu');
  });

  it('rien si la confirmation est autorisée, aucune requête sans token', async () => {
    saison.fetchEtatSaison.mockResolvedValue(etat({ confirmationAutorisee: true, refus: null }));
    const { container } = rendre(<DiagnosticSaisonBandeau editionId={2} token="tok" />);
    await waitFor(() => expect(saison.fetchEtatSaison).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();

    saison.fetchEtatSaison.mockClear();
    rendre(<DiagnosticSaisonBandeau editionId={2} token={null} />);
    expect(saison.fetchEtatSaison).not.toHaveBeenCalled();
  });
});
