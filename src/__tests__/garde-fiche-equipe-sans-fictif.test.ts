import { describe, expect, it } from "vitest";
import source from "../pages/TeamPage.tsx?raw";

/**
 * Spec ux-fiche-equipe-selon-formule, CA1 : aucune valeur de challenge calculée à partir de
 * l'index d'un joueur dans `TeamPage.tsx` (ex. `27 + idx * 0.4`, `20 - idx * 3`, `30 + idx * 0.8`).
 */
describe("Garde-fou CA1 — fiche équipe sans résultats fictifs", () => {
  it.each(["27 + idx", "20 - idx", "30 + idx"])("aucune occurrence de « %s »", (motif) => {
    expect(source).not.toContain(motif);
  });

  it("aucun libellé de résultat construit à partir d'un index (± idx)", () => {
    expect(source).not.toMatch(/\d+\s*[-+]\s*idx\b/);
  });

  it("les blocs challenge viennent de meilleursChallenge (résultats réels)", () => {
    expect(source).toContain("meilleursChallenge(");
    expect(source).not.toMatch(/playerList\.slice\(0,\s*2\)/);
  });
});
