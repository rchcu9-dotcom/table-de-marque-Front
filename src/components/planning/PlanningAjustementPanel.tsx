import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { SimulationResult } from "../../api/planning";
import {
  cleCible,
  debutDeCible,
  decalerHeure,
  heureLocale,
  libelleCible,
  nouveauDebut,
  type CibleAjustement,
} from "../../utils/ajustementPlanning";

type Props = {
  simulation: SimulationResult;
  /** Éléments proposés (plusieurs pour une violation à deux éléments). */
  cibles: CibleAjustement[];
  cible: CibleAjustement;
  onChoisirCible: (c: CibleAjustement) => void;
  onAppliquer: (c: CibleAjustement, debutIso: string) => void;
  onFermer: () => void;
  enCours: boolean;
  /** Détail affiché sous les champs (suggestions de correction, feature 5). */
  children?: ReactNode;
};

const RACCOURCIS = [-15, -5, 5, 15];

/**
 * Panneau d'ajustement d'un match ou d'une activité (spec
 * planning-violations-4, J10). Contrôlé par ses props ; la page le remonte
 * par `key` (cible + début) pour réinitialiser l'heure sans effet. Le jour ne
 * change pas : seule l'heure de début est saisie.
 */
export default function PlanningAjustementPanel({
  simulation,
  cibles,
  cible,
  onChoisirCible,
  onAppliquer,
  onFermer,
  enCours,
  children,
}: Props) {
  const debut = debutDeCible(simulation, cible);
  const heureInitiale = debut ? heureLocale(debut) : "";
  const [heure, setHeure] = useState(heureInitiale);
  const libelle = libelleCible(simulation, cible);

  if (!debut) return null;

  const surTouche = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      // Ne pas annuler en même temps la sélection de violation de la page.
      e.stopPropagation();
      onFermer();
    }
  };

  return (
    <div
      role="dialog"
      aria-label={`Ajuster ${libelle}`}
      data-testid="panneau-ajustement"
      onKeyDown={surTouche}
      className="px-3 py-2 rounded bg-slate-800/80 border border-slate-600 space-y-2 text-sm text-slate-200"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">Ajuster {libelle}</p>
        <button
          type="button"
          onClick={onFermer}
          className="text-xs text-slate-400 hover:text-slate-200"
        >
          Fermer
        </button>
      </div>

      {cibles.length > 1 && (
        <label className="flex items-center gap-2 text-xs">
          Élément à déplacer
          <select
            value={cleCible(cible)}
            onChange={(e) => {
              const choisie = cibles.find((c) => cleCible(c) === e.target.value);
              if (choisie) onChoisirCible(choisie);
            }}
            className="bg-slate-900 border border-slate-600 rounded px-1 py-0.5"
          >
            {cibles.map((c) => (
              <option key={cleCible(c)} value={cleCible(c)}>
                {libelleCible(simulation, c)}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs">
          Heure de début
          <input
            type="time"
            value={heure}
            onChange={(e) => setHeure(e.target.value)}
            className="bg-slate-900 border border-slate-600 rounded px-1 py-0.5"
          />
        </label>
        {RACCOURCIS.map((min) => (
          <button
            key={min}
            type="button"
            aria-label={`${min < 0 ? "Avancer" : "Retarder"} de ${Math.abs(min)} min`}
            onClick={() => heure && setHeure(decalerHeure(heure, min))}
            className="px-2 py-0.5 rounded border border-slate-600 text-xs hover:bg-slate-700"
          >
            {min < 0 ? `−${-min}` : `+${min}`}
          </button>
        ))}
        <button
          type="button"
          disabled={enCours || !heure || heure === heureInitiale}
          onClick={() => onAppliquer(cible, nouveauDebut(debut, heure))}
          className="px-3 py-0.5 rounded bg-blue-700 border border-blue-500 text-white text-xs font-medium disabled:opacity-50"
        >
          Appliquer
        </button>
      </div>

      {/* Détail de la violation d'origine : suggestions et replacement (feature 5, K12). */}
      {children}
    </div>
  );
}
