import { describe, expect, it } from "vitest";
import { construireSections, filtrerParJour, filtrerSections, jourInitial5v5 } from "../tableau5v5";
import { jourDeDate } from "../structureTournoi";
import { FL, FL_SEPAREES, matchsFormuleLocale, structureFormuleLocale } from "./formuleLocale.fixture";
import { G, match, matchsGraphe, PHASE_FINALES, PHASE_POULES, structure, structureGraphe } from "./tournoi5v5.fixture";

// Spec ux-page-tournoi-5v5-ergonomie — R2 (filtre jour), R3 (ordre), Arch A2/A3.

const st = structureFormuleLocale();
const sections = construireSections(st, matchsFormuleLocale());
const sam = (iso: string) => jourDeDate(st, iso) === "J1";

describe("construireSections — ordre chronologique (R3, CA3)", () => {
  it("formule locale : phase de poules puis phase finale", () => {
    expect(sections.map((s) => s.phaseId)).toEqual([FL.PHASE_POULES, FL.PHASE_FINALES]);
  });

  it("phases scindées : « Demi-finales et classement » avant « Finales », même filtré sur dimanche + Toutes", () => {
    const s3 = structureFormuleLocale({ finalesSeparees: true });
    const toutes = construireSections(s3, matchsFormuleLocale());
    expect(toutes.map((s) => s.nom)).toEqual(["Phase de poules", "Demi-finales et classement", "Finales"]);
    const dimanche = filtrerSections(filtrerParJour(s3, toutes, "J2"), { phaseId: null, equipe: null, classements: [] });
    expect(dimanche.map((s) => s.phaseId)).toEqual([FL.PHASE_POULES, FL_SEPAREES.PHASE_DEMIS, FL_SEPAREES.PHASE_FINALES]);
  });

  it("l'ordre suit phase.ordre et non l'ordre de déclaration des phases", () => {
    const s = structureGraphe();
    const inverse = { ...s, phases: [...s.phases].reverse() };
    expect(construireSections(inverse, matchsGraphe()).map((x) => x.phaseId)).toEqual([PHASE_POULES, PHASE_FINALES]);
  });
});

