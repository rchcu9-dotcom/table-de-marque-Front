import { useState } from 'react';
import { LIBELLE_LIBRE_MAX, normaliserLibelle } from './tirageReducer';

type Props = {
  /** Noms déjà utilisés (référentiel et équipes libres), pour refuser un doublon. */
  nomsExistants: string[];
  onAjouter: (libelle: string) => void;
  disabled?: boolean;
};

/** Ajout d'une équipe libre, nommée seulement (hors référentiel). */
export default function EquipeLibreForm({ nomsExistants, onAjouter, disabled = false }: Props) {
  const [libelle, setLibelle] = useState('');
  const saisie = libelle.trim();
  const doublon =
    saisie !== '' &&
    nomsExistants.some((n) => normaliserLibelle(n) === normaliserLibelle(saisie));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!saisie || doublon) return;
    onAjouter(saisie);
    setLibelle('');
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="Nom de l'équipe libre"
          placeholder="Équipe libre (ex : Invité)"
          maxLength={LIBELLE_LIBRE_MAX}
          value={libelle}
          onChange={(e) => setLibelle(e.target.value)}
          disabled={disabled}
          className="flex-1 min-w-0 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={disabled || !saisie || doublon}
          className="text-xs bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white px-2 py-1 rounded transition"
        >
          Ajouter
        </button>
      </div>
      {doublon && <p className="text-xs text-amber-400">Une équipe porte déjà ce nom.</p>}
    </form>
  );
}
