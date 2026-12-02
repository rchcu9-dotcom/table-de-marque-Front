import type { ReactNode } from 'react';
import type { StatutInscriptionCandidate } from '../../../api/formatGraphe';
import { STATUT_CONFIG } from '../../../pages/inscription/statutConfig';
import type { CleEquipe } from './tirageReducer';
import { ecrireDonneesGlisser, testIdEquipe } from './tirageDnd';

type Props = {
  cle: CleEquipe;
  nom: string;
  groupeRegional?: string | null;
  statutInscription?: StatutInscriptionCandidate | null;
  /** Équipe libre (nommée seulement), hors référentiel. */
  libre?: boolean;
  /** Pas de fiche saison (ta_equipes) : sera créée à la synchronisation. */
  sansFicheSaison?: boolean;
  teteDeSerie?: number | null;
  placeOrigine?: number | null;
  /** Glisser-déposer actif (bureau, formule modifiable). */
  draggable: boolean;
  /** Actions annexes (menu « Placer dans… », bouton retirer). */
  actions?: ReactNode;
};

export default function EquipeChip({
  cle,
  nom,
  groupeRegional,
  statutInscription,
  libre = false,
  sansFicheSaison = false,
  teteDeSerie,
  placeOrigine = null,
  draggable,
  actions,
}: Props) {
  function handleDragStart(e: React.DragEvent<HTMLDivElement>) {
    ecrireDonneesGlisser(e.dataTransfer, { cle, placeOrigine });
  }

  const statut = statutInscription ? STATUT_CONFIG[statutInscription] : null;

  return (
    <div
      data-testid={testIdEquipe(cle)}
      data-cle={cle}
      draggable={draggable}
      onDragStart={draggable ? handleDragStart : undefined}
      className={`flex items-center gap-2 bg-slate-800 border border-slate-600 rounded-md px-2 py-1 text-xs text-slate-100 min-w-0 ${
        draggable ? 'cursor-grab active:cursor-grabbing hover:border-blue-500' : ''
      }`}
    >
      {teteDeSerie != null && (
        <span
          className="shrink-0 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 px-1 font-mono"
          title="Tête de série (rang de l'édition précédente)"
        >
          #{teteDeSerie}
        </span>
      )}
      <span className="font-medium truncate">{nom}</span>
      {groupeRegional && (
        <span className="shrink-0 rounded border border-sky-500/40 bg-sky-500/10 text-sky-300 px-1">
          {groupeRegional}
        </span>
      )}
      {libre && (
        <span className="shrink-0 rounded border border-slate-500 text-slate-400 px-1">Libre</span>
      )}
      {!libre && statutInscription === null && (
        <span className="shrink-0 rounded border border-slate-500 text-slate-400 px-1">
          Non inscrite
        </span>
      )}
      {statut && (
        <span className={`shrink-0 rounded border px-1 ${statut.className}`}>{statut.label}</span>
      )}
      {sansFicheSaison && (
        <span
          className="shrink-0 text-slate-500"
          title="Pas encore de fiche saison : créée à la synchronisation de la saison"
        >
          ○
        </span>
      )}
      {actions && <span className="ml-auto flex items-center gap-1 shrink-0">{actions}</span>}
    </div>
  );
}
