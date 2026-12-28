import { describe, expect, it } from "vitest";
import {
  BORNES_TEMPS_MS,
  LIBELLE_ATELIER_GARDIEN,
  LIBELLE_STATUT_FICHE,
  cleChronoGardien,
  controlerTemps,
  gardiensPassageComplet,
} from "../gardiens/statutFicheGardien";

describe("statutFicheGardien", () => {
  it("libellés de la spec", () => {
    expect(LIBELLE_STATUT_FICHE).toEqual({
      A_PASSER: "à passer",
      UN_SUR_DEUX: "1 atelier sur 2",
      COMPLET: "2 ateliers saisis",
      ABSENT: "absent",
    });
    expect(LIBELLE_ATELIER_GARDIEN.gardien_gammes).toBe("Gammes chronométrées");
    expect(LIBELLE_ATELIER_GARDIEN.gardien_vitesse).toBe("Vitesse sur la piste");
  });

  it("bornes identiques au back", () => {
    expect(BORNES_TEMPS_MS).toEqual({
      gardien_gammes: { min: 8_000, max: 90_000 },
      gardien_vitesse: { min: 8_000, max: 60_000 },
    });
  });

  it("controlerTemps : messages identiques au back", () => {
    expect(controlerTemps("gardien_gammes", 90_000)).toEqual({ ok: true });
    expect(controlerTemps("gardien_vitesse", 60_001)).toEqual({
      ok: false,
      message: "Vérifie la saisie (entre 8 et 60 s).",
    });
    expect(controlerTemps("gardien_gammes", 7_999)).toEqual({
      ok: false,
      message: "Vérifie la saisie (entre 8 et 90 s).",
    });
    expect(controlerTemps("gardien_gammes", null)).toEqual({
      ok: false,
      message: "Temps attendu en secondes, par exemple 14,66.",
    });
  });

  it("gardiensPassageComplet : 2 temps ou absent pour chacun", () => {
    expect(gardiensPassageComplet([{ statut: "COMPLET" }, { statut: "ABSENT" }])).toBe(true);
    expect(gardiensPassageComplet([{ statut: "UN_SUR_DEUX" }])).toBe(false);
    expect(gardiensPassageComplet([{ statut: "A_PASSER" }])).toBe(false);
    expect(gardiensPassageComplet([])).toBe(true);
  });

  it("clé de chrono par gardien et par atelier", () => {
    expect(cleChronoGardien(7, "gardien_gammes")).toBe("gardien:7:gardien_gammes");
    expect(cleChronoGardien(7, "gardien_vitesse")).not.toBe(cleChronoGardien(7, "gardien_gammes"));
  });
});
