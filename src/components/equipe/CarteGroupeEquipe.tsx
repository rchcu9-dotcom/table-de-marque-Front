import React from "react";
import type { Match } from "../../api/match";
import type { Partenaire } from "../../api/partenaire";
import Card from "../ds/Card";
import NamingBadge from "../sponsors/NamingBadge";
import BadgeNature from "../tournoi5v5/BadgeNature";
import TableClassementGroupe from "../tournoi5v5/TableClassementGroupe";
import ParcoursPrevu from "./ParcoursPrevu";
import type { GroupeEquipe } from "../../utils/ficheEquipe";

type Props = {
  item: GroupeEquipe;
  equipe: string;
  classementEnChargement: boolean;
  namingPartner?: Partenaire | null;
  renderMatch: (m: Match) => React.ReactNode;
};

/**
 * Carte d'un groupe de la formule où figure l'équipe (spec ux-fiche-equipe-selon-formule,
 * R2-R3 / Arch D2) : poule → classement + parcours ; groupe à 2 places → nature, places, match.
 */
export default function CarteGroupeEquipe({ item, equipe, classementEnChargement, namingPartner, renderMatch }: Props) {
  const { groupe, classement } = item;
  return (
    <Card className="bg-white/5 border-slate-800 backdrop-blur space-y-3" data-testid={`team-groupe-${groupe.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-100">{item.titre}</h4>
          {item.libellePlaces && (
            <p className="text-xs text-slate-300" data-testid="team-groupe-places">
              {item.libellePlaces}
            </p>
          )}
        </div>
        <BadgeNature nature={groupe.nature} libelle={item.badge} />
      </div>
      {namingPartner && <NamingBadge partner={namingPartner} />}

      {item.poule ? (
        <>
          {classementEnChargement && !classement && (
            <p className="text-sm text-slate-300">Chargement du classement…</p>
          )}
          {classement && classement.equipes.length > 0 && (
            <TableClassementGroupe
              classement={classement}
              equipeFocus={equipe}
              testId={`team-groupe-classement-${groupe.id}`}
            />
          )}
          <ParcoursPrevu etapes={item.parcours} />
        </>
      ) : (
        item.matchsEquipe.length > 0 && <div className="flex flex-col gap-2">{item.matchsEquipe.map(renderMatch)}</div>
      )}
    </Card>
  );
}
