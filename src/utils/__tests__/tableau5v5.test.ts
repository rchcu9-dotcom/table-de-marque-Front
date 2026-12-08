import { describe, expect, it } from "vitest";
import {
  construireSections,
  estGroupePoule,
  estModeGraphe,
  filtrerSections,
  groupeContientEquipe,
  jourDuMatch,
  libelleNature,
  libellePlaces,
  phaseInitiale,
  sectionDuJour,
} from "../tableau5v5";
import type { NatureGroupe } from "../../api/tournoi";
import {
  classementsGraphe,
  G,
  groupe,
  jour,
  match,
  matchsGraphe,
  phase,
  PHASE_FINALES,
  PHASE_POULES,
  structure,
  structure2026Legacy,
  structureGraphe,
} from "./tournoi5v5.fixture";

// Spec tournoi-5v5-selon-formule-sportive — Arch A7 à A10.

describe("estModeGraphe (A7)", () => {
  it("vrai si au moins un match 5v5 porte un groupeId présent dans la structure", () => {
    expect(estModeGraphe(structureGraphe(), matchsGraphe())).toBe(true);
  });

  it("faux sans structure, sans matchs, ou sans groupe positif (fixture 2026 legacy)", () => {
    expect(estModeGraphe(undefined, matchsGraphe())).toBe(false);
    expect(estModeGraphe(null, matchsGraphe())).toBe(false);
    expect(estModeGraphe(structureGraphe(), [])).toBe(false);
    expect(estModeGraphe(structureGraphe(), null)).toBe(false);
    expect(estModeGraphe(structure2026Legacy(), matchsGraphe())).toBe(false);
  });

  it("faux si les matchs n'ont pas de groupeId (édition confirmée avant la feature)", () => {
    const matchs = matchsGraphe().map((m) => ({ ...m, groupeId: null }));
    expect(estModeGraphe(structureGraphe(), matchs)).toBe(false);
  });

  it("faux si les groupeId ne sont pas dans la structure (édition publique ≠ édition confirmée)", () => {
    const matchs = matchsGraphe().map((m) => ({ ...m, groupeId: 9000 + Number(m.id) }));
    expect(estModeGraphe(structureGraphe(), matchs)).toBe(false);
  });

  it("ignore les matchs 3v3 et challenge rattachés", () => {
    const matchs = [match({ id: "x", date: "2027-05-15T08:00:00Z", teamA: "a", teamB: "b", competitionType: "3v3", groupeId: G.POULE_1 })];
    expect(estModeGraphe(structureGraphe(), matchs)).toBe(false);
    matchs[0].competitionType = "challenge";
    expect(estModeGraphe(structureGraphe(), matchs)).toBe(false);
  });
});

describe("libelleNature", () => {
  const cas: [NatureGroupe, string][] = [
    ["POULE", "Poule"],
    ["POULE_CLASSEMENT", "Poule de classement"],
    ["FINALE", "Finale"],
    ["PETITE_FINALE", "Petite finale"],
    ["DEMI", "Demi-finale"],
    ["QUART", "Quart de finale"],
    ["HUITIEME", "Huitième de finale"],
    ["TOUR_CLASSEMENT", "Tour de classement"],
    ["MATCH_CLASSEMENT", "Match de classement"],
  ];
  it.each(cas)("%s → %s", (nature, libelle) => {
    expect(libelleNature(nature, nature === "POULE" || nature === "POULE_CLASSEMENT" ? "CHAMPIONNAT" : "MATCH_UNIQUE")).toBe(libelle);
  });

  it("ronde suisse (CA2) : badge « Ronde suisse »", () => {
    expect(libelleNature("POULE", "RONDE_SUISSE")).toBe("Ronde suisse");
    expect(libelleNature("POULE_CLASSEMENT", "RONDE_SUISSE")).toBe("Ronde suisse de classement");
  });

  it("nature inconnue (legacy) → chaîne vide", () => {
    expect(libelleNature(null)).toBe("");
    expect(libelleNature(undefined, null)).toBe("");
  });
});

