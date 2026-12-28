import type { ClasseMitraillettePublic } from "../api/challenge";
import { preparerRecherche } from "./recherche";

/** Lignes de l'équipe choisie et de la recherche ; le rang général est conservé. */
export function filtrerMitraillette(
  lignes: ClasseMitraillettePublic[],
  equipeId: string | null | undefined,
  recherche: string,
): ClasseMitraillettePublic[] {
  const equipe = equipeId?.toLowerCase();
  const correspond = preparerRecherche(recherche);
  return lignes.filter(
    (l) =>
      (!equipe || l.teamId.toLowerCase() === equipe) &&
      (!correspond || correspond([l.name, l.teamId, l.teamName])),
  );
}
