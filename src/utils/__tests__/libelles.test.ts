import { describe, expect, it } from "vitest";
import {
  COULEUR_STATUT,
  LIBELLE_STATUT,
  estLibellePlaceholder,
  groupeDuMatch,
  libelleEquipe,
  libelleGroupe,
  libelleGroupeDuMatch,
  libellePlaceholder,
  libelleStatut,
} from "../libelles";
import type { Match } from "../../api/match";
import { groupe, structure } from "./tournoi5v5.fixture";

// Spec ux-libelles-placeholders-groupes-statuts (R1, R4, R5 ; Arch D1-D6).

describe("estLibellePlaceholder (Arch D2)", () => {
  it.each([
    "1er Poule A",
    "2e Poule B",
    "1er Groupe Poule A",
    "3e Groupe 2",
    "1re Poule C",
    "4ème Poule D",
    "Vainqueur Demi-finale 1",
    "Perdant Groupe Demi 2",
    "vainqueur demi 1",
    "  2e   Poule A  ",
  ])("« %s » est un libellé d'attente", (nom) => {
    expect(estLibellePlaceholder(nom)).toBe(true);
  });

  it.each(["Rennes", "Les Volants", "Champigny", "Amical 1", "Équipe A", "", "   ", "1", "Vainqueur"])(
    "« %s » n'est pas un libellé d'attente",
    (nom) => {
      expect(estLibellePlaceholder(nom)).toBe(false);
    },
  );

  it("null / undefined : faux", () => {
    expect(estLibellePlaceholder(null)).toBe(false);
    expect(estLibellePlaceholder(undefined)).toBe(false);
  });
});

describe("libellePlaceholder (R1)", () => {
  it.each([
    ["1er Groupe Poule A", "1er Poule A"],
    ["2e Groupe Poule B", "2e Poule B"],
    ["Vainqueur Groupe Demi-finale 1", "Vainqueur Demi-finale 1"],
    ["Perdant Groupe Demi-finale 2", "Perdant Demi-finale 2"],
    ["Perdant Groupe Demi 2", "Perdant Demi 2"],
    ["vainqueur groupe finale", "vainqueur finale"],
    ["1er   Groupe   Poule A", "1er Poule A"],
  ])("« %s » → « %s »", (avant, apres) => {
    expect(libellePlaceholder(avant)).toBe(apres);
  });

  it("libellés déjà au nouveau format : inchangés", () => {
    expect(libellePlaceholder("1er Poule A")).toBe("1er Poule A");
    expect(libellePlaceholder("Vainqueur Demi-finale 1")).toBe("Vainqueur Demi-finale 1");
  });

  it("groupe nommé « Groupe 1 » / « Groupe A » : nom conservé (décision dev)", () => {
    expect(libellePlaceholder("1er Groupe 1")).toBe("1er Groupe 1");
    expect(libellePlaceholder("2e Groupe A")).toBe("2e Groupe A");
    // Ancien générateur : « 1er Groupe » + nom « Groupe 1 ».
    expect(libellePlaceholder("1er Groupe Groupe 1")).toBe("1er Groupe 1");
  });

  it("équipe réelle : renvoyée telle quelle (même contenant « Groupe »)", () => {
    expect(libellePlaceholder("Rennes")).toBe("Rennes");
    expect(libellePlaceholder("Groupe Sportif Lyon")).toBe("Groupe Sportif Lyon");
  });

  it("libelleEquipe tolère null / undefined", () => {
    expect(libelleEquipe(null)).toBe("");
    expect(libelleEquipe(undefined)).toBe("");
    expect(libelleEquipe("2e Groupe Poule B")).toBe("2e Poule B");
  });
});

describe("libelleGroupe (R4)", () => {
  it("POULE : « Poule A » sans doublon", () => {
    expect(libelleGroupe({ nom: "Poule A", nature: "POULE" })).toBe("Poule A");
    expect(libelleGroupe({ nom: "A", nature: "POULE" })).toBe("Poule A");
    expect(libelleGroupe({ nom: "poule  B", nature: "POULE" })).toBe("Poule B");
  });

  it("POULE sans nom : repli sur le code", () => {
    expect(libelleGroupe({ nom: "", nature: "POULE", code: "C" })).toBe("Poule C");
  });

  it("POULE au nom libre : nom conservé", () => {
    expect(libelleGroupe({ nom: "Carré Or A", nature: "POULE" })).toBe("Carré Or A");
    expect(libelleGroupe({ nom: "Groupe 1", nature: "POULE" })).toBe("Groupe 1");
  });

  it("DEMI : « Demi-finale 1 »", () => {
    expect(libelleGroupe({ nom: "Demi 1", nature: "DEMI" })).toBe("Demi-finale 1");
    expect(libelleGroupe({ nom: "Demi-finale 2", nature: "DEMI" })).toBe("Demi-finale 2");
    expect(libelleGroupe({ nom: "1", nature: "DEMI" })).toBe("Demi-finale 1");
  });

  it("QUART : « Quart de finale N »", () => {
    expect(libelleGroupe({ nom: "Quart 3", nature: "QUART" })).toBe("Quart de finale 3");
    expect(libelleGroupe({ nom: "Quart de finale 2", nature: "QUART" })).toBe("Quart de finale 2");
  });

  it("MATCH_CLASSEMENT : « Match 5e place »", () => {
    expect(libelleGroupe({ nom: "Match 5e place", nature: "MATCH_CLASSEMENT" })).toBe("Match 5e place");
    expect(libelleGroupe({ nom: "Classement 5-6", nature: "MATCH_CLASSEMENT", placeMin: 5 })).toBe("Match 5e place");
    expect(libelleGroupe({ nom: "Classement 1-2", nature: "MATCH_CLASSEMENT", placeMin: 1 })).toBe("Match 1re place");
    expect(libelleGroupe({ nom: "Classement", nature: "MATCH_CLASSEMENT" })).toBe("Classement");
  });

  it("FINALE / PETITE_FINALE : nom seul", () => {
    expect(libelleGroupe({ nom: "Finale", nature: "FINALE" })).toBe("Finale");
    expect(libelleGroupe({ nom: "Match pour le bronze", nature: "PETITE_FINALE" })).toBe("Match pour le bronze");
  });

  it("sans nature : nom seul", () => {
    expect(libelleGroupe({ nom: "Demi 1" })).toBe("Demi 1");
  });

  it("CA1 : jamais « Poule Poule » ni « Poule Finale »", () => {
    const cas = [
      { nom: "Poule A", nature: "POULE" as const },
      { nom: "Finale", nature: "FINALE" as const },
      { nom: "Demi-finale 1", nature: "DEMI" as const },
      { nom: "Match 5e place", nature: "MATCH_CLASSEMENT" as const },
    ];
    for (const g of cas) expect(libelleGroupe(g)).not.toMatch(/poule poule|poule finale|poule demi|poule match/i);
  });
});

