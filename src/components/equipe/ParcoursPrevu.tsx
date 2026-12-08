import type { EtapeParcours } from "../../utils/ficheEquipe";

/**
 * Parcours prévu depuis une poule (spec ux-fiche-equipe-selon-formule, R3 / Arch D3) :
 * « Selon ton rang : 1er–2e → Demi-finale (Dim. 11:02 / Dim. 11:35) ».
 */
export default function ParcoursPrevu({ etapes }: { etapes: EtapeParcours[] }) {
  if (etapes.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2" data-testid="team-parcours">
      <p className="text-xs font-semibold text-slate-300 mb-1">Selon ton rang :</p>
      <ul className="space-y-1 text-sm text-slate-200">
        {etapes.map((e) => (
          <li
            key={e.destination}
            data-testid="team-parcours-etape"
            aria-current={e.rangCourant ? "true" : undefined}
            className={e.rangCourant ? "text-emerald-200 font-semibold" : undefined}
          >
            <span>{e.libelleRangs}</span>
            <span aria-hidden> → </span>
            <span className="sr-only"> : </span>
            <span>{e.destination}</span>
            {e.horaires.length > 0 && <span className="text-slate-400"> ({e.horaires.join(" / ")})</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
