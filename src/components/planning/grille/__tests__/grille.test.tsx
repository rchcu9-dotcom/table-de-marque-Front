import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import GrillesCreneauxPanel from '../GrillesCreneauxPanel';
import ApercuGrilleTable from '../ApercuGrilleTable';
import RecalageDureeBandeau from '../RecalageDureeBandeau';
import { useApercuGrille, useGenererGrille } from '../../../../hooks/useGrilleCreneaux';
import { creneauxActiviteQueryKey } from '../../../../hooks/useCreneauxActivite';
import type {
  ActiviteCatalogue,
  ApercuGrille,
  CreneauActivite,
  EditionJour,
} from '../../../../api/parametresSportifs';

vi.mock('../../../../api/parametresSportifs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../api/parametresSportifs')>()),
  apercuGrilleCreneaux: vi.fn(),
  genererGrilleCreneaux: vi.fn(),
}));
import * as api from '../../../../api/parametresSportifs';
const mocked = api as unknown as Record<string, ReturnType<typeof vi.fn>>;

const local = (h: number, m: number, jour = 14) => new Date(2027, 4, jour, h, m).toISOString();

const REPAS: ActiviteCatalogue = { id: 10, editionId: 2, label: 'Repas', dureeParEquipeMin: 40, capaciteParallele: 3 };
const CHALLENGE: ActiviteCatalogue = { id: 11, editionId: 2, label: 'Challenge', dureeParEquipeMin: 40, capaciteParallele: 1 };
const J1: EditionJour = {
  id: 5,
  editionId: 2,
  numeroJour: 1,
  date: '2027-05-14T00:00:00.000Z',
  heureDebut: local(8, 0),
  heureFin: local(21, 0),
  typeJournee: '5V5',
};
const J2: EditionJour = { ...J1, id: 6, numeroJour: 2, date: '2027-05-15T00:00:00.000Z' };

const creneau = (id: number, h: number, m: number, over: Partial<CreneauActivite> = {}): CreneauActivite => ({
  id,
  editionId: 2,
  activiteId: 10,
  date: '2027-05-14T00:00:00.000Z',
  heureDebut: local(h, m),
  dureeMin: 40,
  equipeId: null,
  equipeLabel: null,
  statut: 'LIBRE',
  ...over,
});

/** Aperçu renvoyé par le serveur pour une grille repas à 11:20 (critère 1). */
function apercuRepas(over: Partial<ApercuGrille> = {}): ApercuGrille {
  const heures = [0, 40, 80, 120].flatMap((g) => [0, 5, 10].map((k) => 20 + g + k));
  return {
    activiteId: 10,
    jourId: 5,
    date: '2027-05-14',
    parametres: { capacite: 3, decalageMin: 5, dureeMin: 40, plages: [{ debut: local(11, 20), nbCreneaux: 12 }] },
    creneaux: heures.map((m, i) => ({
      index: i,
      plage: 0,
      groupe: Math.floor(i / 3),
      place: i % 3,
      debut: local(11, m),
      fin: local(11, m + 40),
      horsJournee: false,
      chevauche: [],
    })),
    nbHorsJournee: 0,
    nbChevauchements: 0,
    nbLibresRemplaces: 0,
    nbConfirmesConserves: 0,
    ...over,
  };
}

let qc: QueryClient;
function Harnais({ creneaux = [], readOnly = false }: { creneaux?: CreneauActivite[]; readOnly?: boolean }) {
  const apercu = useApercuGrille(2, 'tok');
  const generer = useGenererGrille(2, 'tok');
  return (
    <GrillesCreneauxPanel
      jours={[J2, J1]}
      activites={[REPAS, CHALLENGE]}
      creneaux={creneaux}
      nbPlacesMax={12}
      readOnly={readOnly}
      apercuMutation={apercu}
      genererMutation={generer}
    />
  );
}
function rendre(props: { creneaux?: CreneauActivite[]; readOnly?: boolean } = {}) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Harnais {...props} />
    </QueryClientProvider>,
  );
}
const bouton = (nom: string | RegExp) => screen.getByRole('button', { name: nom });
const formulaire = () => screen.getByRole('region', { name: /Générer une grille — / });
const dernierPayload = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![1];

