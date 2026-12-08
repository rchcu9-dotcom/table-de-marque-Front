import { describe, expect, it } from "vitest";
import type { Match } from "../../api/match";
import {
  FILTRES_VIDES,
  filtrerMatchs,
  filtresActifs,
  optionsEquipes,
  optionsGroupes,
  optionsJours,
  type FiltresMatchs,
} from "../filtresMatchs";
import { FL, matchsFormuleLocale, structureFormuleLocale } from "./formuleLocale.fixture";
import { match } from "./tournoi5v5.fixture";

/** Spec ux-liste-matchs-mobile — R2, R3, CA2 (Arch D5, D6). */
const S = structureFormuleLocale();
const M = matchsFormuleLocale();
const f = (patch: Partial<FiltresMatchs>): FiltresMatchs => ({ ...FILTRES_VIDES, ...patch });
const ids = (ms: Match[]) => ms.map((m) => m.id);

describe("optionsJours", () => {
  it("jours de la structure, dans l'ordre, libellés en clair", () => {
    expect(optionsJours(S)).toEqual([
      { valeur: "J1", libelle: "Samedi" },
      { valeur: "J2", libelle: "Dimanche" },
    ]);
  });

  it("sans structure : aucune option (le filtre est masqué)", () => {
    expect(optionsJours(null)).toEqual([]);
    expect(optionsJours(undefined)).toEqual([]);
  });
});

describe("optionsGroupes", () => {
  it("un groupe d'options par phase (ordre des phases), groupes dans leur ordre, libellés publics", () => {
    const g = optionsGroupes(S, M);
    expect(g.map((x) => x.libelle)).toEqual(["Phase de poules", "Phase finale"]);
    expect(g[0].options).toEqual([
      { valeur: `phase:${FL.PHASE_POULES}`, libelle: "Toute la phase Phase de poules" },
      { valeur: `groupe:${FL.POULE_A}`, libelle: "Poule A" },
      { valeur: `groupe:${FL.POULE_B}`, libelle: "Poule B" },
    ]);
    expect(g[1].options.map((o) => o.libelle)).toEqual([
      "Toute la phase Phase finale",
      "Demi-finale 1",
      "Demi-finale 2",
      "Match 11e place",
      "Match 9e place",
      "Match 7e place",
      "Match 5e place",
      "Petite finale",
      "Finale",
    ]);
  });

  it("n'affiche que les groupes ayant au moins un match ; « Toute la phase » seulement à partir de 2 groupes", () => {
    const seulementPouleAEtFinale = M.filter((m) => m.groupeId === FL.POULE_A || m.groupeId === FL.FINALE);
    const g = optionsGroupes(S, seulementPouleAEtFinale);
    expect(g).toEqual([
      { libelle: "Phase de poules", options: [{ valeur: `groupe:${FL.POULE_A}`, libelle: "Poule A" }] },
      { libelle: "Phase finale", options: [{ valeur: `groupe:${FL.FINALE}`, libelle: "Finale" }] },
    ]);
  });

  it("legacy (aucun match rattaché à un groupe) : liste plate des poules, triée, sans doublon", () => {
    const legacy = [
      match({ id: "1", date: "2026-05-23T08:00:00Z", teamA: "A", teamB: "B", pouleName: "Poule B" }),
      match({ id: "2", date: "2026-05-23T09:00:00Z", teamA: "C", teamB: "D", pouleName: "Poule A" }),
      match({ id: "3", date: "2026-05-23T10:00:00Z", teamA: "E", teamB: "F", pouleCode: "Carré Or" }),
      match({ id: "4", date: "2026-05-23T11:00:00Z", teamA: "G", teamB: "H", pouleName: "Poule A" }),
    ];
    expect(optionsGroupes(null, legacy)).toEqual([
      {
        libelle: null,
        options: [
          { valeur: "poule:carré or", libelle: "Carré Or" },
          { valeur: "poule:poule a", libelle: "Poule A" },
          { valeur: "poule:poule b", libelle: "Poule B" },
        ],
      },
    ]);
  });

  it("groupeId inconnu de la structure : repli legacy", () => {
    const orphelin = [match({ id: "1", date: "2027-05-29T08:00:00Z", teamA: "A", teamB: "B", groupeId: 999, pouleName: "Poule Z" })];
    expect(optionsGroupes(S, orphelin)).toEqual([{ libelle: null, options: [{ valeur: "poule:poule z", libelle: "Poule Z" }] }]);
  });

  it("ni groupe ni poule : aucune option (le filtre est masqué)", () => {
    expect(optionsGroupes(S, [match({ id: "1", date: "2027-05-29T08:00:00Z", teamA: "A", teamB: "B" })])).toEqual([]);
  });
});

describe("optionsEquipes", () => {
  it("12 équipes réelles, triées à la française, sans les équipes à déterminer", () => {
    const o = optionsEquipes(M);
    expect(o).toHaveLength(12);
    expect(o.map((x) => x.libelle)).toEqual([...o.map((x) => x.libelle)].sort(new Intl.Collator("fr").compare));
    expect(o.some((x) => /^\d+(er|e) |^Vainqueur|^Perdant/.test(x.libelle))).toBe(false);
    expect(o).toContainEqual({ valeur: "les comètes de meudon-la-forêt", libelle: "Les Comètes de Meudon-la-Forêt" });
  });
});

