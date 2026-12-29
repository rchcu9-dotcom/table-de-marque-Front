import { describe, it, expect } from "vitest";
import { statutChrono } from "../statutChrono";

// docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md §2.3 : table de vérité.
describe("statutChrono", () => {
  it.each([
    ["ANNONCE", "arret", "chrono à 0", { id: "demarrer", libelle: "Démarrer" }],
    ["EN_COURS", "marche", "chrono en marche", { id: "pauser", libelle: "Pause" }],
    ["EN_PAUSE", "arret", "chrono arrêté", { id: "demarrer", libelle: "Reprendre" }],
    ["TERMINE", "neutre", "match terminé · à valider", null],
    ["VALIDE", "neutre", "résultat validé", null],
    ["PLANIFIE", "neutre", "", null],
    ["INCONNU", "neutre", "", null],
  ])("%s → %s, « %s »", (etat, ton, texte, action) => {
    expect(statutChrono(etat)).toEqual({ ton, texte, action });
  });
});
