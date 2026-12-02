import type {
  EquipeCandidate,
  FormatGroupe,
  FormatLien,
  FormatPlace,
} from '../../api/formatGraphe';
import LienPicker from './LienPicker';

/** Affecte une équipe à une place (`{}` libère la place). */
export type AffectationEquipeHandler = (
  placeId: number,
  payload: { equipeRefId?: number; equipeLibelle?: string },
) => void;

const AUCUNE = '';
const LIBRE_NOUVELLE = 'libre:nouvelle';
const LIBRE_ACTUELLE = 'libre:actuelle';

type Props = {
  place: FormatPlace;
  roleLabel: 'Vainqueur' | 'Perdant' | null;
  lien: FormatLien | undefined;
  groupesDisponibles: FormatGroupe[];
  onSupprimerPlace: (placeId: number) => void;
  onDefinirLien: (groupeSourceId: number, rangSource: number, groupeCibleId: number) => void;
  onEliminer: (groupeSourceId: number, rangSource: number) => void;
  onReinitialiserLien: (groupeSourceId: number, rangSource: number) => void;
  isLoading: boolean;
  /** Place ALIAS de la phase 1 : peut recevoir une équipe. */
  affectable?: boolean;
  equipesCandidates?: EquipeCandidate[];
  onAffecterEquipe?: AffectationEquipeHandler;
  /** Formule figée : sélecteur désactivé. */
  affectationDesactivee?: boolean;
};

export default function PlaceRow({
  place,
  roleLabel,
  lien,
  groupesDisponibles,
  onSupprimerPlace,
  onDefinirLien,
  onEliminer,
  onReinitialiserLien,
  isLoading,
  affectable = false,
  equipesCandidates = [],
  onAffecterEquipe,
  affectationDesactivee = false,
}: Props) {
  const valeurCourante =
    place.equipeRefId != null
      ? String(place.equipeRefId)
      : place.equipeLibelle
        ? LIBRE_ACTUELLE
        : AUCUNE;
  const retenues = equipesCandidates.filter((c) => c.retenue || c.equipeRefId === place.equipeRefId);
  const autres = equipesCandidates.filter((c) => !c.retenue && c.equipeRefId !== place.equipeRefId);

  function handleChoix(e: React.ChangeEvent<HTMLSelectElement>) {
    if (!onAffecterEquipe) return;
    const valeur = e.target.value;
    if (valeur === LIBRE_ACTUELLE) return;
    if (valeur === AUCUNE) {
      onAffecterEquipe(place.id, {});
    } else if (valeur === LIBRE_NOUVELLE) {
      const libelle = window.prompt("Nom de l'équipe libre (100 caractères au plus)")?.trim();
      if (libelle) onAffecterEquipe(place.id, { equipeLibelle: libelle.slice(0, 100) });
    } else {
      onAffecterEquipe(place.id, { equipeRefId: Number(valeur) });
    }
  }

  function optionEquipe(c: EquipeCandidate) {
    const ailleurs = c.placeId != null && c.placeId !== place.id;
    return (
      <option key={c.equipeRefId} value={c.equipeRefId} disabled={ailleurs}>
        {c.nom}
        {c.groupeRegional ? ` · ${c.groupeRegional}` : ''}
        {c.statutInscription === null ? ' (non inscrite)' : ''}
        {ailleurs ? ' — déjà placée' : ''}
      </option>
    );
  }

  return (
    <div className="flex items-start gap-3 py-1.5 border-b border-slate-700 last:border-0">
      <span className="text-slate-400 text-xs w-5 text-right shrink-0">{place.position}</span>

      <div className="flex-1 min-w-0">
        {roleLabel && (
          <span
            className={
              roleLabel === 'Vainqueur'
                ? 'mr-2 text-xs font-semibold text-emerald-400'
                : 'mr-2 text-xs font-semibold text-slate-500'
            }
          >
            {roleLabel}
          </span>
        )}
        <span className="text-slate-200 text-xs font-medium">
          {place.origine === 'ALIAS'
            ? (place.aliasLabel ?? `Place ${place.position}`)
            : `Lien entrant #${place.lienEntrantId ?? '?'}`}
        </span>
        <span className="ml-2 text-xs text-slate-500">
          ({place.origine === 'ALIAS' ? 'Equipe' : 'Issue dun match'})
        </span>

        {affectable && place.equipeNom && !onAffecterEquipe && (
          <div className="mt-1 text-xs text-emerald-300" data-testid={`place-${place.id}-equipe`}>
            {place.equipeNom}
          </div>
        )}

        {affectable && onAffecterEquipe && (
          <div className="mt-1">
            <select
              aria-label={`Équipe de la place ${place.position}`}
              data-testid={`place-${place.id}-equipe`}
              value={valeurCourante}
              onChange={handleChoix}
              disabled={isLoading || affectationDesactivee}
              className={`w-full text-xs bg-slate-800 border rounded px-1 py-0.5 disabled:opacity-50 ${
                valeurCourante === AUCUNE
                  ? 'border-slate-600 text-slate-400'
                  : 'border-emerald-700 text-emerald-200'
              }`}
            >
              <option value={AUCUNE}>Équipe… (non affectée)</option>
              {place.equipeLibelle && (
                <option value={LIBRE_ACTUELLE}>{place.equipeLibelle} (libre)</option>
              )}
              {retenues.length > 0 && (
                <optgroup label="Équipes retenues">{retenues.map(optionEquipe)}</optgroup>
              )}
              {autres.length > 0 && (
                <optgroup label="Autres équipes du référentiel">{autres.map(optionEquipe)}</optgroup>
              )}
              <option value={LIBRE_NOUVELLE}>+ Équipe libre…</option>
            </select>
          </div>
        )}

        {lien && (
          <div className="mt-1">
            <LienPicker
              lien={lien}
              groupesDisponibles={groupesDisponibles}
              onDefinir={(groupeCibleId) =>
                onDefinirLien(place.groupeId, place.position, groupeCibleId)
              }
              onEliminer={() => onEliminer(place.groupeId, place.position)}
              onReinitialiser={() => onReinitialiserLien(place.groupeId, place.position)}
              isLoading={isLoading}
            />
          </div>
        )}
      </div>

      {place.origine === 'ALIAS' && (
        <button
          type="button"
          onClick={() => onSupprimerPlace(place.id)}
          disabled={isLoading}
          className="text-xs text-slate-500 hover:text-red-400 disabled:opacity-50 shrink-0"
        >
          Retirer
        </button>
      )}
    </div>
  );
}