describe("groupeDuMatch / libelleGroupeDuMatch", () => {
  const s = structure({
    phases: [
      {
        id: 1,
        nom: "Brassage",
        ordre: 1,
        jours: ["J1"],
        groupes: [groupe({ id: 10, nom: "Poule A", nature: "POULE", code: "A" })],
      },
      {
        id: 2,
        nom: "Finales",
        ordre: 2,
        jours: ["J2"],
        groupes: [
          groupe({ id: 20, nom: "Demi 1", nature: "DEMI" }),
          groupe({ id: 21, nom: "Classement 5-6", nature: "MATCH_CLASSEMENT", placeMin: 5 }),
          groupe({ id: 22, nom: "Finale", nature: "FINALE" }),
        ],
      },
    ],
  });
  const m = (p: Partial<Match>): Match => ({
    id: "1",
    date: "2027-05-30T08:00:00.000Z",
    teamA: "A",
    teamB: "B",
    status: "planned",
    scoreA: null,
    scoreB: null,
    ...p,
  });

  it("retrouve le groupe par groupeId, toutes phases confondues", () => {
    expect(groupeDuMatch(s, { groupeId: 21 })?.nom).toBe("Classement 5-6");
    expect(groupeDuMatch(s, { groupeId: 99 })).toBeNull();
    expect(groupeDuMatch(s, { groupeId: null })).toBeNull();
    expect(groupeDuMatch(null, { groupeId: 10 })).toBeNull();
  });

  it("mode graphe : libellé selon la nature", () => {
    expect(libelleGroupeDuMatch(s, m({ groupeId: 10, pouleName: "Poule A" }))).toBe("Poule A");
    expect(libelleGroupeDuMatch(s, m({ groupeId: 20, pouleName: "Demi 1" }))).toBe("Demi-finale 1");
    expect(libelleGroupeDuMatch(s, m({ groupeId: 21 }))).toBe("Match 5e place");
    expect(libelleGroupeDuMatch(s, m({ groupeId: 22, pouleName: "Finale" }))).toBe("Finale");
  });

  it("groupe absent de la structure : repli sur groupeNom", () => {
    expect(libelleGroupeDuMatch(s, m({ groupeId: 99, groupeNom: "Finale" }))).toBe("Finale");
  });

  it("legacy 2026 (sans groupe) : pouleName / pouleCode", () => {
    expect(libelleGroupeDuMatch(null, m({ pouleName: "Poule A", pouleCode: "A" }))).toBe("Poule A");
    expect(libelleGroupeDuMatch(null, m({ pouleCode: "B" }))).toBe("Poule B");
    expect(libelleGroupeDuMatch(null, m({ pouleName: "Carré Or 1" }))).toBe("Carré Or 1");
    expect(libelleGroupeDuMatch(null, m({ pouleName: "Or E" }))).toBe("Poule Or E");
  });

  it("aucun groupe : null", () => {
    expect(libelleGroupeDuMatch(s, m({}))).toBeNull();
  });
});

describe("statuts (R5)", () => {
  it("table unique, accentuée", () => {
    expect(LIBELLE_STATUT).toEqual({
      planned: "À venir",
      ongoing: "En direct",
      finished: "Terminé",
      deleted: "Supprimé",
    });
    expect(libelleStatut("planned")).toBe("À venir");
    expect(libelleStatut("ongoing")).toBe("En direct");
    expect(libelleStatut("finished")).toBe("Terminé");
  });

  it("couleurs : en direct = warning, terminé = info, planifié = muted", () => {
    expect(COULEUR_STATUT.ongoing).toBe("warning");
    expect(COULEUR_STATUT.finished).toBe("info");
    expect(COULEUR_STATUT.planned).toBe("muted");
    expect(COULEUR_STATUT.deleted).toBe("muted");
  });
});
