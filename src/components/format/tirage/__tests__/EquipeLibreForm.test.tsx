import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EquipeLibreForm from '../EquipeLibreForm';
import { lireDonneesGlisser, testIdEquipe } from '../tirageDnd';

describe('EquipeLibreForm', () => {
  it('ajoute un nom rogné et vide le champ', () => {
    const onAjouter = vi.fn();
    render(<EquipeLibreForm nomsExistants={['Meudon']} onAjouter={onAjouter} />);
    const champ = screen.getByLabelText("Nom de l'équipe libre");
    fireEvent.change(champ, { target: { value: '  Invités  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(onAjouter).toHaveBeenCalledWith('Invités');
    expect(champ).toHaveValue('');
  });

  it('refuse un nom déjà utilisé (casse et accents ignorés)', () => {
    const onAjouter = vi.fn();
    render(<EquipeLibreForm nomsExistants={['Les Volants']} onAjouter={onAjouter} />);
    fireEvent.change(screen.getByLabelText("Nom de l'équipe libre"), { target: { value: 'les volants' } });
    expect(screen.getByText('Une équipe porte déjà ce nom.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled();
  });

  it('nom vide : bouton désactivé, limite de 100 caractères', () => {
    render(<EquipeLibreForm nomsExistants={[]} onAjouter={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled();
    expect(screen.getByLabelText("Nom de l'équipe libre")).toHaveAttribute('maxLength', '100');
  });
});

describe('tirageDnd', () => {
  const dt = (valeurs: Record<string, string>) =>
    ({ getData: (t: string) => valeurs[t] ?? '' }) as unknown as DataTransfer;

  it('lit le type MIME du tirage, sinon text/plain', () => {
    const json = JSON.stringify({ cle: 'ref:1', placeOrigine: 101 });
    expect(lireDonneesGlisser(dt({ 'application/x-tirage-equipe': json }))).toEqual({
      cle: 'ref:1',
      placeOrigine: 101,
    });
    expect(lireDonneesGlisser(dt({ 'text/plain': json }))?.cle).toBe('ref:1');
  });

  it('données absentes, invalides ou sans clé : null', () => {
    expect(lireDonneesGlisser(dt({}))).toBeNull();
    expect(lireDonneesGlisser(dt({ 'text/plain': 'pas du json' }))).toBeNull();
    expect(lireDonneesGlisser(dt({ 'text/plain': '{"x":1}' }))).toBeNull();
  });

  it('testIdEquipe : identifiant stable pour Playwright', () => {
    expect(testIdEquipe('ref:12')).toBe('equipe-chip-ref-12');
    expect(testIdEquipe('libre:Invités suisses')).toBe('equipe-chip-libre-Invit-s-suisses');
  });
});
