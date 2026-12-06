import React from "react";
import { Link } from "react-router-dom";

type Props = {
  /** « 3v3 » ou « 5v5 ». */
  type: string;
  iconUrl?: string;
};

/**
 * État vide explicite d'une page de compétition atteinte par URL alors que
 * l'édition n'a pas de matchs de ce type (spec dans-le-planning-on-ne-voit-pas-
 * les-challenges-ni-les-repas-, §2.5 ; CA11).
 */
export default function CompetitionAbsente({ type, iconUrl }: Props) {
  return (
    <div className="mx-auto mt-24 max-w-xl px-4" data-testid="competition-absente">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center shadow-md shadow-slate-950">
        {iconUrl && (
          <img src={iconUrl} alt="" className="mx-auto mb-3 h-12 w-12 rounded-full object-cover" />
        )}
        <p className="text-base font-semibold text-white">Pas de tournoi {type} dans cette édition</p>
        <Link
          to="/planning"
          className="mt-4 inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"
        >
          Voir le planning
        </Link>
      </div>
    </div>
  );
}