describe("filtrerMatchs", () => {
  it("sans filtre : tous les matchs, ordre conservé", () => {
    expect(ids(filtrerMatchs(M, S, FILTRES_VIDES))).toEqual(ids(M));
  });

  it("CA2 : « Dimanche » → 14 matchs (6 de poule + 8 de phase finale)", () => {
    const dimanche = filtrerMatchs(M, S, f({ jour: "J2" }));
    expect(dimanche).toHaveLength(14);
    expect(dimanche.filter((m) => m.phaseId === FL.PHASE_POULES)).toHaveLength(6);
    expect(dimanche.filter((m) => m.phaseId === FL.PHASE_FINALES)).toHaveLength(8);
    expect(filtrerMatchs(M, S, f({ jour: "J1" }))).toHaveLength(24);
  });

  it("jour choisi sans structure : aucun match (jour non calculable)", () => {
    expect(filtrerMatchs(M, null, f({ jour: "J2" }))).toEqual([]);
  });

  it("groupe : uniquement les matchs du groupe", () => {
    expect(filtrerMatchs(M, S, f({ groupe: `groupe:${FL.POULE_A}` }))).toHaveLength(15);
    expect(ids(filtrerMatchs(M, S, f({ groupe: `groupe:${FL.FINALE}` })))).toEqual(["F8"]);
  });

  it("phase : par `phaseId` ou par appartenance du groupe à la phase", () => {
    expect(filtrerMatchs(M, S, f({ groupe: `phase:${FL.PHASE_FINALES}` }))).toHaveLength(8);
    const sansPhaseId = M.map((m) => ({ ...m, phaseId: null }));
    expect(filtrerMatchs(sansPhaseId, S, f({ groupe: `phase:${FL.PHASE_POULES}` }))).toHaveLength(30);
    // Sans structure ni phaseId : la phase est introuvable.
    expect(filtrerMatchs(sansPhaseId, null, f({ groupe: `phase:${FL.PHASE_POULES}` }))).toEqual([]);
  });

  it("legacy `poule:` : comparaison du libellé de poule, insensible à la casse", () => {
    const legacy = [
      match({ id: "1", date: "2026-05-23T08:00:00Z", teamA: "A", teamB: "B", pouleName: "Poule A" }),
      match({ id: "2", date: "2026-05-23T09:00:00Z", teamA: "C", teamB: "D", pouleCode: "Poule B" }),
    ];
    expect(ids(filtrerMatchs(legacy, null, f({ groupe: "poule:poule a" })))).toEqual(["1"]);
    expect(ids(filtrerMatchs(legacy, null, f({ groupe: "poule:poule b" })))).toEqual(["2"]);
  });

  it("équipe : à domicile ou à l'extérieur, insensible à la casse", () => {
    const r = filtrerMatchs(M, S, f({ equipe: "rennes" }));
    expect(r).toHaveLength(5);
    expect(r.every((m) => m.teamA === "Rennes" || m.teamB === "Rennes")).toBe(true);
    expect(filtrerMatchs(M, S, f({ equipe: "RENNES" }))).toHaveLength(5);
  });

  it("filtres combinés : jour + groupe + équipe", () => {
    const r = filtrerMatchs(M, S, f({ jour: "J2", groupe: `groupe:${FL.POULE_B}`, equipe: "les comètes de meudon-la-forêt" }));
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((m) => m.groupeId === FL.POULE_B && m.date.startsWith("2027-05-30"))).toBe(true);
  });

  describe("recherche (R2)", () => {
    it("sans accent ni casse : « cometes » trouve « Les Comètes… »", () => {
      expect(filtrerMatchs(M, S, f({ q: "cometes" }))).toHaveLength(5);
    });

    it("par libellé affiché d'une équipe à déterminer (« 1er Poule A »)", () => {
      expect(ids(filtrerMatchs(M, S, f({ q: "1er poule a" })))).toEqual(["F1"]);
    });

    it("par jour (« dimanche ») : via le créneau", () => {
      expect(filtrerMatchs(M, S, f({ q: "dimanche" }))).toHaveLength(14);
    });

    it("par libellé de groupe (« demi-finale ») et par numéro de match", () => {
      expect(ids(filtrerMatchs(M, S, f({ q: "demi-finale" })))).toEqual(["F1", "F2"]);
      expect(ids(filtrerMatchs(M, S, f({ q: "F8" })))).toEqual(["F8"]);
    });

    it("par statut affiché (« terminé ») et brut (« finished »)", () => {
      const joue = matchsFormuleLocale({ samediJoue: true });
      expect(filtrerMatchs(joue, S, f({ q: "termine" }))).toHaveLength(24);
      expect(filtrerMatchs(joue, S, f({ q: "finished" }))).toHaveLength(24);
    });

    it("espaces seuls : pas de filtrage", () => {
      expect(filtrerMatchs(M, S, f({ q: "   " }))).toHaveLength(M.length);
    });

    it("recherche + filtre : intersection", () => {
      expect(ids(filtrerMatchs(M, S, f({ q: "finale", jour: "J1" })))).toEqual([]);
    });
  });
});

describe("filtresActifs", () => {
  it("faux sans filtre ni recherche (espaces ignorés), vrai sinon", () => {
    expect(filtresActifs(FILTRES_VIDES)).toBe(false);
    expect(filtresActifs(f({ q: "  " }))).toBe(false);
    expect(filtresActifs(f({ q: "x" }))).toBe(true);
    expect(filtresActifs(f({ jour: "J1" }))).toBe(true);
    expect(filtresActifs(f({ groupe: "groupe:1" }))).toBe(true);
    expect(filtresActifs(f({ equipe: "rennes" }))).toBe(true);
  });
});
