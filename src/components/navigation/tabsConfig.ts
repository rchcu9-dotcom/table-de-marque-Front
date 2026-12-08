import homeIcon from "../../assets/icons/nav/home.png";
import planningIcon from "../../assets/icons/nav/planning.png";
import fiveV5Icon from "../../assets/icons/nav/fivev5.png";
import challengeIcon from "../../assets/icons/nav/challenge.png";
import threeV3Icon from "../../assets/icons/nav/threev3.png";
import liveIcon from "../../assets/icons/nav/live.svg";
import type { ContenuFormule } from "../../utils/structureTournoi";

export type TabItem = {
  id: string;
  label: string;
  shortLabel: string;
  path: string;
  /** Obligatoire (spec ux-nav-onglets-debordement-vers-plus R6) : plus de repli « 2 lettres ». */
  iconUrl: string;
  /**
   * true = n'a de sens qu'une fois le planning publié. Masqué tant que
   * l'édition n'est pas en TOURNOI_DEMARRE ou en CLOTUREE avec le planning
   * publié — voir utils/inscriptionMenus.ts:isPlanningPublie.
   */
  tournamentContent?: boolean;
  /**
   * Contenu dont dépend l'entrée, lu dans la structure publique du tournoi
   * (`GET /tournoi/structure`) : l'entrée est masquée si l'édition n'en a pas.
   * Voir utils/inscriptionMenus.ts:getTournamentTabItems.
   */
  requiresContent?: ContenuFormule;
};

export const tabsConfig: TabItem[] = [
  {
    id: "home",
    label: "Accueil",
    shortLabel: "Accueil",
    path: "/",
    iconUrl: homeIcon,
  },
  {
    id: "planning",
    label: "Planning",
    shortLabel: "Planning",
    path: "/planning",
    iconUrl: planningIcon,
    tournamentContent: true,
  },
  {
    id: "tournament",
    label: "Tournoi 5v5",
    shortLabel: "5v5",
    path: "/tournament/5v5",
    iconUrl: fiveV5Icon,
    tournamentContent: true,
    requiresContent: "5v5",
  },
];

export const menuConfig: TabItem[] = [
  {
    id: "live",
    label: "Live",
    shortLabel: "Live",
    path: "/live",
    iconUrl: liveIcon,
    tournamentContent: true,
  },
  {
    id: "challenge",
    label: "Challenge",
    shortLabel: "Challenge",
    path: "/challenge",
    iconUrl: challengeIcon,
    tournamentContent: true,
    requiresContent: "challenge",
  },
  {
    id: "threevthree",
    label: "Tournoi 3v3",
    shortLabel: "3v3",
    path: "/tournament/3v3",
    iconUrl: threeV3Icon,
    tournamentContent: true,
    requiresContent: "3v3",
  },
];

export default tabsConfig;
