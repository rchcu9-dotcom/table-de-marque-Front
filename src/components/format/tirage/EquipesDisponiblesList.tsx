import { useState } from 'react';
import type { FormatGroupe } from '../../../api/formatGraphe';
import EquipeChip from './EquipeChip';
import { lireDonneesGlisser } from './tirageDnd';
import EquipeLibreForm from './EquipeLibreForm';
import PlacerDansMenu from './PlacerDansMenu';
import type { CleEquipe, TirageAction } from './tirageReducer';
import type { EquipeVue } from './tirageVue';

type Filtre = 'retenues' | 'tout';

type Props = {
  /** Équipes non placées (référentiel et libres). */
  equipes: EquipeVue[];
  groupesPhase1: FormatGroupe[];
  occupants: Map<number, string>;
  nomsExistants: string[];
  dispatch: (action: TirageAction) => void;
  mobile: boolean;
  disabled: boolean;
};

/**
 * Colonne de gauche du tirage : équipes non placées. Filtre « retenues »
 * (statut retenu pour la simulation) ou « tout le référentiel » (ex. club
 * organisateur non inscrit). Déposer une équipe placée ici la retire de sa poule.
 */
export default function EquipesDisponiblesList({
  equipes,
  groupesPhase1,
  occupants,
  nomsExistants,
  dispatch,
  mobile,
  disabled,
}: Props) {
  const [filtre, setFiltre] = useState<Filtre>('retenues');
  const [recherche, setRecherche] = useState('');
  const [survol, setSurvol] = useState(false);
  const dragActif = !mobile && !disabled;

  const terme = recherche.trim().toLowerCase();
  const visibles = equipes
    .filter((e) => filtre === 'tout' || e.retenue)
    .filter((e) => !terme || e.nom.toLowerCase().includes(terme))
    .sort(
      (a, b) =>
        Number(b.retenue) - Number(a.retenue) ||
        (a.teteDeSerie ?? Infinity) - (b.teteDeSerie ?? Infinity) ||
        a.nom.localeCompare(b.nom),
    );
  const nbRetenues = equipes.filter((e) => e.retenue).length;

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setSurvol(false);
    const donnees = lireDonneesGlisser(e.dataTransfer);
    if (donnees?.placeOrigine != null) {
      dispatch({ type: 'RETIRER', placeId: donnees.placeOrigine });
    }
  }

  return (
    <section
      data-testid="equipes-disponibles"
      aria-label="Équipes à placer"
      onDragOver={
        dragActif
          ? (e) => {
              e.preventDefault();
              setSurvol(true);
            }
          : undefined
      }
      onDragLeave={dragActif ? () => setSurvol(false) : undefined}
      onDrop={dragActif ? handleDrop : undefined}
      className={`bg-slate-900 border rounded-lg p-3 space-y-3 ${
        survol ? 'border-blue-400' : 'border-slate-700'
      }`}
    >
      <header className="flex items-baseline gap-2">
        <h2 className="text-slate-100 text-sm font-semibold">Équipes à placer</h2>
        <span className="text-xs text-slate-500">
          {nbRetenues} retenue{nbRetenues > 1 ? 's' : ''} non placée{nbRetenues > 1 ? 's' : ''}
        </span>
      </header>

      <div role="radiogroup" aria-label="Filtre des équipes" className="flex gap-1 text-xs">
        {(
          [
            ['retenues', 'Retenues'],
            ['tout', 'Tout le référentiel'],
          ] as const
        ).map(([valeur, label]) => (
          <button
            key={valeur}
            type="button"
            role="radio"
            aria-checked={filtre === valeur}
            onClick={() => setFiltre(valeur)}
            className={`rounded px-2 py-0.5 border ${
              filtre === valeur
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'border-slate-600 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <input
        type="search"
        aria-label="Rechercher une équipe"
        placeholder="Rechercher…"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />

      {visibles.length === 0 ? (
        <p className="text-xs text-slate-500">
          {filtre === 'retenues'
            ? 'Toutes les équipes retenues sont placées.'
            : 'Aucune équipe disponible.'}
        </p>
      ) : (
        <ul className="space-y-1">
          {visibles.map((e) => (
            <li key={e.cle}>
              <EquipeChip
                cle={e.cle}
                nom={e.nom}
                groupeRegional={e.groupeRegional}
                statutInscription={e.libre ? undefined : e.statutInscription}
                libre={e.libre}
                sansFicheSaison={e.sansFicheSaison}
                teteDeSerie={e.teteDeSerie}
                draggable={dragActif}
                actions={
                  disabled ? undefined : (
                    <>
                      {mobile && (
                        <PlacerDansMenu
                          nomEquipe={e.nom}
                          groupes={groupesPhase1}
                          occupants={occupants}
                          placeActuelle={null}
                          onPlacer={(placeId) =>
                            dispatch({ type: 'PLACER', cle: e.cle as CleEquipe, placeId })
                          }
                          onRetirer={() => {}}
                        />
                      )}
                      {e.libre && (
                        <button
                          type="button"
                          aria-label={`Supprimer l'équipe libre ${e.nom}`}
                          onClick={() => dispatch({ type: 'SUPPRIMER_LIBRE', cle: e.cle })}
                          className="text-slate-500 hover:text-red-400 px-1"
                        >
                          ×
                        </button>
                      )}
                    </>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      {!disabled && (
        <EquipeLibreForm
          nomsExistants={nomsExistants}
          onAjouter={(libelle) => dispatch({ type: 'AJOUTER_LIBRE', libelle })}
        />
      )}
    </section>
  );
}
