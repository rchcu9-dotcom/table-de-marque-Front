import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PlacerDansMenu from '../PlacerDansMenu';
import { groupesPhase1 } from '../tirageReducer';
import { graphe2027 } from './tirage.fixtures';

const groupes = groupesPhase1(graphe2027());

function rendre(props: Partial<Parameters<typeof PlacerDansMenu>[0]> = {}) {
  const onPlacer = vi.fn();
  const onRetirer = vi.fn();
  render(
    <PlacerDansMenu
      nomEquipe="Rennes"
      groupes={groupes}
      occupants={new Map([[102, 'Champigny']])}
      placeActuelle={null}
      onPlacer={onPlacer}
      onRetirer={onRetirer}
      {...props}
    />,
  );
  return { onPlacer, onRetirer, select: screen.getByRole('combobox', { name: 'Placer Rennes dans…' }) };
}

describe('PlacerDansMenu (mobile)', () => {
  it('liste les 12 places par poule, avec l’occupant éventuel', () => {
    rendre();
    expect(screen.getAllByRole('option').filter((o) => o.getAttribute('value') !== '')).toHaveLength(12);
    expect(screen.getByRole('option', { name: 'Poule A — place 2 (occupée par Champigny)' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Poule B' })).toBeInTheDocument();
  });

  it('choisir une place appelle onPlacer avec son id', () => {
    const { onPlacer, select } = rendre();
    fireEvent.change(select, { target: { value: '204' } });
    expect(onPlacer).toHaveBeenCalledWith(204);
  });

  it('équipe placée : sa place est désactivée et « Retirer » appelle onRetirer', () => {
    const { onRetirer, select } = rendre({ placeActuelle: 104 });
    expect(screen.getByRole('option', { name: 'Poule A — place 4' })).toBeDisabled();
    fireEvent.change(select, { target: { value: 'retirer' } });
    expect(onRetirer).toHaveBeenCalled();
  });

  it('équipe non placée : pas d’option « Retirer »', () => {
    rendre();
    expect(screen.queryByRole('option', { name: 'Retirer de la poule' })).not.toBeInTheDocument();
  });

  it('la valeur vide ne déclenche rien ; disabled désactive le menu', () => {
    const { onPlacer, onRetirer, select } = rendre({ disabled: true });
    expect(select).toBeDisabled();
    fireEvent.change(select, { target: { value: '' } });
    expect(onPlacer).not.toHaveBeenCalled();
    expect(onRetirer).not.toHaveBeenCalled();
  });
});
