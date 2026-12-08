import React from "react";
import type { Badge, CleBadge } from "../../utils/structureTournoi";

type Props = {
  badges: Badge[];
  actifs: ReadonlySet<CleBadge>;
  onChange: (next: Set<CleBadge>) => void;
};

/**
 * Filtre de type du planning (5v5, 3v3, une entrée par activité), construit depuis la
 * structure (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, D11).
 * Partagé par `/planning` et `/planning/live` (spec ux-planning-calendaire-et-timeline R4).
 */
export default function BadgesTypePlanning({ badges, actifs, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-2" data-testid="badges-type-planning">
      {badges.map((badge) => {
        const active = actifs.has(badge.cle);
        return (
          <button
            key={badge.cle}
            type="button"
            aria-pressed={active}
            onClick={() => {
              const next = new Set(actifs);
              if (next.has(badge.cle)) {
                next.delete(badge.cle);
              } else {
                next.add(badge.cle);
              }
              onChange(next);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              active
                ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
                : "bg-slate-800 text-slate-200 border-slate-600"
            }`}
          >
            {badge.libelle}
          </button>
        );
      })}
    </div>
  );
}
