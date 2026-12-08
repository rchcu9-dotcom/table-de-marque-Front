import { describe, expect, it } from "vitest";
import { aContenu, estEditionLegacy } from "../structureTournoi";
import { phase, structure, structure2026Legacy, structureGraphe } from "./tournoi5v5.fixture";
import { structure2026Complete } from "./structure2026.fixture";

/** Spec ux-pages-et-liens-selon-formule — Arch A1 (prédicats purs). */

describe("aContenu (A1)", () => {
  it("structure absente → faux pour les trois contenus", () => {
    for (const c of ["5v5", "3v3", "challenge"] as const) {
      expect(aContenu(undefined, c)).toBe(false);
      expect(aContenu(null, c)).toBe(false);
    }
  });

  it("formule locale (5v5 seul, sans challenge)", () => {
    const s = structureGraphe();
    expect(aContenu(s, "5v5")).toBe(true);
    expect(aContenu(s, "3v3")).toBe(false);
    expect(aContenu(s, "challenge")).toBe(false);
  });

  it("formule 2026 complète : 5v5, 3v3 et challenge", () => {
    const s = structure2026Complete();
    expect(aContenu(s, "5v5")).toBe(true);
    expect(aContenu(s, "3v3")).toBe(true);
    expect(aContenu(s, "challenge")).toBe(true);
  });

  it("challenge : seulement si `challenge === true`", () => {
    expect(aContenu(structure({ challenge: true }), "challenge")).toBe(true);
    expect(aContenu(structure({ challenge: false }), "challenge")).toBe(false);
  });

  it("aucune compétition → ni 5v5 ni 3v3", () => {
    const s = structure({ competitions: [] });
    expect(aContenu(s, "5v5")).toBe(false);
    expect(aContenu(s, "3v3")).toBe(false);
  });
});

describe("estEditionLegacy (R6, A6)", () => {
  it("structure non chargée → faux", () => {
    expect(estEditionLegacy(undefined)).toBe(false);
    expect(estEditionLegacy(null)).toBe(false);
  });

  it("archive 2026 telle que servie par le back (phases legacy, ids négatifs) → vrai", () => {
    expect(estEditionLegacy(structure2026Legacy())).toBe(true);
    expect(estEditionLegacy(structure2026Complete())).toBe(true);
  });

  it("édition à graphe (ids positifs) → faux", () => {
    expect(estEditionLegacy(structureGraphe())).toBe(false);
  });

  it("ni graphe ni archive (`phases: []`) → faux : pas de carrés 2026 sur une autre édition", () => {
    expect(estEditionLegacy(structure({ phases: [] }))).toBe(false);
  });

  it("une seule phase du graphe suffit à sortir du legacy", () => {
    const s = structure({
      phases: [phase({ id: -1, nom: "Brassage", ordre: 1 }), phase({ id: 3, nom: "Poules", ordre: 2 })],
    });
    expect(estEditionLegacy(s)).toBe(false);
  });
});
