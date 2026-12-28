import { describe, expect, it } from "vitest";
import {
  BORNES_TEMPS_CHAMP_MS,
  LIBELLE_ATELIER_CHAMP,
  cleChronoJoueur,
  controlerPenalite,
  controlerPortes,
  controlerTempsChamp,
  controlerTirs,
  libelleResultatGlisse,
  nomJoueur,
} from "../controlesChamp";

// Critère 5 : mêmes contrôles et messages que le back.

describe("controlesChamp", () => {
  it("bornes miroir du back", () => {
    expect(BORNES_TEMPS_CHAMP_MS).toEqual({ vitesse: { min: 8_000, max: 60_000 }, glisse: { min: 8_000, max: 90_000 } });
  });

  it("temps : format, puis bornes incluses", () => {
    expect(controlerTempsChamp("vitesse", null)).toEqual({ ok: false, message: "Temps attendu en secondes, par exemple 14,66." });
    expect(controlerTempsChamp("vitesse", Number.NaN)).toMatchObject({ ok: false });
    expect(controlerTempsChamp("vitesse", 8_000)).toEqual({ ok: true });
    expect(controlerTempsChamp("vitesse", 60_000)).toEqual({ ok: true });
    expect(controlerTempsChamp("vitesse", 60_001)).toEqual({ ok: false, message: "Vérifie la saisie (entre 8 et 60 s)." });
    expect(controlerTempsChamp("glisse", 90_000)).toEqual({ ok: true });
    expect(controlerTempsChamp("glisse", 7_999)).toEqual({ ok: false, message: "Vérifie la saisie (entre 8 et 90 s)." });
  });

  it("tirs : 3 notes de 0 à 3", () => {
    expect(controlerTirs([0, 3, 2])).toEqual({ ok: true });
    for (const t of [[1, null, 2], [1, 2], [1, 4, 0]]) {
      expect(controlerTirs(t)).toEqual({ ok: false, message: "Les 3 tirs doivent être notés (0, 1, 2 ou 3)." });
    }
  });

  it("portes de 0 à 10, pénalité de 0 à 30 s entières", () => {
    expect(controlerPortes(0)).toEqual({ ok: true });
    expect(controlerPortes(10)).toEqual({ ok: true });
    expect(controlerPortes(11)).toEqual({ ok: false, message: "Portes manquées : de 0 à 10." });
    expect(controlerPortes(1.5).ok).toBe(false);
    expect(controlerPenalite(0)).toEqual({ ok: true });
    expect(controlerPenalite(30)).toEqual({ ok: true });
    for (const v of [-1, 31, 2.5, Number.NaN]) {
      expect(controlerPenalite(v)).toEqual({ ok: false, message: "Pénalité : un nombre entier de secondes, de 0 à 30." });
    }
  });

  it("libellés, clé de chrono, nom, résultat retenu « 18,20 + 2 × 5 s = 28,20 »", () => {
    expect(LIBELLE_ATELIER_CHAMP).toEqual({ vitesse: "Vitesse", tir: "Tir", glisse: "Glisse & crosse" });
    expect(cleChronoJoueur(7, "glisse")).toBe("joueur:7:glisse");
    expect(nomJoueur({ numero: 12, prenom: "Léo", nom: "Martin" })).toBe("#12 Léo MARTIN");
    expect(libelleResultatGlisse(18_200, 2, 5)).toBe("18,20 + 2 × 5 s = 28,20");
    expect(libelleResultatGlisse(18_200, 2, 3)).toBe("18,20 + 2 × 3 s = 24,20");
    expect(libelleResultatGlisse(18_200, 0, 5)).toBe("18,20 + 0 × 5 s = 18,20");
  });
});
