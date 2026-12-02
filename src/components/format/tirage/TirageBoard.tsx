import { useMemo } from 'react';
import type { EquipeCandidate, FormatGroupe } from '../../../api/formatGraphe';
import EquipesDisponiblesList from './EquipesDisponiblesList';
import PouleDropZone from './PouleDropZone';
import { clesPlacees, placesAffectables, type TirageAction, type TirageState } from './tirageReducer';
import { compterRegions, construireVues, vueDe } from './tirageVue';

type Props = {
  groupesPhase1: FormatGroupe[];
  candidates: EquipeCandidate[];
  state: TirageState;
  dispatch: (action: TirageAction) => void;
  tetesDeSerie: number[];
  /** Menu « Placer dans… » à la place du glisser-déposer. */
  mobile: boolean;
  /** Formule figée : consultation seule. */
  disabled: boolean;
};

/**
 * Tirage des poules : équipes à placer à gauche, poules de la phase 1 à
 * droite. Présentationnel, piloté par le reducer du brouillon.
 */
export default function TirageBoard({
  groupesPhase1,
  candidates,
  state,
  dispatch,
  tetesDeSerie,
  mobile,
  disabled,
}: Props) {
  const vues = useMemo(
    () => construireVues(candidates, state, tetesDeSerie),
    [candidates, state, tetesDeSerie],
  );

  const groupeParPlace = useMemo(() => {
    const m = new Map<number, number>();
    for (const g of groupesPhase1) for (const p of placesAffectables(g)) m.set(p.id, g.id);
    return m;
  }, [groupesPhase1]);

  const occupants = useMemo(() => {
    const m = new Map<number, string>();
    for (const [placeId, cle] of state.places) if (cle) m.set(placeId, vueDe(vues, cle).nom);
    return m;
  }, [state, vues]);

  const placees = clesPlacees(state);
  const nonPlacees = [...vues.values()].filter((v) => !placees.has(v.cle));
  const regions = compterRegions(state, groupeParPlace, vues);
  const nomsExistants = [...vues.values()].map((v) => v.nom);

  return (
    <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
      <EquipesDisponiblesList
        equipes={nonPlacees}
        groupesPhase1={groupesPhase1}
        occupants={occupants}
        nomsExistants={nomsExistants}
        dispatch={dispatch}
        mobile={mobile}
        disabled={disabled}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 content-start">
        {groupesPhase1.map((g) => (
          <PouleDropZone
            key={g.id}
            groupe={g}
            groupesPhase1={groupesPhase1}
            state={state}
            vues={vues}
            regions={[...regions.entries()]
              .map(([region, parGroupe]) => [region, parGroupe.get(g.id) ?? 0] as [string, number])
              .sort((a, b) => a[0].localeCompare(b[0]))}
            occupants={occupants}
            dispatch={dispatch}
            mobile={mobile}
            disabled={disabled}
          />
        ))}
      </div>
    </div>
  );
}
