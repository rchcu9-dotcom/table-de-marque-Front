import { describe, expect, it } from "vitest";
import type { CreneauActivitePublic } from "../../../api/tournoi";
import { jour, structure } from "../../../utils/__tests__/tournoi5v5.fixture";
import { challengeEntierementVide, messageChallengeVide, type SectionsChallenge } from "../challengeEtatVide";

// Spec ux-etats-vides-et-microcopie — R1 / CA1 (Arch D1).

const VIDE: SectionsChallenge = {
  enCeMoment: 0,
  finalesJoueur: 0,
  finalesGardien: 0,
  evaluationJoueur: 0,
  evaluationGardien: 0,
};

const STRUCTURE = structure({
  challenge: true,
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
});

function creneau(partial: Partial<CreneauActivitePublic> & Pick<CreneauActivitePublic, "debut">): CreneauActivitePublic {
  return {
    id: 1,
    activiteId: 5,
    activiteLabel: "Challenge",
    jour: "J1",
    fin: partial.debut,
    equipeId: 7,
    equipeNom: "Rennes",
    ...partial,
  };
}

describe("challengeEntierementVide", () => {
  it("vrai quand toutes les sections sont à 0", () => {
    expect(challengeEntierementVide(VIDE)).toBe(true);
  });

  it.each(Object.keys(VIDE) as (keyof SectionsChallenge)[])("faux dès que « %s » a un élément", (cle) => {
    expect(challengeEntierementVide({ ...VIDE, [cle]: 1 })).toBe(false);
  });
});

describe("messageChallengeVide", () => {
  const AVANT = new Date("2027-05-20T10:00:00+02:00");

  it("premier créneau challenge à venir → « Le challenge commence samedi 29 mai à 09:30 »", () => {
    const creneaux = [
      creneau({ id: 2, debut: "2027-05-29T11:00:00+02:00" }),
      creneau({ id: 1, debut: "2027-05-29T09:30:00+02:00" }),
    ];
    expect(messageChallengeVide(STRUCTURE, creneaux, AVANT)).toBe("Le challenge commence samedi 29 mai à 09:30");
  });

  it("ignore les créneaux qui ne sont pas du challenge (repas plus tôt)", () => {
    const creneaux = [
      creneau({ id: 1, activiteLabel: "Repas", debut: "2027-05-29T08:00:00+02:00" }),
      creneau({ id: 2, activiteLabel: "Atelier CHALLENGE joueurs", debut: "2027-05-30T10:15:00+02:00" }),
    ];
    expect(messageChallengeVide(STRUCTURE, creneaux, AVANT)).toBe("Le challenge commence dimanche 30 mai à 10:15");
  });

  it("le jour vient de la structure, en minuscules", () => {
    const s = structure({ jours: [jour("J1", 1, "2027-05-29", "Journée Challenge")] });
    const msg = messageChallengeVide(s, [creneau({ debut: "2027-05-29T09:30:00+02:00" })], AVANT);
    expect(msg).toBe("Le challenge commence journée challenge 29 mai à 09:30");
  });

  it("sans structure, repli sur le jour de semaine", () => {
    const msg = messageChallengeVide(null, [creneau({ debut: "2027-05-29T09:30:00+02:00" })], AVANT);
    expect(msg).toBe("Le challenge commence samedi 29 mai à 09:30");
  });

  it("premier créneau passé, aucun résultat → « Les premiers résultats du challenge arrivent bientôt »", () => {
    const pendant = new Date("2027-05-29T10:00:00+02:00");
    const msg = messageChallengeVide(STRUCTURE, [creneau({ debut: "2027-05-29T09:30:00+02:00" })], pendant);
    expect(msg).toBe("Les premiers résultats du challenge arrivent bientôt");
  });

  it("créneau qui commence exactement maintenant → considéré comme commencé", () => {
    const debut = "2027-05-29T09:30:00+02:00";
    expect(messageChallengeVide(STRUCTURE, [creneau({ debut })], new Date(debut))).toBe(
      "Les premiers résultats du challenge arrivent bientôt",
    );
  });

  it("aucun créneau challenge publié → « Le programme du challenge sera publié prochainement »", () => {
    expect(messageChallengeVide(STRUCTURE, [], AVANT)).toBe("Le programme du challenge sera publié prochainement");
    expect(
      messageChallengeVide(STRUCTURE, [creneau({ activiteLabel: "Repas", debut: "2027-05-29T12:00:00+02:00" })], AVANT),
    ).toBe("Le programme du challenge sera publié prochainement");
  });

  it("ne modifie pas le tableau de créneaux reçu", () => {
    const creneaux = [
      creneau({ id: 2, debut: "2027-05-29T11:00:00+02:00" }),
      creneau({ id: 1, debut: "2027-05-29T09:30:00+02:00" }),
    ];
    messageChallengeVide(STRUCTURE, creneaux, AVANT);
    expect(creneaux.map((c) => c.id)).toEqual([2, 1]);
  });
});