describe("filtrerParJour (R2, CA2)", () => {
  it("null = aucun filtre (même référence)", () => {
    expect(filtrerParJour(st, sections, null)).toBe(sections);
  });

  it("Samedi : seuls les matchs du samedi, phase finale retirée, titre « … — Samedi · suite dimanche »", () => {
    const f = filtrerParJour(st, sections, "J1");
    expect(f.map((s) => s.phaseId)).toEqual([FL.PHASE_POULES]);
    expect(f[0].titre).toBe("Phase de poules — Samedi · suite dimanche");
    expect(f[0].jours).toEqual(["J1"]);
    const matchs = f[0].groupes.flatMap((c) => c.matchs);
    expect(matchs).toHaveLength(24);
    expect(matchs.every((m) => sam(m.date))).toBe(true);
    expect(f[0].groupes.map((c) => c.matchs.length)).toEqual([12, 12]);
  });

  it("horaires recalculés sur les matchs du jour seulement : heure seule, sans jour", () => {
    const avant = sections[0].groupes[0].horaires!;
    expect(Object.keys(avant)).toHaveLength(15);
    const carte = filtrerParJour(st, sections, "J1")[0].groupes[0];
    expect(Object.keys(carte.horaires!).sort()).toEqual(carte.matchs.map((m) => m.id).sort());
    expect(Object.values(carte.horaires!).every((h) => /^\d{2}[:h]\d{2}$/.test(h))).toBe(true);
  });

  it("Dimanche : fin des poules (sans « suite ») puis phase finale", () => {
    const f = filtrerParJour(st, sections, "J2");
    expect(f.map((s) => s.titre)).toEqual(["Phase de poules — Dimanche", "Phase finale — Dimanche"]);
    expect(f[0].groupes.flatMap((c) => c.matchs)).toHaveLength(6);
    expect(f[1].groupes.flatMap((c) => c.matchs)).toHaveLength(8);
  });

  it("ne modifie pas les sections d'entrée", () => {
    filtrerParJour(st, sections, "J1");
    expect(sections[0].groupes[0].matchs).toHaveLength(15);
    expect(sections[0].titre).toBe("Phase de poules — Samedi · Dimanche");
  });

  it("jour sans match : aucune section ; cartes sans match du jour retirées", () => {
    expect(filtrerParJour(st, sections, "J9")).toEqual([]);
    const s = structureGraphe();
    const secs = construireSections(s, [
      match({ id: "1", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
      match({ id: "2", date: "2027-05-16T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_2 }),
    ]);
    const f = filtrerParJour(s, secs, "J2");
    expect(f[0].groupes.map((c) => c.groupe.id)).toEqual([G.POULE_2]);
    expect(f[0].titre).toBe("Phase de poules — Dimanche");
  });

  it("« suite » = premier jour suivant seulement, en minuscules", () => {
    const s = structureGraphe({ jours4: true });
    const secs = construireSections(s, [
      match({ id: "1", date: "2027-05-15T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
      match({ id: "2", date: "2027-05-17T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
      match({ id: "3", date: "2027-05-18T08:00:00Z", teamA: "x", teamB: "y", groupeId: G.POULE_1 }),
    ]);
    expect(filtrerParJour(s, secs, "J1")[0].titre).toBe("Phase de poules — Samedi · suite lundi");
    expect(filtrerParJour(s, secs, "J3")[0].titre).toBe("Phase de poules — Lundi · suite mardi");
    expect(filtrerParJour(s, secs, "J4")[0].titre).toBe("Phase de poules — Mardi");
  });
});

describe("jourInitial5v5 (Arch A2)", () => {
  const hors = new Date("2027-01-01T10:00:00Z");
  const apres = new Date("2027-12-01T10:00:00Z");

  it("1. jour du match focus", () => {
    const focus = matchsFormuleLocale().find((m) => m.id === "F1")!;
    expect(jourInitial5v5(st, sections, focus, hors)).toBe("J2");
    expect(jourInitial5v5(st, sections, matchsFormuleLocale()[0], hors)).toBe("J1");
  });

  it("2. sans focus : aujourd'hui s'il est un jour 5v5", () => {
    expect(jourInitial5v5(st, sections, null, new Date("2027-05-30T09:00:00Z"))).toBe("J2");
  });

  it("3. tous les matchs terminés → dernier jour", () => {
    const fini = construireSections(
      st,
      matchsFormuleLocale().map((m) => ({ ...m, status: "finished" as const })),
    );
    expect(jourInitial5v5(st, fini, null, apres)).toBe("J2");
  });

  it("4. sinon premier jour", () => {
    expect(jourInitial5v5(st, sections, null, hors)).toBe("J1");
    expect(jourInitial5v5(st, sections, undefined, apres)).toBe("J1");
    expect(jourInitial5v5(st, [], null, hors)).toBe("J1");
  });

  it("focus un jour hors compétition 5v5 : ignoré", () => {
    const s = { ...st, competitions: [{ ...st.competitions[0], jours: ["J1"] }] };
    const focus = matchsFormuleLocale().find((m) => m.id === "F1")!;
    expect(jourInitial5v5(s, sections, focus, hors)).toBe("J1");
  });

  it("jours ordonnés selon l'édition, pas selon competitions.jours", () => {
    const s = { ...st, competitions: [{ ...st.competitions[0], jours: ["J2", "J1"] }] };
    expect(jourInitial5v5(s, sections, null, hors)).toBe("J1");
  });

  it("aucun jour 5v5 → null", () => {
    expect(jourInitial5v5(structure({ jours: st.jours }), sections, null, hors)).toBeNull();
  });

  it("maintenant par défaut = date courante (ne plante pas)", () => {
    expect(["J1", "J2"]).toContain(jourInitial5v5(st, sections, null));
  });
});
