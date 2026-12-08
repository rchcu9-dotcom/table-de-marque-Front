import SearchBar from "../ds/SearchBar";
import {
  filtresActifs,
  type FiltresMatchs as Filtres,
  type GroupeOptions,
  type OptionFiltre,
} from "../../utils/filtresMatchs";

type Props = {
  filtres: Filtres;
  jours: OptionFiltre[];
  groupes: GroupeOptions[];
  equipes: OptionFiltre[];
  /** Nombre de matchs après filtrage. */
  total: number;
  onChange: (patch: Partial<Filtres>) => void;
  onReset: () => void;
};

// R1 (spec ux-liste-matchs-mobile) : chaque contrôle tient dans la largeur de l'écran.
const SELECT =
  "w-full min-w-0 max-w-full truncate rounded-xl border border-slate-800 bg-slate-900 px-2 py-1.5 text-sm text-slate-100";

/** Recherche + filtres jour / phase-groupe / équipe de `/matches` (R2, R3). */
export default function FiltresMatchs({ filtres, jours, groupes, equipes, total, onChange, onReset }: Props) {
  const actifs = filtresActifs(filtres);
  return (
    <div className="min-w-0 max-w-full space-y-2" data-testid="filtres-matchs">
      <div data-testid="recherche-matchs" className="min-w-0">
        <SearchBar
          value={filtres.q}
          placeholder="Équipe, numéro ou jour"
          className="max-w-full"
          onChange={(q) => onChange({ q })}
        />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
        {jours.length > 0 && (
          <label className="min-w-0">
            <span className="sr-only">Jour</span>
            <select
              data-testid="filtre-jour"
              value={filtres.jour ?? ""}
              onChange={(e) => onChange({ jour: e.target.value || null })}
              className={SELECT}
            >
              <option value="">Tous les jours</option>
              {jours.map((j) => (
                <option key={j.valeur} value={j.valeur}>
                  {j.libelle}
                </option>
              ))}
            </select>
          </label>
        )}

        {groupes.length > 0 && (
          <label className="min-w-0">
            <span className="sr-only">Phase ou groupe</span>
            <select
              data-testid="filtre-groupe"
              value={filtres.groupe ?? ""}
              onChange={(e) => onChange({ groupe: e.target.value || null })}
              className={SELECT}
            >
              <option value="">Toutes les phases</option>
              {groupes.map((g, i) =>
                g.libelle ? (
                  <optgroup key={`${g.libelle}-${i}`} label={g.libelle}>
                    {g.options.map((o) => (
                      <option key={o.valeur} value={o.valeur}>
                        {o.libelle}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  g.options.map((o) => (
                    <option key={o.valeur} value={o.valeur}>
                      {o.libelle}
                    </option>
                  ))
                ),
              )}
            </select>
          </label>
        )}

        <label className="min-w-0">
          <span className="sr-only">Équipe</span>
          <select
            data-testid="filtre-equipe"
            value={filtres.equipe ?? ""}
            onChange={(e) => onChange({ equipe: e.target.value || null })}
            className={SELECT}
          >
            <option value="">Les équipes</option>
            {equipes.map((e) => (
              <option key={e.valeur} value={e.valeur}>
                {e.libelle}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-slate-400" data-testid="compteur-matchs">
          {total} match{total > 1 ? "s" : ""}
        </span>
        {actifs && (
          <button
            type="button"
            data-testid="filtres-reset"
            onClick={onReset}
            className="rounded-full px-2 py-0.5 text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline"
          >
            Effacer les filtres
          </button>
        )}
      </div>
    </div>
  );
}
