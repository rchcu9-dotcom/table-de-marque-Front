import React from "react";
import { Link } from "react-router-dom";
import type { ClassementGroupe } from "../../api/tournoi";
import type { Partenaire } from "../../api/partenaire";
import type { CarteGroupe } from "../../utils/tableau5v5";
import NamingBadge from "../sponsors/NamingBadge";
import BadgeNature from "./BadgeNature";
import { Logo, SmallMatchCard } from "./PetiteCarteMatch";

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
        <div className="overflow-x-auto" data-testid={`groupe-classement-${groupe.id}`}>
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-900/80 backdrop-blur">
              <tr className="text-left text-slate-300">
                <th className="py-1 pr-2">#</th>
                <th className="py-1 pr-2">Équipe</th>
                <th className="py-1 pr-2 text-right">Pts</th>
                <th className="py-1 pr-2 text-right">V</th>
                <th className="py-1 pr-2 text-right">N</th>
                <th className="py-1 pr-2 text-right">P</th>
                <th className="py-1 pr-2 text-right">Diff.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {classement.equipes.map((eq) => {
                const highlight = highlightTeams?.has(eq.nom);
                return (
                  <tr
                    key={`${eq.equipeId ?? "attente"}-${eq.nom}`}
                    className={`${eq.enAttente ? "text-slate-400 italic" : "text-slate-100"} ${
                      highlight ? "bg-amber-500/10 animate-pulse" : ""
                    }`}
                  >
                    <td className="py-1 pr-2">{eq.enAttente ? "–" : eq.rang}</td>
                    <td className="py-1 pr-2">
                      {eq.enAttente ? (
                        <span>{eq.nom}</span>
                      ) : (
                        <Link to={`/teams/${encodeURIComponent(eq.nom)}`} className="flex items-center gap-2 hover:underline">
                          <Logo name={eq.nom} url={eq.logoUrl} size={28} />
                          <span>{eq.nom}</span>
                        </Link>
                      )}
                    </td>
                    <td className="py-1 pr-2 text-right font-semibold">{eq.points}</td>
                    <td className="py-1 pr-2 text-right">{eq.victoires}</td>
                    <td className="py-1 pr-2 text-right">{eq.nuls}</td>
                    <td className="py-1 pr-2 text-right">{eq.defaites}</td>
                    <td className="py-1 pr-2 text-right">{eq.diff}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {carte.matchs.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {carte.matchs.map((m) => (
            <SmallMatchCard key={m.id} match={m} onSelect={onSelectMatch} refMap={matchRefMap} />
          ))}
        </div>
      )}
    </div>
  );
}
