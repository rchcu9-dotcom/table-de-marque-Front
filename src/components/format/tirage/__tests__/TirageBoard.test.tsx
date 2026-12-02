import { describe, it, expect } from 'vitest';
import { useEffect, useReducer } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import TirageBoard from '../TirageBoard';
import { etatDepuisGraphe, groupesPhase1, tirageReducer, type TirageState } from '../tirageReducer';
import { testIdEquipe } from '../tirageDnd';
import { AFFECTATIONS_CRITERE_1, candidates2027, graphe2027 } from './tirage.fixtures';
import type { EquipeCandidate } from '../../../../api/formatGraphe';

/** DataTransfer minimal (jsdom n'en fournit pas). */
function fauxDataTransfer() {
  const donnees = new Map<string, string>();
  return {
    setData: (type: string, val: string) => donnees.set(type, val),
    getData: (type: string) => donnees.get(type) ?? '',
    effectAllowed: 'all',
    dropEffect: 'none',
  };
}

let dernierEtat: TirageState;
const memoriser = (etat: TirageState) => {
  dernierEtat = etat;
};

function Harnais({
  initial,
  candidates = candidates2027(),
  mobile = false,
  disabled = false,
  tetesDeSerie = [],
}: {
  initial: TirageState;
  candidates?: EquipeCandidate[];
  mobile?: boolean;
  disabled?: boolean;
  tetesDeSerie?: number[];
}) {
  const [state, dispatch] = useReducer(tirageReducer, initial);
  useEffect(() => memoriser(state), [state]);
  return (
    <TirageBoard
      groupesPhase1={groupesPhase1(graphe2027())}
      candidates={candidates}
      state={state}
      dispatch={dispatch}
      tetesDeSerie={tetesDeSerie}
      mobile={mobile}
      disabled={disabled}
    />
  );
}

function glisser(source: HTMLElement, cible: HTMLElement) {
  const dataTransfer = fauxDataTransfer();
  fireEvent.dragStart(source, { dataTransfer });
  fireEvent.dragOver(cible, { dataTransfer });
  fireEvent.drop(cible, { dataTransfer });
}

const chip = (cle: string) => screen.getByTestId(testIdEquipe(cle as never));

