import type { FormatGroupe } from '../../../api/formatGraphe';
import { placesAffectables } from './tirageReducer';

const RETIRER = 'retirer';

type Props = {
  nomEquipe: string;
  groupes: FormatGroupe[];
  /** placeId → nom de l'équipe qui l'occupe (absent = place vide). */
  occupants: Map<number, string>;
  /** Place actuelle de l'équipe, null si non placée. */
  placeActuelle: number | null;
  onPlacer: (placeId: number) => void;
  onRetirer: () => void;
  disabled?: boolean;
};

/**
 * Alternative mobile au glisser-déposer (architecture A11) : un sélecteur
 * natif « Placer dans… ». Le même dispatch du reducer est appelé.
 */
export default function PlacerDansMenu({
  nomEquipe,
  groupes,
  occupants,
  placeActuelle,
  onPlacer,
  onRetirer,
  disabled = false,
}: Props) {
  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const valeur = e.target.value;
    if (!valeur) return;
    if (valeur === RETIRER) onRetirer();
    else onPlacer(Number(valeur));
  }

  return (
    <select
      aria-label={`Placer ${nomEquipe} dans…`}
      value=""
      onChange={handleChange}
      disabled={disabled}
      className="text-xs bg-slate-700 border border-slate-600 rounded px-1 py-0.5 text-slate-200 max-w-[9rem] disabled:opacity-50"
    >
      <option value="">Placer dans…</option>
      {groupes.map((g) => (
        <optgroup key={g.id} label={g.nom}>
          {placesAffectables(g).map((p) => {
            const occupant = occupants.get(p.id);
            const libelle = `${g.nom} — place ${p.position}`;
            return (
              <option key={p.id} value={p.id} disabled={p.id === placeActuelle}>
                {occupant ? `${libelle} (occupée par ${occupant})` : libelle}
              </option>
            );
          })}
        </optgroup>
      ))}
      {placeActuelle != null && <option value={RETIRER}>Retirer de la poule</option>}
    </select>
  );
}
