import type { StructureTournoi } from "../../api/tournoi";
import { structure2026Legacy } from "./tournoi5v5.fixture";

/**
 * Structure publique de l'édition 2026 telle que la renvoie `GET /tournoi/structure`
 * (phases legacy, aucun rattachement) : 5v5 sur les 3 jours, 3v3 le dimanche, challenge.
 *
 * Sert de double à `useStructureTournoi` pour les tests de pages et de navigation écrits
 * avant que ces composants ne lisent la structure (lot 2 de la spec planning) : avec cette
 * structure, onglets, badges et libellés de jour sont ceux de 2026.
 */
export function structure2026Complete(): StructureTournoi {
  const s = structure2026Legacy();
  return {
    ...s,
    challenge: true,
    competitions: [
      ...s.competitions,
      { type: "3v3", dureeMatchMin: 30, dureeMatchFinaleMin: 30, jours: ["J2"] },
    ],
  };
}

/**
 * Résultat de `useStructureTournoi` à renvoyer depuis un `vi.mock` ; référence stable
 * (comme le cache TanStack) pour ne pas relancer les effets qui dépendent de `structure`.
 */
const RESULTAT_2026 = { data: structure2026Complete(), isLoading: false, isError: false };
export function useStructureTournoi2026() {
  return RESULTAT_2026;
}

/** Double de `useCreneauxActivitePublics` : aucun créneau d'activité publié (référence stable). */
const AUCUN_CRENEAU = { data: [], isLoading: false, isError: false };
export function useAucunCreneauPublic() {
  return AUCUN_CRENEAU;
}
