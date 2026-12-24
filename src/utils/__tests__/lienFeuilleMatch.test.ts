import { describe, expect, it } from "vitest";
import {
  apresDisponible,
  lienFeuilleMatch,
  lireNumMatchFeuille,
  lireVersionFeuille,
  versionParDefaut,
} from "../lienFeuilleMatch";

// Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.1.

describe("lienFeuilleMatch", () => {
  it("construit l'URL avec ou sans version", () => {
    expect(lienFeuilleMatch(33)).toBe("/table-de-marque/feuille/33");
    expect(lienFeuilleMatch(33, "avant")).toBe("/table-de-marque/feuille/33?version=avant");
    expect(lienFeuilleMatch(101, "apres")).toBe("/table-de-marque/feuille/101?version=apres");
  });
});

describe("lireVersionFeuille", () => {
  const lire = (q: string) => lireVersionFeuille(new URLSearchParams(q));

  it("accepte avant et apres (casse et espaces tolérés)", () => {
    expect(lire("version=avant")).toBe("avant");
    expect(lire("version=apres")).toBe("apres");
    expect(lire("version=%20APRES%20")).toBe("apres");
  });

  it("absente, vide ou invalide → null", () => {
    expect(lire("")).toBeNull();
    expect(lire("version=")).toBeNull();
    expect(lire("version=après")).toBeNull();
    expect(lire("version=pendant")).toBeNull();
  });
});

describe("lireNumMatchFeuille", () => {
  it("entier strictement positif", () => {
    expect(lireNumMatchFeuille("30")).toBe(30);
    expect(lireNumMatchFeuille(" 7 ")).toBe(7);
  });

  it("absent, nul, négatif, décimal ou texte → null", () => {
    for (const brut of [undefined, "", "0", "-3", "3.5", "abc", "12a", "99999999999999999999"]) {
      expect(lireNumMatchFeuille(brut)).toBeNull();
    }
  });
});

describe("apresDisponible / versionParDefaut", () => {
  it("après disponible pour TERMINE, VALIDE ou un résultat acquis", () => {
    expect(apresDisponible("TERMINE", false)).toBe(true);
    expect(apresDisponible("VALIDE", false)).toBe(true);
    expect(apresDisponible("PLANIFIE", true)).toBe(true);
  });

  it("indisponible pour un match non terminé", () => {
    for (const etat of ["PLANIFIE", "ANNONCE", "EN_COURS", "EN_PAUSE", null, undefined]) {
      expect(apresDisponible(etat, false)).toBe(false);
    }
  });

  it("version par défaut : après dès que possible, sinon avant", () => {
    expect(versionParDefaut("VALIDE", true)).toBe("apres");
    expect(versionParDefaut("TERMINE", false)).toBe("apres");
    expect(versionParDefaut("PLANIFIE", true)).toBe("apres");
    expect(versionParDefaut("EN_COURS", false)).toBe("avant");
    expect(versionParDefaut("PLANIFIE", false)).toBe("avant");
  });
});