beforeEach(() => {
  vi.clearAllMocks();
  mocked.apercuGrilleCreneaux.mockResolvedValue(apercuRepas());
  mocked.genererGrilleCreneaux.mockResolvedValue({ ...apercuRepas(), supprimes: 0, crees: Array.from({ length: 12 }, (_, i) => creneau(100 + i, 11, 20)) });
});

describe('GrillesCreneauxPanel', () => {
  it('tableau activités × jours (triés), libres / confirmés, une action par case', () => {
    rendre({ creneaux: [creneau(1, 11, 20), creneau(2, 12, 0, { statut: 'CONFIRME', equipeId: 3 })] });
    const table = screen.getByRole('table', { name: 'Grilles de créneaux' });
    const entetes = within(table).getAllByRole('columnheader').map((th) => th.textContent);
    expect(entetes).toEqual(['Activité', 'Jour 1', 'Jour 2']);
    const repas = within(table).getByRole('row', { name: /Repas/ });
    expect(repas).toHaveTextContent('1 libre(s), 1 confirmé(s)');
    expect(repas).toHaveTextContent('40 min · 3 place(s)');
    expect(screen.getAllByRole('button', { name: /^Générer une grille — / })).toHaveLength(4);
  });

  it('lecture seule : aucune action ni bandeau', () => {
    rendre({ readOnly: true, creneaux: [creneau(1, 11, 20, { dureeMin: 30 })] });
    expect(screen.queryByRole('button', { name: /Générer une grille/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Grilles à recaler' })).not.toBeInTheDocument();
  });

  it('sans jours ni activités : invite à les définir', () => {
    qc = new QueryClient();
    const vide = { mutate: vi.fn(), reset: vi.fn() } as never;
    render(
      <GrillesCreneauxPanel jours={[]} activites={[REPAS]} creneaux={[]} nbPlacesMax={12} readOnly={false} apercuMutation={vide} genererMutation={vide} />,
    );
    expect(screen.getByText(/Définissez d'abord les jours/)).toBeInTheDocument();
  });

  it('critère 1 : valeurs pré-remplies, aperçu serveur, puis création de 12 créneaux', async () => {
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    const form = formulaire();
    expect(within(form).getByLabelText('Nombre de créneaux')).toHaveValue(12);
    expect(within(form).getByLabelText('Places en parallèle')).toHaveValue(3);
    expect(within(form).getByLabelText('Durée (min)')).toHaveValue(40);
    expect(within(form).getByLabelText('Décalage (min)')).toHaveValue(0);
    // « Créer » inactif tant qu'il n'y a pas d'aperçu.
    expect(within(form).getByRole('button', { name: /^Créer/ })).toBeDisabled();

    fireEvent.change(within(form).getByLabelText('Heure de début'), { target: { value: '11:20' } });
    fireEvent.change(within(form).getByLabelText('Décalage (min)'), { target: { value: '5' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));

    await waitFor(() => expect(mocked.apercuGrilleCreneaux).toHaveBeenCalled());
    expect(dernierPayload(mocked.apercuGrilleCreneaux)).toEqual({
      activiteId: 10,
      jourId: 5,
      heureDebut: local(11, 20),
      nbCreneaux: 12,
      capacite: 3,
      decalageMin: 5,
      dureeMin: 40,
      remplacerLibres: false,
    });
    const apercu = await screen.findByLabelText('Aperçu de la grille');
    expect(within(apercu).getAllByRole('row')).toHaveLength(13);
    expect(within(apercu).getAllByRole('row')[2]).toHaveTextContent('11:25');

    const invalidation = vi.spyOn(qc, 'invalidateQueries');
    fireEvent.click(within(form).getByRole('button', { name: 'Créer 12 créneau(x)' }));
    expect(await within(form).findByText('12 créneau(x) créé(s).')).toBeInTheDocument();
    expect(dernierPayload(mocked.genererGrilleCreneaux)).toEqual(dernierPayload(mocked.apercuGrilleCreneaux));
    expect(invalidation).toHaveBeenCalledWith({ queryKey: creneauxActiviteQueryKey(2) });
  });

  it('toute modification après l’aperçu le périme : « Créer » redevient inactif', async () => {
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    const form = formulaire();
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));
    await screen.findByLabelText('Aperçu de la grille');
    expect(within(form).getByRole('button', { name: /^Créer/ })).toBeEnabled();
    fireEvent.change(within(form).getByLabelText('Durée (min)'), { target: { value: '45' } });
    expect(within(form).getByRole('button', { name: /^Créer/ })).toBeDisabled();
    expect(screen.queryByLabelText('Aperçu de la grille')).not.toBeInTheDocument();
  });

  it('critère 2 : plages « 2 à 9:30 puis 10 à 14:30 », 1 place', async () => {
    rendre();
    fireEvent.click(bouton('Générer une grille — Challenge, jour 1'));
    const form = formulaire();
    expect(within(form).getByLabelText('Places en parallèle')).toHaveValue(1);
    fireEvent.click(within(form).getByLabelText(/Répartir en plages/));
    const plages = within(form).getByRole('list', { name: 'Plages' });
    expect(within(plages).getAllByLabelText('Créneaux').map((i) => (i as HTMLInputElement).value)).toEqual(['2', '10']);
    expect(within(plages).getAllByLabelText('À partir de').map((i) => (i as HTMLInputElement).value)).toEqual(['09:30', '14:30']);
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));
    await waitFor(() => expect(mocked.apercuGrilleCreneaux).toHaveBeenCalled());
    expect(dernierPayload(mocked.apercuGrilleCreneaux)).toEqual({
      activiteId: 11,
      jourId: 5,
      plages: [
        { debut: local(9, 30), nbCreneaux: 2 },
        { debut: local(14, 30), nbCreneaux: 10 },
      ],
      capacite: 1,
      decalageMin: 0,
      dureeMin: 40,
      remplacerLibres: false,
    });
  });

  it('éditeur de plages : ajouter, modifier, retirer', async () => {
    rendre();
    fireEvent.click(bouton('Générer une grille — Challenge, jour 1'));
    const form = formulaire();
    fireEvent.click(within(form).getByLabelText(/Répartir en plages/));
    fireEvent.click(within(form).getByRole('button', { name: '+ Ajouter une plage' }));
    const plages = within(form).getByRole('list', { name: 'Plages' });
    expect(within(plages).getAllByLabelText('Créneaux')).toHaveLength(3);
    fireEvent.change(within(plages).getAllByLabelText('Créneaux')[2], { target: { value: '4' } });
    fireEvent.change(within(plages).getAllByLabelText('À partir de')[2], { target: { value: '18:00' } });
    fireEvent.click(within(plages).getAllByRole('button', { name: 'Retirer' })[0]);
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));
    await waitFor(() => expect(mocked.apercuGrilleCreneaux).toHaveBeenCalled());
    expect(dernierPayload(mocked.apercuGrilleCreneaux).plages).toEqual([
      { debut: local(14, 30), nbCreneaux: 10 },
      { debut: local(18, 0), nbCreneaux: 4 },
    ]);
  });

  it('critère 3 : option « remplacer » transmise et résultat affiché', async () => {
    mocked.genererGrilleCreneaux.mockResolvedValue({ ...apercuRepas({ nbLibresRemplaces: 12 }), supprimes: 12, crees: [creneau(200, 11, 20)] });
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    const form = formulaire();
    fireEvent.click(within(form).getByLabelText(/Remplacer les créneaux libres/));
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));
    await screen.findByLabelText('Aperçu de la grille');
    expect(dernierPayload(mocked.apercuGrilleCreneaux).remplacerLibres).toBe(true);
    fireEvent.click(within(form).getByRole('button', { name: /^Créer/ }));
    expect(await within(form).findByRole('status')).toHaveTextContent('1 créneau(x) créé(s), 12 créneau(x) libre(s) remplacé(s).');
  });

  it('critère 4 : refus du serveur (formule figée) affiché', async () => {
    mocked.genererGrilleCreneaux.mockRejectedValue(new Error("La formule sportive n'est plus modifiable une fois le planning publié ou le tournoi lancé."));
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    const form = formulaire();
    fireEvent.click(within(form).getByRole('button', { name: 'Aperçu' }));
    await screen.findByLabelText('Aperçu de la grille');
    fireEvent.click(within(form).getByRole('button', { name: /^Créer/ }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('plus modifiable');
  });

  it('erreur d’aperçu (400) affichée', async () => {
    mocked.apercuGrilleCreneaux.mockRejectedValue(new Error('Au plus 200 créneaux par grille (demandé : 250).'));
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    fireEvent.click(within(formulaire()).getByRole('button', { name: 'Aperçu' }));
    expect(await within(formulaire()).findByRole('alert')).toHaveTextContent('Au plus 200 créneaux');
  });

  it('fermer, puis changer de case : formulaire et résultats remis à zéro', async () => {
    rendre();
    fireEvent.click(bouton('Générer une grille — Repas, jour 1'));
    fireEvent.click(within(formulaire()).getByRole('button', { name: 'Aperçu' }));
    await screen.findByLabelText('Aperçu de la grille');
    fireEvent.click(bouton('Générer une grille — Repas, jour 2'));
    expect(formulaire()).toHaveAccessibleName('Générer une grille — Repas, jour 2');
    expect(screen.queryByLabelText('Aperçu de la grille')).not.toBeInTheDocument();
    fireEvent.click(within(formulaire()).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('region', { name: /Générer une grille — / })).not.toBeInTheDocument();
  });

  it('recalage (G9) : « Régénérer » pré-remplit depuis la grille existante, nouvelle durée, remplacer coché', async () => {
    const anciens = [0, 30, 60].flatMap((g) => [0, 5, 10].map((k, i) => creneau(300 + g + i, 11, 20 + g + k, { dureeMin: 30 })));
    rendre({ creneaux: anciens });
    const bandeau = screen.getByRole('status', { name: 'Grilles à recaler' });
    expect(bandeau).toHaveTextContent('Repas, jour 1 : 9 créneau(x) de 30 min (catalogue : 40 min)');
    fireEvent.click(within(bandeau).getByRole('button', { name: 'Régénérer la grille' }));
    const form = formulaire();
    expect(within(form).getByLabelText('Heure de début')).toHaveValue('11:20');
    expect(within(form).getByLabelText('Nombre de créneaux')).toHaveValue(9);
    expect(within(form).getByLabelText('Places en parallèle')).toHaveValue(3);
    expect(within(form).getByLabelText('Décalage (min)')).toHaveValue(5);
    expect(within(form).getByLabelText('Durée (min)')).toHaveValue(40);
    expect(within(form).getByLabelText(/Remplacer les créneaux libres/)).toBeChecked();
  });
});