describe("libellePlaces", () => {
  it("places inconnues → null", () => {
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "DEMI", placeMin: null, placeMax: 4 }))).toBeNull();
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "DEMI", placeMin: 1 }))).toBeNull();
  });

  it("poule de brassage : jamais de places affichées", () => {
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "POULE", placeMin: 1, placeMax: 12 }))).toBeNull();
  });

  it("finale, petite finale, match de classement : « Match pour la Ne place »", () => {
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "FINALE", placeMin: 1, placeMax: 2 }))).toBe("Match pour la 1re place");
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "PETITE_FINALE", placeMin: 3, placeMax: 4 }))).toBe("Match pour la 3e place");
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "MATCH_CLASSEMENT", placeMin: 5, placeMax: 6 }))).toBe("Match pour la 5e place");
  });

  it("poule de classement, tour de classement, demi : « Places 5 à 8 » (CA4)", () => {
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "POULE_CLASSEMENT", placeMin: 5, placeMax: 8 }))).toBe("Places 5 à 8");
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "TOUR_CLASSEMENT", placeMin: 5, placeMax: 8 }))).toBe("Places 5 à 8");
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "DEMI", placeMin: 1, placeMax: 4 }))).toBe("Places 1 à 4");
  });

  it("place unique : « 1re place » / « 7e place »", () => {
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "POULE_CLASSEMENT", placeMin: 1, placeMax: 1 }))).toBe("1re place");
    expect(libellePlaces(groupe({ id: 1, nom: "x", nature: "MATCH_CLASSEMENT", placeMin: 7, placeMax: 7 }))).toBe("7e place");
  });
});

describe("estGroupePoule", () => {
  it("selon la nature quand elle est connue", () => {
    expect(estGroupePoule(groupe({ id: 1, nom: "x", nature: "POULE" }))).toBe(true);
    expect(estGroupePoule(groupe({ id: 1, nom: "x", nature: "POULE_CLASSEMENT" }))).toBe(true);
    expect(estGroupePoule(groupe({ id: 1, nom: "x", nature: "FINALE", nbPlaces: 2 }))).toBe(false);
  });
  it("sans nature : un groupe de 2 places est un match unique, sinon une poule", () => {
    expect(estGroupePoule(groupe({ id: 1, nom: "x", nbPlaces: 2 }))).toBe(false);
    expect(estGroupePoule(groupe({ id: 1, nom: "x", nbPlaces: 4 }))).toBe(true);
    expect(estGroupePoule(groupe({ id: 1, nom: "x" }))).toBe(true);
  });
});

