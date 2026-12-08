import React from "react";
import type { ClassementGroupe } from "../../api/tournoi";
import type { Partenaire } from "../../api/partenaire";
import type { CarteGroupe } from "../../utils/tableau5v5";
import NamingBadge from "../sponsors/NamingBadge";
import BadgeNature from "./BadgeNature";
import { SmallMatchCard } from "./PetiteCarteMatch";
import TableClassementGroupe from "./TableClassementGroupe";

type Props = {
  carte: CarteGroupe;
  classement?: ClassementGroupe;
  classementEnChargement?: boolean;
  namingPartner?: Partenaire | null;
  highlightTeams?: Set<string>;
  matchRefMap?: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelectMatch?: (id: string) => void;
};

/** Groupe de poule (championnat, ronde suisse, poule de classement) : classement + matchs. */
export default function CarteGroupePoule({
  carte,
  classement,
  classementEnChargement,
  namingPartner,
  highlightTeams,
  matchRefMap,
  onSelectMatch,
}: Props) {
  const { groupe } = carte;
  return (
    <div
      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
      data-testid={`groupe-${groupe.id}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="font-semibold">{groupe.nom}</h3>
          {namingPartner && <NamingBadge partner={namingPartner} />}
          {carte.libellePlaces && (
            <p className="text-xs text-slate-300" data-testid="groupe-places">
              {carte.libellePlaces}
            </p>
          )}
        </div>
        <BadgeNature nature={groupe.nature} libelle={carte.badge} />
      </div>

      {classementEnChargement && !classement && (
        <div className="text-sm text-slate-300">Chargement du classement…</div>
      )}
      {classement && classement.equipes.length > 0 && (
        <TableClassementGroupe classement={classement} highlightTeams={highlightTeams} testId={`groupe-classement-${groupe.id}`} />
      )}

      {carte.matchs.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {carte.matchs.map((m) => (
            <SmallMatchCard key={m.id} match={m} onSelect={onSelectMatch} refMap={matchRefMap} horaire={carte.horaires?.[m.id]} />
          ))}
        </div>
      )}
    </div>
  );
}
