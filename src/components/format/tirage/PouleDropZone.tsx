import { useState } from 'react';
import type { FormatGroupe } from '../../../api/formatGraphe';
import EquipeChip from './EquipeChip';
import { lireDonneesGlisser } from './tirageDnd';
import PlacerDansMenu from './PlacerDansMenu';
import { placesAffectables, type CleEquipe, type TirageAction, type TirageState } from './tirageReducer';
import { vueDe, type EquipeVue } from './tirageVue';

type Props = {
  groupe: FormatGroupe;
  groupesPhase1: FormatGroupe[];
  state: TirageState;
  vues: Map<CleEquipe, EquipeVue>;
  /** Région → nombre d'équipes dans CETTE poule. */
  regions: [string, number][];
  occupants: Map<number, string>;
  dispatch: (action: TirageAction) => void;
  mobile: boolean;
  disabled: boolean;
};

/** Une poule de la phase 1 : une ligne par place ALIAS, cible de dépôt. */
export default function PouleDropZone({
  groupe,
  groupesPhase1,
  state,
  vues,
  regions,
  occupants,
  dispatch,
  mobile,
  disabled,
}: Props) {
  const [survol, setSurvol] = useState<number | null>(null);
  const places = placesAffectables(groupe);
  const nbOccupees = places.filter((p) => state.places.get(p.id)).length;
  const dragActif = !mobile && !disabled;

  function handleDrop(e: React.DragEvent, placeId: number) {
    e.preventDefault();
    setSurvol(null);
    const donnees = lireDonneesGlisser(e.dataTransfer);
    if (!donnees) return;
    dispatch({ type: 'PLACER', cle: donnees.cle, placeId });
  }

  return (
    <section
      data-testid={`poule-${groupe.id}`}
      aria-label={`Poule ${groupe.nom}`}
      className="bg-slate-900 border border-slate-700 rounded-lg p-3 space-y-2 min-w-0"
    >
      <header className="flex items-baseline gap-2">
        <h3 className="text-slate-100 text-sm font-semibold">{groupe.nom}</h3>
        <span className="text-xs text-slate-500">
          {nbOccupees}/{places.length}
        </span>
      </header>
      {regions.length > 0 && (
        <div className="flex flex-wrap gap-1" data-testid={`poule-${groupe.id}-regions`}>
          {regions.map(([region, nb]) => (
            <span
              key={region}
              className="text-xs rounded border border-sky-500/40 bg-sky-500/10 text-sky-300 px-1"
            >
              {region} : {nb}
            </span>
          ))}
        </div>
      )}
      <ol className="space-y-1">
        {places.map((place) => {
          const cle = state.places.get(place.id) ?? null;
          const vue = cle ? vueDe(vues, cle) : null;
          return (
            <li
              key={place.id}
              data-testid={`place-${place.id}`}
              data-occupee={cle ? 'true' : 'false'}
              onDragOver={
                dragActif
                  ? (e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setSurvol(place.id);
                    }
                  : undefined
              }
              onDragLeave={dragActif ? () => setSurvol(null) : undefined}
              onDrop={dragActif ? (e) => handleDrop(e, place.id) : undefined}
              className={`flex items-center gap-2 rounded-md border border-dashed px-1 py-1 min-h-[2.25rem] ${
                survol === place.id ? 'border-blue-400 bg-blue-950/40' : 'border-slate-700'
              }`}
            >
              <span className="text-xs text-slate-500 w-4 text-right shrink-0">
                {place.position}
              </span>
              {vue && cle ? (
                <div className="flex-1 min-w-0">
                  <EquipeChip
                    cle={cle}
                    nom={vue.nom}
                    groupeRegional={vue.groupeRegional}
                    statutInscription={vue.libre ? undefined : vue.statutInscription}
                    libre={vue.libre}
                    sansFicheSaison={vue.sansFicheSaison}
                    teteDeSerie={vue.teteDeSerie}
                    placeOrigine={place.id}
                    draggable={dragActif}
                    actions={
                      disabled ? undefined : (
                        <>
                          {mobile && (
                            <PlacerDansMenu
                              nomEquipe={vue.nom}
                              groupes={groupesPhase1}
                              occupants={occupants}
                              placeActuelle={place.id}
                              onPlacer={(placeId) => dispatch({ type: 'PLACER', cle, placeId })}
                              onRetirer={() => dispatch({ type: 'RETIRER', placeId: place.id })}
                            />
                          )}
                          <button
                            type="button"
                            aria-label={`Retirer ${vue.nom} de la poule ${groupe.nom}`}
                            onClick={() => dispatch({ type: 'RETIRER', placeId: place.id })}
                            className="text-slate-500 hover:text-red-400 px-1"
                          >
                            ×
                          </button>
                        </>
                      )
                    }
                  />
                </div>
              ) : (
                <span className="text-xs text-slate-600 italic">
                  {place.aliasLabel ?? `Place ${place.position}`} — vide
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
