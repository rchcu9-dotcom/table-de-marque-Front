import type { FinalesVitesse, TourFinale } from "../../../../api/challengeSaisie";
import { LIBELLE_TOUR } from "../../../../utils/challengeSaisie/controlesCourse";

type Props = {
  tours: FinalesVitesse["tours"];
  /** Tours de la discipline (pas de quarts pour les gardiens). */
  affiches: readonly TourFinale[];
  tour: TourFinale;
  onChoisir: (tour: TourFinale) => void;
};

/** Quarts / Demies / Finale, avec le compteur de courses validées (ex. 3/8). */
export default function ToursFinales({ tours, affiches, tour, onChoisir }: Props) {
  return (
    <nav aria-label="Tours des finales" className="flex flex-wrap gap-2">
      {affiches.map((t) => {
        const { validees, total } = tours[t];
        const actif = t === tour;
        return (
          <button
            key={t}
            type="button"
            data-testid={`tour-${t}`}
            aria-current={actif ? "step" : undefined}
            onClick={() => onChoisir(t)}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${
              actif
                ? "bg-[var(--tdm-accent,#2563eb)] text-white"
                : validees === total
                  ? "bg-emerald-500/20 text-emerald-500"
                  : "border border-[var(--tdm-bord)] text-[var(--tdm-texte)]"
            }`}
          >
            {LIBELLE_TOUR[t]} <span className="font-normal">{`${validees}/${total}`}</span>
          </button>
        );
      })}
    </nav>
  );
}