describe('ApercuGrilleTable', () => {
  it('avertissements hors journée et chevauchements, totaux, remplacés / conservés', () => {
    const base = apercuRepas({ nbHorsJournee: 1, nbChevauchements: 1, nbLibresRemplaces: 4, nbConfirmesConserves: 2 });
    base.creneaux[0] = { ...base.creneaux[0], chevauche: [7, 8] };
    base.creneaux[11] = { ...base.creneaux[11], horsJournee: true };
    render(<ApercuGrilleTable apercu={base} />);
    expect(screen.getByText(/12 créneau\(x\) de 40 min, 3 place\(s\) en parallèle, décalage de 5 min\./)).toHaveTextContent(
      '4 créneau(x) libre(s) existant(s) seront remplacés. 2 créneau(x) confirmé(s) conservé(s).',
    );
    expect(screen.getByRole('status')).toHaveTextContent('1 hors de la plage horaire du jour. 1 chevauche(nt) des créneaux existants.');
    const lignes = screen.getAllByRole('row');
    expect(lignes[1]).toHaveTextContent('11:2012:001 · 1chevauche n° 7, 8');
    expect(lignes[12]).toHaveTextContent('hors journée');
  });

  it('1 place : pas de mention de décalage, pas d’alerte', () => {
    render(
      <ApercuGrilleTable
        apercu={apercuRepas({ parametres: { capacite: 1, decalageMin: 0, dureeMin: 40, plages: [] } })}
      />,
    );
    expect(screen.queryByText(/décalage/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('RecalageDureeBandeau', () => {
  it('rien sans grille obsolète', () => {
    const { container } = render(<RecalageDureeBandeau obsoletes={[]} onRegenerer={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
