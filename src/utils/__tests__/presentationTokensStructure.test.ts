import { describe, expect, it } from "vitest";
import {
  buildStructureTokens,
  dateCourteJour,
  libelleJourStructure,
  resolveTokens,
} from "../presentationTokens";
import { structure2027, structureNonPubliee } from "./infosFormule.fixture";

/** Spec ux-infos-coherence-avec-formule R3 (Arch D2) : jetons tirés de la structure. */

const [DIMANCHE, SAMEDI] = structure2027().jours;

describe("libelleJourStructure / dateCourteJour", () => {
  it("français : libellé du back ; anglais : jour calculé depuis la date", () => {
    expect(libelleJourStructure(SAMEDI, "fr")).toBe("Samedi");
    expect(libelleJourStructure(SAMEDI, "en")).toBe("Saturday");
    expect(libelleJourStructure(DIMANCHE, "en")).toBe("Sunday");
  });

  it("français sans libellé du back : jour calculé depuis la date, avec majuscule", () => {
    expect(libelleJourStructure({ ...SAMEDI, libelle: "" }, "fr")).toBe(
      "Samedi",
    );
  });

  it("date invalide : repli sur le libellé, date courte vide", () => {
    const invalide = { ...SAMEDI, date: "pas-une-date" };
    expect(libelleJourStructure(invalide, "en")).toBe("Samedi");
    expect(dateCourteJour(invalide, "fr")).toBe("");
  });

  it("date courte sans décalage de fuseau (lue à midi UTC)", () => {
    expect(dateCourteJour(SAMEDI, "fr")).toBe("29 mai");
    expect(dateCourteJour(SAMEDI, "en")).toBe("29 May");
    expect(dateCourteJour({ ...SAMEDI, date: "2027-01-01" }, "fr")).toBe(
      "1 janvier",
    );
  });
});

describe("buildStructureTokens", () => {
  it("jetons par jour (triés par numéro), en français", () => {
    const t = buildStructureTokens(structure2027(), "fr");
    expect(t["jour1.libelle"]).toBe("Samedi");
    expect(t["jour1.date"]).toBe("samedi 29 mai");
    expect(t["jour1.heureDebut"]).toBe("09:00");
    expect(t["jour1.heureFin"]).toBe("21:35");
    expect(t["jour2.date"]).toBe("dimanche 30 mai");
    expect(t["jour2.heureFin"]).toBe("17:00");
  });

  it("jetons par jour, en anglais", () => {
    const t = buildStructureTokens(structure2027(), "en");
    expect(t["jour1.libelle"]).toBe("Saturday");
    expect(t["jour1.date"]).toBe("Saturday 29 May");
    expect(t["jour2.date"]).toBe("Sunday 30 May");
  });

  it("jetons globaux : nbJours, nbMatchsMin, nbMatchsMax, dureeMatch5v5", () => {
    const t = buildStructureTokens(structure2027(), "fr");
    expect(t.nbJours).toBe("2");
    expect(t.nbMatchsMin).toBe("6");
    expect(t.nbMatchsMax).toBe("7");
    expect(t.dureeMatch5v5).toBe("13");
  });

  it("données absentes : valeurs vides (le jeton restera brut)", () => {
    const t = buildStructureTokens(structureNonPubliee(), "fr");
    expect(t.nbMatchsMin).toBe("");
    expect(t.nbMatchsMax).toBe("");
    expect(t.dureeMatch5v5).toBe("");
    // Les jours restent publics avant publication.
    expect(t["jour1.heureFin"]).toBe("21:35");
    expect(resolveTokens("{{nbMatchsMin}} matchs", t)).toBe(
      "{{nbMatchsMin}} matchs",
    );
  });

  it("back d'avant la feature (matchsParEquipe absent) et aucun jour", () => {
    const s = structure2027({ jours: [] });
    delete (s as { matchsParEquipe?: unknown }).matchsParEquipe;
    const t = buildStructureTokens(s, "fr");
    expect(t.nbJours).toBe("");
    expect(t.nbMatchsMin).toBe("");
    expect(Object.keys(t).some((k) => k.startsWith("jour"))).toBe(false);
  });

  it("structure absente : aucun jeton", () => {
    expect(buildStructureTokens(undefined, "fr")).toEqual({});
    expect(buildStructureTokens(null, "en")).toEqual({});
  });
});

describe("resolveTokens — jetons pointés (R3)", () => {
  it("résout {{jour1.date}}, {{jour1.heureFin}}, {{nbMatchsMin}} dans un texte", () => {
    const t = buildStructureTokens(structure2027(), "fr");
    expect(
      resolveTokens(
        "Du {{jour1.date}} de {{jour1.heureDebut}} à {{ jour1.heureFin }}, {{nbMatchsMin}} à {{nbMatchsMax}} matchs.",
        t,
      ),
    ).toBe("Du samedi 29 mai de 09:00 à 21:35, 6 à 7 matchs.");
  });

  it("jeton pointé inconnu laissé tel quel", () => {
    expect(
      resolveTokens(
        "{{jour9.date}}",
        buildStructureTokens(structure2027(), "fr"),
      ),
    ).toBe("{{jour9.date}}");
  });

  it("les jetons existants sans point restent résolus", () => {
    expect(resolveTokens("{{ville}}", { ville: "Cergy" })).toBe("Cergy");
  });
});
