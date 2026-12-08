import { useMemo } from "react";
import { useInscriptionSession } from "./useInscriptionSession";
import { useStructureTournoi } from "./useStructureTournoi";
import { ongletsNavigation, type OngletsNavigation } from "../utils/navigation";

/**
 * Onglets de navigation (spec ux-nav-onglets-debordement-vers-plus, Arch D1) : une seule
 * dérivation pour la barre du haut et la barre du bas.
 */
export function useNavigationItems(): OngletsNavigation {
  const { role, etape, hasDossierAccess, edition } = useInscriptionSession();
  const { data: structure } = useStructureTournoi();
  const affichagePlanningPublic = edition?.affichagePlanningPublic === true;
  return useMemo(
    () =>
      ongletsNavigation({
        role,
        etape,
        hasDossierAccess,
        affichagePlanningPublic,
        structure: structure ?? null,
      }),
    [role, etape, hasDossierAccess, affichagePlanningPublic, structure],
  );
}
