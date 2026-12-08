import { describe, expect, it } from "vitest";
import { construireProgramme } from "../programmeTournoi";
import { PROGRAMME_TOURNOI_LABELS } from "../programmeTournoiLabels";
import { structure2027, structureNonPubliee } from "./infosFormule.fixture";

/** Spec ux-infos-coherence-avec-formule R1 / CA1 (Arch D3). */

const NBSP = " ";

describe("construireProgramme", () => {
  it("CA1 : ligne des jours exacte, triée par numéro", () => {
    expect(construireProgramme(structure2027(), "fr")?.jours).toBe(
      "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00",
    );
  });

  it("lignes FR : compétition, phases (par ordre), activités, matchs garantis", () => {
    const p = construireProgramme(structure2027(), "fr")!;
    expect(p.lignes).toEqual([
      {
        cle: "competition-5v5",
        libelle: "5v5",
        valeur: "Matchs de 13 min (finales 15 min) — samedi, dimanche",
      },
      {
        cle: "phases",
        libelle: "Phases",
        valeur: `Brassage${NBSP}: samedi · Phases finales${NBSP}: dimanche`,
      },
      {
        cle: "activites",
        libelle: "Activités",
        valeur: `Challenge${NBSP}: samedi · Repas${NBSP}: samedi, dimanche`,
      },
      {
        cle: "matchs-par-equipe",
        libelle: "Matchs par équipe",
        valeur: "6 à 7 matchs garantis",
      },
    ]);
  });

  it("version anglaise", () => {
    const p = construireProgramme(structure2027(), "en")!;
    expect(p.jours).toBe(
      "Saturday 29 May 09:00–21:35 · Sunday 30 May 08:00–17:00",
    );
    expect(p.lignes.map((l) => [l.libelle, l.valeur])).toEqual([
      ["5v5", "13-minute games (finals 15 min) — Saturday, Sunday"],
      ["Stages", "Brassage: Saturday · Phases finales: Sunday"],
      ["Activities", "Challenge: Saturday · Repas: Saturday, Sunday"],
      ["Games per team", "6 to 7 guaranteed games"],
    ]);
  });

  it("planning non publié : jours seuls, aucune ligne", () => {
    const p = construireProgramme(structureNonPubliee(), "fr");
    expect(p).toEqual({
      jours: "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00",
      lignes: [],
    });
  });

  it("sans structure ou sans jour : pas de programme", () => {
    expect(construireProgramme(undefined, "fr")).toBeNull();
    expect(construireProgramme(null, "fr")).toBeNull();
    expect(construireProgramme(structure2027({ jours: [] }), "fr")).toBeNull();
  });

  it("min = max : « 6 matchs garantis »", () => {
    const p = construireProgramme(
      structure2027({ matchsParEquipe: { min: 6, max: 6 } }),
      "fr",
    )!;
    expect(p.lignes.at(-1)?.valeur).toBe("6 matchs garantis");
    const en = construireProgramme(
      structure2027({ matchsParEquipe: { min: 6, max: 6 } }),
      "en",
    )!;
    expect(en.lignes.at(-1)?.valeur).toBe("6 guaranteed games");
  });

  it("lignes omises : sans phase, sans activité, sans matchs par équipe (null ou absent)", () => {
    const s = structure2027({
      phases: [],
      activites: [],
      matchsParEquipe: null,
    });
    expect(construireProgramme(s, "fr")!.lignes.map((l) => l.cle)).toEqual([
      "competition-5v5",
    ]);
    const ancien = structure2027();
    delete (ancien as { matchsParEquipe?: unknown }).matchsParEquipe;
    expect(
      construireProgramme(ancien, "fr")!.lignes.map((l) => l.cle),
    ).not.toContain("matchs-par-equipe");
  });

  it("3v3 sans durée de finale ; finale de même durée non répétée", () => {
    const s = structure2027({
      competitions: [
        {
          type: "5v5",
          dureeMatchMin: 13,
          dureeMatchFinaleMin: 13,
          jours: ["J1"],
        },
        {
          type: "3v3",
          dureeMatchMin: 30,
          dureeMatchFinaleMin: null,
          jours: ["J2"],
        },
      ],
    });
    const lignes = construireProgramme(s, "fr")!.lignes;
    expect(lignes[0]).toEqual({
      cle: "competition-5v5",
      libelle: "5v5",
      valeur: "Matchs de 13 min — samedi",
    });
    expect(lignes[1]).toEqual({
      cle: "competition-3v3",
      libelle: "3v3",
      valeur: "Matchs de 30 min — dimanche",
    });
  });

  it("compétition, phase ou activité sans jour ; code jour inconnu affiché tel quel", () => {
    const s = structure2027({
      competitions: [
        {
          type: "5v5",
          dureeMatchMin: 13,
          dureeMatchFinaleMin: null,
          jours: [],
        },
      ],
      phases: [{ id: 1, nom: "Brassage", ordre: 1, jours: [], groupes: [] }],
      activites: [
        { id: 1, label: "Photo", dureeParEquipeMin: 10, jours: ["J9"] },
      ],
    });
    const valeurs = construireProgramme(s, "fr")!.lignes.map((l) => l.valeur);
    expect(valeurs).toEqual([
      "Matchs de 13 min",
      "Brassage",
      `Photo${NBSP}: J9`,
      "6 à 7 matchs garantis",
    ]);
  });

  it("titres du bloc", () => {
    expect(PROGRAMME_TOURNOI_LABELS.fr.titre).toBe("Programme");
    expect(PROGRAMME_TOURNOI_LABELS.en.titre).toBe("Schedule");
  });
});
