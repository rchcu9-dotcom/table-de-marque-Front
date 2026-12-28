import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterSuppression, lireSuppressions, retirerSuppression } from "../suppressionsEnAttente";

const CLE = "push-suppressions";
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("suppressionsEnAttente", () => {
  it("ajoute sans doublon (la plus récente en dernier), retire, et ne laisse rien une fois vide", () => {
    ["a", "b", "a"].forEach(ajouterSuppression);
    expect(lireSuppressions()).toEqual(["b", "a"]);
    retirerSuppression("inconnue");
    retirerSuppression("b");
    expect(lireSuppressions()).toEqual(["a"]);
    retirerSuppression("a");
    expect(localStorage.getItem(CLE)).toBeNull();
  });

  it("garde les 10 dernières adresses", () => {
    for (let i = 1; i <= 12; i++) ajouterSuppression(String(i));
    expect(lireSuppressions()).toEqual(["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  });

  it.each([
    ["{cassé", []],
    ['{"a":1}', []],
    ["null", []],
    ['["a",1,null]', ["a"]],
  ])("contenu %s : lu sans lever", (contenu, attendu) => {
    localStorage.setItem(CLE, contenu);
    expect(lireSuppressions()).toEqual(attendu);
  });

  it("stockage bloqué : ne lève jamais", () => {
    const bloque = () => {
      throw new DOMException("bloqué", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(bloque);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(bloque);
    expect(() => ajouterSuppression("a")).not.toThrow();
    expect(() => retirerSuppression("a")).not.toThrow();
    expect(lireSuppressions()).toEqual([]);
  });
});
