import { describe, expect, it } from "vitest";
import { chaineYoutube } from "../chaineYoutube";

// Spec ux-etats-vides-et-microcopie — R4 (Arch D4).

describe("chaineYoutube", () => {
  it("URL @handle → libellé @handle", () => {
    expect(chaineYoutube("https://www.youtube.com/@rchc-officiel")).toEqual({
      url: "https://www.youtube.com/@rchc-officiel",
      libelle: "@rchc-officiel",
    });
  });

  it("URL @handle avec sous-chemin → libellé @handle", () => {
    expect(chaineYoutube("https://www.youtube.com/@rchc/live")?.libelle).toBe("@rchc");
  });

  it("URL /channel/… → libellé générique", () => {
    expect(chaineYoutube("https://www.youtube.com/channel/UC123")).toEqual({
      url: "https://www.youtube.com/channel/UC123",
      libelle: "Chaîne YouTube du tournoi",
    });
  });

  it("accepte youtube.com sans www et m.youtube.com", () => {
    expect(chaineYoutube("https://youtube.com/@rchc")?.libelle).toBe("@rchc");
    expect(chaineYoutube("https://m.youtube.com/@rchc")?.libelle).toBe("@rchc");
  });

  it("supprime les espaces autour de l'URL", () => {
    expect(chaineYoutube("  https://www.youtube.com/@rchc  ")?.url).toBe("https://www.youtube.com/@rchc");
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["chaîne vide", ""],
    ["espaces", "   "],
    ["URL invalide", "pas une url"],
    ["autre hôte", "https://example.com/@rchc"],
    ["hôte piégé", "https://youtube.com.evil.example/@rchc"],
    ["suffixe trompeur", "https://notyoutube.com/@rchc"],
  ])("%s → null (bloc masqué)", (_cas, valeur) => {
    expect(chaineYoutube(valeur)).toBeNull();
  });
});
