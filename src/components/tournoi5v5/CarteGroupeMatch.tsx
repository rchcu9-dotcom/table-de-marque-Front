import React from "react";
import type { CarteGroupe } from "../../utils/tableau5v5";
import BadgeNature from "./BadgeNature";
import { SmallMatchCard } from "./PetiteCarteMatch";
import { libelleGroupe } from "../../utils/libelles";

type Props = {
  carte: CarteGroupe;
  matchRefMap?: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelectMatch?: (id: string) => void;
};

/**
 * Groupe à 2 places (quart, demi, finale, petite finale, match ou tour de
 * classement) : badge de nature, places en jeu, carte du match (libellés
 * d'attente tant que les équipes ne sont pas connues, vainqueur en vert).
 */
export default function CarteGroupeMatch({ carte, matchRefMap, onSelectMatch }: Props) {
  const { groupe } = carte;
  return (
    <div
      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
      data-testid={`groupe-${groupe.id}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="font-semibold">{libelleGroupe(groupe)}</h3>
          {carte.libellePlaces && (
            <p className="text-xs text-slate-300" data-testid="groupe-places">
              {carte.libellePlaces}
            </p>
          )}
        </div>
        <BadgeNature nature={groupe.nature} libelle={carte.badge} />
      </div>
      <div className="flex flex-col gap-2">
        {carte.matchs.map((m) => (
          <SmallMatchCard
            key={m.id}
            match={m}
            onSelect={onSelectMatch}
            refMap={matchRefMap}
            testId={`groupe-match-${m.id}`}
            horaire={carte.horaires?.[m.id]}
          />
        ))}
      </div>
    </div>
  );
}
