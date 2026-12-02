import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import TetesDeSerieEditor from '../TetesDeSerieEditor';
import { cleStockageTetesDeSerie, useTetesDeSerie } from '../../../../hooks/useTetesDeSerie';
import { candidates2027 } from './tirage.fixtures';

describe('TetesDeSerieEditor', () => {
  it('ajoute une tête de série au rang suivant', () => {
    const onChange = vi.fn();
    render(<TetesDeSerieEditor tetesDeSerie={[1]} candidates={candidates2027()} onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: 'Ajouter une tête de série' });
    expect(screen.getByRole('option', { name: '+ Ajouter (rang 2)…' })).toBeInTheDocument();
    // Meudon (déjà tête de série) n'est plus proposée.
    expect(screen.queryByRole('option', { name: 'Meudon' })).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: '7' } });
    expect(onChange).toHaveBeenCalledWith([1, 7]);
  });

  it('monte, descend et retire', () => {
    const onChange = vi.fn();
    render(<TetesDeSerieEditor tetesDeSerie={[1, 7, 10]} candidates={candidates2027()} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Monter Meudon' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descendre Brest' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Monter Neuilly' }));
    expect(onChange).toHaveBeenLastCalledWith([7, 1, 10]);
    fireEvent.click(screen.getByRole('button', { name: 'Descendre Neuilly' }));
    expect(onChange).toHaveBeenLastCalledWith([1, 10, 7]);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Brest des têtes de série' }));
    expect(onChange).toHaveBeenLastCalledWith([1, 7]);
  });

  it('équipe inconnue : repli « Équipe #id »', () => {
    render(<TetesDeSerieEditor tetesDeSerie={[999]} candidates={candidates2027()} onChange={vi.fn()} />);
    expect(screen.getByText('Équipe #999')).toBeInTheDocument();
  });

  it('désactivé : aucune modification possible', () => {
    render(<TetesDeSerieEditor tetesDeSerie={[1]} candidates={candidates2027()} onChange={vi.fn()} disabled />);
    expect(screen.getByRole('combobox', { name: 'Ajouter une tête de série' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Retirer Meudon des têtes de série' })).toBeDisabled();
  });
});

describe('useTetesDeSerie (localStorage par édition, A10)', () => {
  beforeEach(() => window.localStorage.clear());

  it('lit, écrit et isole par édition', () => {
    window.localStorage.setItem(cleStockageTetesDeSerie(2), JSON.stringify([7, 1]));
    const { result, rerender } = renderHook(({ id }) => useTetesDeSerie(id), {
      initialProps: { id: 2 as number | undefined },
    });
    expect(result.current[0]).toEqual([7, 1]);

    act(() => result.current[1]([1]));
    expect(result.current[0]).toEqual([1]);
    expect(window.localStorage.getItem('tirage-tetes-serie:2')).toBe('[1]');

    rerender({ id: 3 });
    expect(result.current[0]).toEqual([]);
  });

  it('valeur corrompue ou non entière : ignorée', () => {
    window.localStorage.setItem(cleStockageTetesDeSerie(2), '{pas du json');
    expect(renderHook(() => useTetesDeSerie(2)).result.current[0]).toEqual([]);
    window.localStorage.setItem(cleStockageTetesDeSerie(2), JSON.stringify([1, 'x', 2.5, 3]));
    expect(renderHook(() => useTetesDeSerie(2)).result.current[0]).toEqual([1, 3]);
  });

  it('édition inconnue : liste vide, rien n’est écrit', () => {
    const { result } = renderHook(() => useTetesDeSerie(undefined));
    act(() => result.current[1]([5]));
    expect(result.current[0]).toEqual([5]);
    expect(window.localStorage.length).toBe(0);
  });
});
