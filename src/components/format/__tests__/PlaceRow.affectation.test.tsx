import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PlaceRow from '../PlaceRow';
import type { FormatPlace } from '../../../api/formatGraphe';
import { candidates2027 } from '../tirage/__tests__/tirage.fixtures';

const place = (over: Partial<FormatPlace> = {}): FormatPlace => ({
  id: 104,
  groupeId: 10,
  position: 4,
  origine: 'ALIAS',
  aliasLabel: 'Place 4',
  lienEntrantId: null,
  equipeRefId: null,
  equipeLibelle: null,
  equipeNom: null,
  ...over,
});

function rendre(props: Partial<Parameters<typeof PlaceRow>[0]> = {}) {
  const onAffecterEquipe = vi.fn();
  render(
    <PlaceRow
      place={place()}
      roleLabel={null}
      lien={undefined}
      groupesDisponibles={[]}
      onSupprimerPlace={vi.fn()}
      onDefinirLien={vi.fn()}
      onEliminer={vi.fn()}
      onReinitialiserLien={vi.fn()}
      isLoading={false}
      affectable
      equipesCandidates={candidates2027({ 201: 7 })}
      onAffecterEquipe={onAffecterEquipe}
      {...props}
    />,
  );
  return { onAffecterEquipe, select: () => screen.queryByRole('combobox', { name: 'Équipe de la place 4' }) };
}

afterEach(() => vi.restoreAllMocks());

describe('PlaceRow — sélecteur « Équipe… » (phase 1)', () => {
  it('critère 2 : Rennes, non inscrite, est proposée dans « Autres équipes du référentiel »', () => {
    rendre();
    expect(screen.getByRole('group', { name: 'Équipes retenues' })).toBeInTheDocument();
    const autres = screen.getByRole('group', { name: 'Autres équipes du référentiel' });
    expect(autres).toHaveTextContent('Rennes · Bretagne (non inscrite)');
  });

  it('choisir une équipe du référentiel appelle onAffecterEquipe', () => {
    const { onAffecterEquipe, select } = rendre();
    fireEvent.change(select()!, { target: { value: '4' } });
    expect(onAffecterEquipe).toHaveBeenCalledWith(104, { equipeRefId: 4 });
  });

  it('une équipe placée ailleurs est désactivée', () => {
    rendre();
    expect(screen.getByRole('option', { name: /Neuilly.*déjà placée/ })).toBeDisabled();
  });

  it('« Équipe… (non affectée) » libère la place', () => {
    const { onAffecterEquipe, select } = rendre({ place: place({ equipeRefId: 4, equipeNom: 'Rennes' }) });
    expect(select()).toHaveValue('4');
    fireEvent.change(select()!, { target: { value: '' } });
    expect(onAffecterEquipe).toHaveBeenCalledWith(104, {});
  });

  it('« + Équipe libre… » demande un nom et l’affecte ; annulation sans effet', () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('  Invités  ').mockReturnValueOnce(null);
    const { onAffecterEquipe, select } = rendre();
    fireEvent.change(select()!, { target: { value: 'libre:nouvelle' } });
    expect(onAffecterEquipe).toHaveBeenCalledWith(104, { equipeLibelle: 'Invités' });
    fireEvent.change(select()!, { target: { value: 'libre:nouvelle' } });
    expect(prompt).toHaveBeenCalledTimes(2);
    expect(onAffecterEquipe).toHaveBeenCalledTimes(1);
  });

  it('équipe libre enregistrée : affichée comme valeur courante', () => {
    const { onAffecterEquipe, select } = rendre({ place: place({ equipeLibelle: 'Invités', equipeNom: 'Invités' }) });
    expect(screen.getByRole('option', { name: 'Invités (libre)' })).toBeInTheDocument();
    fireEvent.change(select()!, { target: { value: 'libre:actuelle' } });
    expect(onAffecterEquipe).not.toHaveBeenCalled();
  });

  it('critère 5 : désactivé quand la formule est figée', () => {
    const { select } = rendre({ affectationDesactivee: true });
    expect(select()).toBeDisabled();
  });

  it('place non affectable (LIEE ou hors phase 1) : pas de sélecteur', () => {
    const { select } = rendre({ affectable: false });
    expect(select()).toBeNull();
  });

  it('sans callback : le nom de l’équipe est affiché en lecture', () => {
    rendre({ onAffecterEquipe: undefined, place: place({ equipeRefId: 4, equipeNom: 'Rennes' }) });
    expect(screen.getByTestId('place-104-equipe')).toHaveTextContent('Rennes');
  });
});
