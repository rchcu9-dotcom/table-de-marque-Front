import React from "react";
import fiveV5Icon from "../../assets/icons/nav/fivev5.png";
import threeV3Icon from "../../assets/icons/nav/threev3.png";
import challengeIcon from "../../assets/icons/nav/challenge.png";
import { useStructureTournoi } from "../../hooks/useStructureTournoi";
import { aContenu, type ContenuFormule } from "../../utils/structureTournoi";
import CompetitionAbsente from "./CompetitionAbsente";

const ICONES: Record<ContenuFormule, string> = {
  "5v5": fiveV5Icon,
  "3v3": threeV3Icon,
  challenge: challengeIcon,
};

type Props = { type: ContenuFormule; children: React.ReactNode };

/**
 * Garde de route générique (spec ux-pages-et-liens-selon-formule R1, Arch A2) : une fois
 * la structure chargée, si la formule n'a pas ce contenu, `CompetitionAbsente` remplace
 * la page. Pendant le chargement ou en cas d'erreur, la page est rendue (pas d'écran blanc).
 * Même prédicat que le menu (`aContenu`).
 */
export default function SiCompetition({ type, children }: Props) {
  const { data: structure } = useStructureTournoi();
  if (structure && !aContenu(structure, type)) {
    return <CompetitionAbsente type={type} iconUrl={ICONES[type]} />;
  }
  return <>{children}</>;
}