describe('TirageBoard', () => {
  it('affiche les deux poules de la phase 1 avec 6 places vides, et les équipes retenues à placer', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    expect(screen.getByRole('region', { name: 'Poule Poule A' })).toBeInTheDocument();
    expect(within(screen.getByTestId('poule-10')).getByText('0/6')).toBeInTheDocument();
    const liste = screen.getByTestId('equipes-disponibles');
    // 11 retenues (Rennes non inscrite est filtrée par défaut).
    expect(within(liste).getAllByText(/./, { selector: '[data-cle] > span.font-medium' })).toHaveLength(11);
    expect(within(liste).queryByText('Rennes')).not.toBeInTheDocument();
  });

  it('critère 2 : le filtre « Tout le référentiel » montre Rennes, non inscrite', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Tout le référentiel' }));
    const liste = screen.getByTestId('equipes-disponibles');
    expect(within(liste).getByText('Rennes')).toBeInTheDocument();
    expect(within(chip('ref:4')).getByText('Non inscrite')).toBeInTheDocument();
  });

  it('glisser-déposer une équipe de la liste vers une place', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    glisser(chip('ref:1'), screen.getByTestId('place-101'));
    expect(dernierEtat.places.get(101)).toBe('ref:1');
    expect(within(screen.getByTestId('place-101')).getByText('Meudon')).toBeInTheDocument();
    expect(within(screen.getByTestId('equipes-disponibles')).queryByText('Meudon')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('poule-10')).getByText('1/6')).toBeInTheDocument();
  });

  it('glisser une équipe placée sur une autre place occupée : échange', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027({ 101: 1, 201: 7 }))} />);
    glisser(chip('ref:1'), screen.getByTestId('place-201'));
    expect(dernierEtat.places.get(201)).toBe('ref:1');
    expect(dernierEtat.places.get(101)).toBe('ref:7');
  });

  it('déposer une équipe placée sur la liste la retire de sa poule', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027({ 101: 1 }))} />);
    glisser(chip('ref:1'), screen.getByTestId('equipes-disponibles'));
    expect(dernierEtat.places.get(101)).toBeNull();
  });

  it('bouton × : retire l’équipe de la poule', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027({ 101: 1 }))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Meudon de la poule Poule A' }));
    expect(dernierEtat.places.get(101)).toBeNull();
  });

  it('compteurs régionaux par poule (critère 1 : 3 franciliens en A, 2 en B)', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027(AFFECTATIONS_CRITERE_1))} />);
    expect(within(screen.getByTestId('poule-10-regions')).getByText('Île-de-France : 3')).toBeInTheDocument();
    expect(within(screen.getByTestId('poule-20-regions')).getByText('Île-de-France : 2')).toBeInTheDocument();
    expect(within(screen.getByTestId('poule-10-regions')).getByText('Bretagne : 1')).toBeInTheDocument();
    expect(within(screen.getByTestId('poule-10')).getByText('6/6')).toBeInTheDocument();
    expect(screen.getByText('Toutes les équipes retenues sont placées.')).toBeInTheDocument();
  });

  it('mobile : pas de glisser-déposer, menu « Placer dans… » à la place', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} mobile />);
    expect(chip('ref:1')).toHaveAttribute('draggable', 'false');
    fireEvent.change(screen.getByRole('combobox', { name: 'Placer Meudon dans…' }), {
      target: { value: '203' },
    });
    expect(dernierEtat.places.get(203)).toBe('ref:1');
    // Le menu d'une équipe placée propose aussi de la retirer.
    fireEvent.change(screen.getByRole('combobox', { name: 'Placer Meudon dans…' }), {
      target: { value: 'retirer' },
    });
    expect(dernierEtat.places.get(203)).toBeNull();
  });

  it('désactivé (formule figée) : ni glisser, ni retirer, ni ajout d’équipe libre', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027({ 101: 1 }))} disabled />);
    expect(chip('ref:1')).toHaveAttribute('draggable', 'false');
    expect(screen.queryByRole('button', { name: /Retirer Meudon/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Nom de l'équipe libre")).not.toBeInTheDocument();
    glisser(chip('ref:2'), screen.getByTestId('place-102'));
    expect(dernierEtat.places.get(102)).toBeNull();
  });

  it('équipe libre : ajoutée à la liste, plaçable, supprimable', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    fireEvent.change(screen.getByLabelText("Nom de l'équipe libre"), { target: { value: 'Invités' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(within(chip('libre:Invités')).getByText('Libre')).toBeInTheDocument();
    glisser(chip('libre:Invités'), screen.getByTestId('place-206'));
    expect(dernierEtat.places.get(206)).toBe('libre:Invités');
    glisser(chip('libre:Invités'), screen.getByTestId('equipes-disponibles'));
    fireEvent.click(screen.getByRole('button', { name: "Supprimer l'équipe libre Invités" }));
    expect(dernierEtat.libres.size).toBe(0);
  });

  it('têtes de série : badge de rang sur la puce', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} tetesDeSerie={[7, 1]} />);
    expect(within(chip('ref:7')).getByText('#1')).toBeInTheDocument();
    expect(within(chip('ref:1')).getByText('#2')).toBeInTheDocument();
  });

  it('recherche dans la liste', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    fireEvent.change(screen.getByLabelText('Rechercher une équipe'), { target: { value: 'mey' } });
    const liste = screen.getByTestId('equipes-disponibles');
    expect(within(liste).getByText('Meyrin')).toBeInTheDocument();
    expect(within(liste).queryByText('Meudon')).not.toBeInTheDocument();
  });

  it('équipe placée inconnue des candidates : repli lisible', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027({ 101: 999 }))} />);
    expect(within(screen.getByTestId('place-101')).getByText('Équipe #999')).toBeInTheDocument();
  });

  it('un dépôt sans données de tirage est ignoré', () => {
    render(<Harnais initial={etatDepuisGraphe(graphe2027())} />);
    fireEvent.drop(screen.getByTestId('place-101'), { dataTransfer: fauxDataTransfer() });
    expect(dernierEtat.places.get(101)).toBeNull();
  });
});
