import type { CreneauActivitePublic } from "../../api/tournoi";
import iconChallenge from "../../assets/icons/nav/challenge.png";
import iconActivite from "../../assets/icons/nav/planning.png";
import { estActiviteChallenge } from "../../utils/structureTournoi";
import { MENTION_HORAIRE_INCERTAIN, plageHoraire } from "../../utils/planningItems";

/**
 * Créneau d'activité dans le fil « Prochains matchs et activités » de la fiche équipe
 * (spec ux-fiche-equipe-selon-formule, R4 / Arch D4) : même gabarit qu'une ligne de match.
 */
export default function LigneActiviteEquipe({ creneau }: { creneau: CreneauActivitePublic }) {
  const challenge = estActiviteChallenge(creneau.activiteLabel);
  return (
    <div
      className="relative overflow-hidden rounded-lg border border-dashed border-slate-800 bg-slate-950/50 px-3 py-1"
      data-testid="team-fil-activite"
    >
      <div className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-950/85 overflow-hidden">
          <img
            src={challenge ? iconChallenge : iconActivite}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover opacity-85"
          />
        </div>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[12px] font-semibold text-slate-100 truncate">{creneau.activiteLabel}</span>
          <span className="text-[12px] font-semibold text-slate-200 whitespace-nowrap">
            {plageHoraire(creneau.debut, creneau.fin)}
          </span>
        </div>
      </div>
      {creneau.horaireIncertain && (
        <p className="mt-0.5 text-[11px] text-amber-300/90" data-testid="horaire-incertain">
          {MENTION_HORAIRE_INCERTAIN}
        </p>
      )}
    </div>
  );
}
