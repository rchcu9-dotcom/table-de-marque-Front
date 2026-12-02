import type { StatutBascule } from '../../../api/saisonTa';
import { ETAPES_BASCULE, indexEtapeCourante } from './basculeEtapes';

export default function BasculeStepper({ statut }: { statut: StatutBascule | null }) {
  const courant = indexEtapeCourante(statut);
  return (
    <ol aria-label="Étapes de la bascule de saison" className="flex flex-wrap gap-2">
      {ETAPES_BASCULE.map((etape, index) => {
        const etat = index < courant ? 'passee' : index === courant ? 'courante' : 'future';
        return (
          <li
            key={etape.cle}
            aria-current={etat === 'courante' ? 'step' : undefined}
            aria-disabled={etat === 'future' ? true : undefined}
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
              etat === 'courante'
                ? 'border-emerald-500 bg-emerald-900/30 text-white font-semibold'
                : etat === 'passee'
                  ? 'border-slate-700 text-slate-400'
                  : 'border-slate-800 text-slate-600'
            }`}
          >
            <span aria-hidden="true">{etat === 'passee' ? '✓' : index + 1}</span>
            {etape.label}
            {etat === 'passee' && <span className="sr-only"> (terminée)</span>}
          </li>
        );
      })}
    </ol>
  );
}