describe("construireSections (A3 ergonomie R3, CA1)", () => {
  const sections = construireSections(structureGraphe(), matchsGraphe());

  it("une section par phase ayant des matchs, dans l'ordre phase.ordre croissant (R3)", () => {
    expect(sections.map((s) => s.phaseId)).toEqual([PHASE_POULES, PHASE_FINALES]);
    expect(sections.map((s) => s.nom)).toEqual(["Phase de poules", "Tableau final"]);
  });

  it("titre = nom de phase + libellés des jours de ses matchs", () => {
    expect(sections[1].titre).toBe("Tableau final — Dimanche");
    expect(sections[0].titre).toBe("Phase de poules — Samedi");
    expect(sections[0].jours).toEqual(["J1"]);
  });

  it("4 cartes « Poule » dans l'ordre des groupes", () => {
    const poules = sections[0].groupes;
    expect(poules.map((c) => c.groupe.nom)).toEqual(["Groupe 1", "Groupe 2", "Groupe 3", "Groupe 4"]);
    expect(poules.every((c) => c.badge === "Poule")).toBe(true);
    expect(poules.every((c) => c.libellePlaces === null)).toBe(true);
  });

  it("tableau final ordonné par nature : demis, match de classement, petite finale, finale", () => {
    const cartes = sections[1].groupes;
    expect(cartes.map((c) => c.groupe.id)).toEqual([G.DEMI_1, G.DEMI_2, G.MATCH_5, G.PETITE_FINALE, G.FINALE]);
    expect(cartes.map((c) => c.badge)).toEqual(["Demi-finale", "Demi-finale", "Match de classement", "Petite finale", "Finale"]);
    expect(cartes.find((c) => c.groupe.id === G.FINALE)!.libellePlaces).toBe("Match pour la 1re place");
    expect(cartes.find((c) => c.groupe.id === G.PETITE_FINALE)!.libellePlaces).toBe("Match pour la 3e place");
  });

  it("matchs d'un groupe triés par heure", () => {
    const s = construireSections(structureGraphe(), [
      match({ id: "b", date: "2027-05-15T10:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
      match({ id: "a", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "z", groupeId: G.POULE_1 }),
    ]);
    expect(s[0].groupes[0].matchs.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("groupes sans match (ronde suisse jamais générée) et matchs 3v3 / orphelins ignorés", () => {
    const s = construireSections(structureGraphe(), [
      match({ id: "1", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_2 }),
      match({ id: "2", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1, competitionType: "3v3" }),
      match({ id: "3", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: 777 }),
      match({ id: "4", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y" }),
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].groupes.map((c) => c.groupe.id)).toEqual([G.POULE_2]);
  });

  it("phase sur plusieurs jours : une seule section, jours dans l'ordre de l'édition", () => {
    const st = structureGraphe({ jours4: true });
    const s = construireSections(st, [
      match({ id: "1", date: "2027-05-17T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
      match({ id: "2", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_2 }),
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].jours).toEqual(["J1", "J3"]);
    expect(s[0].titre).toBe("Phase de poules — Samedi · Lundi");
  });

  it("date hors jours de l'édition : repli sur les jours de la phase", () => {
    const s = construireSections(structureGraphe(), [
      match({ id: "1", date: "2030-01-01T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.DEMI_1 }),
    ]);
    expect(s[0].jours).toEqual(["J2"]);
    expect(s[0].titre).toBe("Tableau final — Dimanche");
  });

  it("sans aucun jour connu : titre = nom de phase seul", () => {
    const st = structure({
      phases: [phase({ id: 5, nom: "Unique", ordre: 1, groupes: [groupe({ id: 50, nom: "G", nature: "POULE" })] })],
    });
    const s = construireSections(st, [match({ id: "1", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: 50 })]);
    expect(s[0].titre).toBe("Unique");
  });

  it("élimination directe à 8 (CA3) : 4 quarts, 2 demis, finale — dans cet ordre", () => {
    const groupes = [
      groupe({ id: 107, nom: "Finale", ordre: 7, nature: "FINALE", nbPlaces: 2 }),
      groupe({ id: 105, nom: "Demi A", ordre: 5, nature: "DEMI", nbPlaces: 2 }),
      groupe({ id: 106, nom: "Demi B", ordre: 6, nature: "DEMI", nbPlaces: 2 }),
      ...[1, 2, 3, 4].map((i) => groupe({ id: 100 + i, nom: `Quart ${i}`, ordre: i, nature: "QUART", nbPlaces: 2 })),
    ];
    const st = structure({
      jours: [jour("J1", 1, "2027-05-15", "Samedi")],
      phases: [phase({ id: 9, nom: "Élimination", ordre: 1, groupes })],
    });
    const matchs = groupes.map((g) => match({ id: String(g.id), date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: g.id }));
    const badges = construireSections(st, matchs)[0].groupes.map((c) => c.badge);
    expect(badges).toEqual([
      "Quart de finale",
      "Quart de finale",
      "Quart de finale",
      "Quart de finale",
      "Demi-finale",
      "Demi-finale",
      "Finale",
    ]);
  });
});

describe("groupeContientEquipe / filtrerSections (A10, CA8)", () => {
  const sections = construireSections(structureGraphe(), matchsGraphe());
  const classements = classementsGraphe();

  it("équipe dans les matchs (nom normalisé)", () => {
    const carte = sections[0].groupes[0];
    expect(groupeContientEquipe(carte, "  rennes ", undefined)).toBe(true);
    expect(groupeContientEquipe(carte, "Paris", undefined)).toBe(false);
  });

  it("équipe présente seulement dans le classement du groupe", () => {
    const carte = { ...sections[0].groupes[0], matchs: [] };
    expect(groupeContientEquipe(carte, "Brest", classements[0])).toBe(true);
    expect(groupeContientEquipe(carte, "Brest", undefined)).toBe(false);
  });

  it("équipe vide : tout passe", () => {
    expect(groupeContientEquipe(sections[0].groupes[0], "  ", undefined)).toBe(true);
  });

  it("équipe suivie : seules ses cartes restent, sections vides retirées (demis non résolus masqués)", () => {
    const f = filtrerSections(sections, { phaseId: null, equipe: "Rennes", classements });
    expect(f.map((s) => s.phaseId)).toEqual([PHASE_POULES]);
    expect(f[0].groupes.map((c) => c.groupe.id)).toEqual([G.POULE_1]);
  });

  it("équipe suivie après résolution : sa demi apparaît", () => {
    const resolues = construireSections(structureGraphe(), matchsGraphe({ resolus: true }));
    const f = filtrerSections(resolues, { phaseId: null, equipe: "Rennes", classements });
    expect(f.map((s) => s.phaseId)).toEqual([PHASE_POULES, PHASE_FINALES]);
    expect(f[1].groupes.map((c) => c.groupe.id)).toEqual([G.DEMI_1]);
  });

  it("filtre de phase : seule la phase choisie ; null = toutes (CA6)", () => {
    expect(filtrerSections(sections, { phaseId: PHASE_POULES, equipe: null, classements }).map((s) => s.phaseId)).toEqual([PHASE_POULES]);
    expect(filtrerSections(sections, { phaseId: null, equipe: null, classements })).toHaveLength(2);
  });
});

describe("phaseInitiale / sectionDuJour / jourDuMatch (A9)", () => {
  const st = structureGraphe();
  const sections = construireSections(st, matchsGraphe());

  it("phaseInitiale = phase du groupe du match focus", () => {
    const demi = matchsGraphe().find((m) => m.id === "11")!;
    expect(phaseInitiale(sections, demi)).toBe(PHASE_FINALES);
    expect(phaseInitiale(sections, matchsGraphe()[0])).toBe(PHASE_POULES);
  });

  it("phaseInitiale = null sans focus, sans groupeId ou groupe non affiché", () => {
    expect(phaseInitiale(sections, null)).toBeNull();
    expect(phaseInitiale(sections, undefined)).toBeNull();
    expect(phaseInitiale(sections, match({ id: "z", date: "", teamA: "a", teamB: "b" }))).toBeNull();
    expect(phaseInitiale(sections, match({ id: "z", date: "", teamA: "a", teamB: "b", groupeId: 777 }))).toBeNull();
  });

  it("sectionDuJour = première section affichée contenant le jour", () => {
    expect(sectionDuJour(sections, "J2")).toBe(PHASE_FINALES);
    expect(sectionDuJour(sections, "J1")).toBe(PHASE_POULES);
    expect(sectionDuJour(sections, "J9")).toBeNull();
  });

  it("jourDuMatch = code du jour d'après la date (jamais match.jour)", () => {
    expect(jourDuMatch(st, match({ id: "z", date: "2027-05-16T09:00:00Z", teamA: "a", teamB: "b", jour: "J3" }))).toBe("J2");
    expect(jourDuMatch(st, null)).toBeNull();
    expect(jourDuMatch(null, matchsGraphe()[0])).toBeNull();
  });
});
