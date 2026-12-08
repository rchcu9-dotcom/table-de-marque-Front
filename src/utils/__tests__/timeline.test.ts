import { describe, expect, it } from "vitest";
import type { Match } from "../../api/match";
import { construireTimeline, libellePhaseMatch, type FiltresTimeline } from "../timeline";
import { fusionnerPlanning } from "../planningItems";
import { creneauxLocaux, matchsLocaux, structureLocale } from "./ficheEquipe.fixture";
import { match as matchBase } from "./tournoi5v5.fixture";

const match = (p: Partial<Match>): Match =>
  matchBase({ id: "m", teamA: "Rennes", teamB: "Paris", date: "2027-05-29T07:00:00.000Z", ...p });

/** Passe UX 2026-12-06, lot A5 (spec ux-planning-calendaire-et-timeline R4). */

const S = structureLocale();
const elements = () => fusionnerPlanning(S, matchsLocaux(), creneauxLocaux());
const filtres = (f: Partial<FiltresTimeline> = {}): FiltresTimeline => ({
  jour: "J1",
  badges: null,
  estEquipeSuivie: null,
  ...f,
});
const resume = (t: ReturnType<typeof construireTimeline>) =>
  t.map((c) => [c.debut, c.phase, c.elements.map((e) => e.id)]);

describe("libellePhaseMatch", () => {
  it("phaseNom de la structure, majuscule initiale", () => {
    expect(libellePhaseMatch(match({ phaseNom: "brassage", phase: "qualification" }))).toBe("Brassage");
  });

  it("R4 — nom de la structure gardé tel quel (« Demi-finales et classement »), seule l'initiale est forcée", () => {
    expect(libellePhaseMatch(match({ phaseNom: "Demi-finales et classement", phase: "finales" }))).toBe(
      "Demi-finales et classement",
    );
    expect(libellePhaseMatch(match({ phaseNom: "demi-finales et classement" }))).toBe("Demi-finales et classement");
  });

  it("repli sur phase legacy, puis null", () => {
    expect(libellePhaseMatch(match({ phase: "finales" }))).toBe("Finales");
    expect(libellePhaseMatch(match({ phaseNom: "  ", phase: null }))).toBeNull();
    expect(libellePhaseMatch(match({}))).toBeNull();
  });
});

describe("construireTimeline", () => {
  it("samedi : matchs et activités regroupés par heure, chronologique, une seule phase", () => {
    expect(resume(construireTimeline(S, elements(), filtres()))).toEqual([
      ["2027-05-29T07:00:00.000Z", "Brassage", ["match-1"]],
      ["2027-05-29T08:00:00.000Z", null, ["match-6", "match-7"]],
      ["2027-05-29T08:10:00.000Z", null, ["activite-101"]],
      ["2027-05-29T09:00:00.000Z", null, ["match-2"]],
      ["2027-05-29T10:00:00.000Z", null, ["activite-203"]],
      ["2027-05-29T10:40:00.000Z", null, ["activite-201"]],
      ["2027-05-29T12:00:00.000Z", null, ["match-3"]],
    ]);
  });

  it("dimanche : phase affichée à chaque changement seulement", () => {
    const t = construireTimeline(S, elements(), filtres({ jour: "J2" }));
    expect(t.filter((c) => c.phase).map((c) => [c.debut, c.phase])).toEqual([
      ["2027-05-30T06:00:00.000Z", "Brassage"],
      ["2027-05-30T09:02:00.000Z", "Phases finales"],
    ]);
  });

  it("un créneau d'activité seul n'affiche pas de phase et ne la réinitialise pas", () => {
    const t = construireTimeline(S, elements(), filtres({ jour: "J2" }));
    const repas = t.find((c) => c.elements.some((e) => e.id === "activite-202"))!;
    expect(repas.phase).toBeNull();
    // Demi 2 (09:35) après le repas (09:20) : même phase que la demi 1, pas de nouvelle étiquette.
    expect(t.find((c) => c.debut === "2027-05-30T09:35:00.000Z")!.phase).toBeNull();
  });

  it("même heure : matchs d'abord, puis activités", () => {
    const decale = creneauxLocaux().map((c) => (c.id === 101 ? { ...c, debut: "2027-05-29T08:00:00+00:00" } : c));
    const t = construireTimeline(S, fusionnerPlanning(S, matchsLocaux(), decale), filtres());
    expect(t.find((c) => c.debut === "2027-05-29T08:00:00.000Z")!.elements.map((e) => e.id)).toEqual([
      "match-6",
      "match-7",
      "activite-101",
    ]);
  });

  it("clés ISO normalisées : « +00:00 » et « .000Z » dans le même créneau", () => {
    const decale = creneauxLocaux().map((c) => (c.id === 101 ? { ...c, debut: "2027-05-29T09:00:00+02:00" } : c));
    const t = construireTimeline(S, fusionnerPlanning(S, matchsLocaux(), decale), filtres());
    expect(t[0].elements.map((e) => e.id)).toEqual(["match-1", "activite-101"]);
  });

  it("filtre de type : badges actifs seulement", () => {
    const t = construireTimeline(S, elements(), filtres({ badges: new Set(["activite:2"]) }));
    expect(t.flatMap((c) => c.elements.map((e) => e.id))).toEqual(["activite-203", "activite-201"]);
    expect(construireTimeline(S, elements(), filtres({ badges: new Set() }))).toEqual([]);
  });

  it("équipe suivie : filtre les activités, garde tous les matchs", () => {
    const t = construireTimeline(S, elements(), filtres({ estEquipeSuivie: (n) => n === "Champigny" }));
    const ids = t.flatMap((c) => c.elements.map((e) => e.id));
    expect(ids).not.toContain("activite-203");
    expect(ids).toContain("activite-201");
    expect(ids).toContain("match-7"); // Lyon–Metz
  });

  it("jour null : tous les jours", () => {
    expect(construireTimeline(S, elements(), filtres({ jour: null })).flatMap((c) => c.elements)).toHaveLength(
      elements().length,
    );
  });

  it("sans structure : jour du match (`jour`) en repli", () => {
    const m: Match[] = [match({ id: "a", date: "2026-05-23T09:00:00.000Z", jour: "J1" }), match({ id: "b", date: "2026-05-24T09:00:00.000Z", jour: "J2" })];
    const t = construireTimeline(null, fusionnerPlanning(null, m, []), filtres());
    expect(t.flatMap((c) => c.elements.map((e) => e.id))).toEqual(["match-a"]);
  });

  it("date invalide ignorée", () => {
    const m = [match({ id: "x", date: "pas une date", jour: "J1" })];
    expect(construireTimeline(null, fusionnerPlanning(null, m, []), filtres())).toEqual([]);
  });
});
