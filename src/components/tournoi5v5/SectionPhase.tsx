import React from "react";
import type { ClassementGroupe } from "../../api/tournoi";
import type { Partenaire } from "../../api/partenaire";
import { estGroupePoule, type SectionPhase as Section } from "../../utils/tableau5v5";
import { getNamingPartnerForCode } from "../../utils/namingPartners";
import CarteGroupePoule from "./CarteGroupePoule";
import CarteGroupeMatch from "./CarteGroupeMatch";

type Props = {
  section: Section;
  classements: ClassementGroupe[];
  classementsEnChargement?: boolean;
  namingPartners: Partenaire[];
  highlightTeams?: Set<string>;
  highlightGroupeId?: number | null;
  matchRefMap?: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  sectionRef?: (el: HTMLElement | null) => void;
  onSelectMatch?: (id: string) => void;
};

/** Une phase du format de compétition (spec tournoi-5v5-selon-formule-sportive §3.4). */
export default function SectionPhase({
  section,
  classements,
  classementsEnChargement,
  namingPartners,
  highlightTeams,
  highlightGroupeId,
  matchRefMap,
  sectionRef,
  onSelectMatch,
}: Props) {
  const parGroupe = new Map(classements.map((c) => [c.groupeId, c]));
  return (
    <section
      className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
      ref={sectionRef}
      data-testid={`phase-${section.phaseId}`}
    >
      <h2 className="text-lg font-semibold mb-3">{section.titre}</h2>
      <div className="grid md:grid-cols-2 gap-4">
        {section.groupes.map((carte) =>
          estGroupePoule(carte.groupe) ? (
            <CarteGroupePoule
              key={carte.groupe.id}
              carte={carte}
              classement={parGroupe.get(carte.groupe.id)}
              classementEnChargement={classementsEnChargement}
              namingPartner={
                carte.groupe.code ? getNamingPartnerForCode(carte.groupe.code, namingPartners) : null
              }
              highlightTeams={highlightGroupeId === carte.groupe.id ? highlightTeams : undefined}
              matchRefMap={matchRefMap}
              onSelectMatch={onSelectMatch}
            />
          ) : (
            <CarteGroupeMatch
              key={carte.groupe.id}
              carte={carte}
              matchRefMap={matchRefMap}
              onSelectMatch={onSelectMatch}
            />
          ),
        )}
      </div>
    </section>
  );
}
