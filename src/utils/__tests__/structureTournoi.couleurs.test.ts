import { describe, expect, it } from "vitest";
import {
  COULEUR_MATCH,
  COULEUR_MATCH_HEX,
  PALETTE_ACTIVITES,
  PALETTE_ACTIVITES_HEX,
  TEINTES_ACTIVITES,
  TEINTE_MATCH,
  couleurActivite,
  couleurActiviteHex,
} from "../structureTournoi";
import { structureLocale } from "./ficheEquipe.fixture";

/**
 * Passe UX 2026-12-06, lot A1 (spec ux-planning-calendaire-et-timeline R2) : une seule
 * source de teintes pour la liste (classes Tailwind) et le calendrier/Gantt (hex).
 */

function teinteHsl(hex: string): { h: number; s: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s };
}

const ecartTeinte = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe("teintes du planning (R2)", () => {
  it("CA2 — matchs : 5v5 vert émeraude, 3v3 indigo, classes et hex dérivées de TEINTE_MATCH", () => {
    expect(TEINTE_MATCH).toEqual({
      "5v5": { classe: "bg-emerald-600", hex: "#059669" },
      "3v3": { classe: "bg-indigo-500", hex: "#6366f1" },
    });
    expect(COULEUR_MATCH).toEqual({ "5v5": "bg-emerald-600", "3v3": "bg-indigo-500" });
    expect(COULEUR_MATCH_HEX).toEqual({ "5v5": "#059669", "3v3": "#6366f1" });
  });

  it("palettes d'activités : même longueur, même ordre, hex valides et distincts", () => {
    expect(PALETTE_ACTIVITES).toEqual(TEINTES_ACTIVITES.map((t) => t.classe));
    expect(PALETTE_ACTIVITES_HEX).toEqual(TEINTES_ACTIVITES.map((t) => t.hex));
    expect(PALETTE_ACTIVITES).toHaveLength(PALETTE_ACTIVITES_HEX.length);
    for (const hex of PALETTE_ACTIVITES_HEX) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(PALETTE_ACTIVITES_HEX).size).toBe(PALETTE_ACTIVITES_HEX.length);
  });

  it("aucune activité verte ni indigo/violette (confondable avec un match)", () => {
    for (const classe of PALETTE_ACTIVITES) expect(classe).not.toMatch(/emerald|green|lime|teal|indigo|violet|purple/);
    for (const hex of PALETTE_ACTIVITES_HEX) {
      const { h, s } = teinteHsl(hex);
      if (s < 0.25) continue; // gris : ne se confond pas avec une teinte saturée
      for (const match of Object.values(COULEUR_MATCH_HEX)) {
        expect(ecartTeinte(h, teinteHsl(match).h)).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it("liste et calendrier : même rang de palette pour une activité", () => {
    const s = structureLocale();
    for (const id of [1, 2]) {
      const rang = PALETTE_ACTIVITES.indexOf(couleurActivite(s, id));
      expect(rang).toBeGreaterThanOrEqual(0);
      expect(couleurActiviteHex(s, id)).toBe(PALETTE_ACTIVITES_HEX[rang]);
    }
    expect(couleurActivite(s, 1)).not.toBe(couleurActivite(s, 2));
  });
});
