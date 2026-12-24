import { describe, expect, it } from "vitest";
import { filtrerPlanning, fusionnerPlanning, type FiltresPlanning } from "../planningItems";
import { preparerRecherche } from "../recherche";
import type { CreneauActivitePublic } from "../../api/tournoi";

// Spec ux-libelles-placeholders-groupes-statuts, D10 / G1 bis : la recherche du planning
// trouve un créneau à l'ancien format (« 1er Groupe Poule A ») par son libellé affiché.

function creneau(id: number, equipeNom: string, equipeId: number | null = null): CreneauActivitePublic {
  return {
    id,
    activiteId: 7,
    activiteLabel: "Repas",
    jour: "J3",
    debut: `2027-05-30T1${id}:00:00+02:00`,
    fin: `2027-05-30T1${id}:40:00+02:00`,
    equipeId,
    equipeNom,
  };
}

const CRENEAUX = [
  creneau(1, "1er Groupe Poule A"),
  creneau(2, "Vainqueur Groupe Demi-finale 1"),
  creneau(3, "Champigny", 3),
];

function chercher(saisie: string): string[] {
  const filtres: FiltresPlanning = {
    badges: null,
    jours: new Set(),
    estEquipeSuivie: null,
    correspond: preparerRecherche(saisie),
  };
  return filtrerPlanning(fusionnerPlanning(null, [], CRENEAUX), filtres).map((e) => e.id);
}

describe("planningItems — recherche sur les libellés de placeholder", () => {
  it("« 1er poule a » trouve le créneau à l'ancien format", () => {
    expect(chercher("1er poule a")).toEqual(["activite-1"]);
  });

  it("« vainqueur demi-finale 1 » trouve le créneau à l'ancien format", () => {
    expect(chercher("vainqueur demi-finale 1")).toEqual(["activite-2"]);
  });

  it("le libellé brut reste cherchable", () => {
    expect(chercher("1er groupe poule a")).toEqual(["activite-1"]);
  });

  it("une équipe réelle est trouvée par son nom", () => {
    expect(chercher("champigny")).toEqual(["activite-3"]);
  });

  it("sans recherche, tous les créneaux restent", () => {
    expect(chercher("")).toHaveLength(3);
  });
});
