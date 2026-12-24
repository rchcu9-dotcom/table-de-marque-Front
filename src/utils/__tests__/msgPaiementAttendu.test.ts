import { describe, it, expect } from "vitest";
import {
  formatFraisInscription,
  interpolerMessageEdition,
  interpolerMsgPaiementAttendu,
} from "../msgPaiementAttendu";

describe("formatFraisInscription", () => {
  it("formate un montant en euros avec Intl.NumberFormat('fr-FR', {style:'currency', currency:'EUR'})", () => {
    expect(formatFraisInscription(300)).toBe(
      new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(300),
    );
  });
});

describe("interpolerMsgPaiementAttendu", () => {
  it("remplace {{frais}} par le montant formaté (CA1)", () => {
    const result = interpolerMsgPaiementAttendu(
      "Merci de régler {{frais}} avant le tournoi.",
      300,
    );
    expect(result).toBe(`Merci de régler ${formatFraisInscription(300)} avant le tournoi.`);
  });

  it("remplace toutes les occurrences de {{frais}} quand le jeton apparaît plusieurs fois", () => {
    const result = interpolerMsgPaiementAttendu("{{frais}} puis encore {{frais}}", 120);
    const montant = formatFraisInscription(120);
    expect(result).toBe(`${montant} puis encore ${montant}`);
  });

  it("retourne le message inchangé quand {{frais}} est absent (CA2, non-régression)", () => {
    const message = "Paiement attendu, contactez l'organisateur pour tout renseignement.";
    expect(interpolerMsgPaiementAttendu(message, 300)).toBe(message);
  });
});

// Spec ajouter-dans-mails-paiement-attendu-note-merci-de-confirmer- (P5, CA3).
describe("interpolerMessageEdition", () => {
  const frais = formatFraisInscription(120);

  it("remplace {{nbEquipes}} par nbPlacesMax et {{frais}} par le tarif, à chaque occurrence (CA3)", () => {
    expect(
      interpolerMessageEdition(
        "Un tableau à {{nbEquipes}} équipes ({{nbEquipes}} places), frais {{frais}} / {{frais}}.",
        { fraisInscription: 120, nbPlacesMax: 12 },
      ),
    ).toBe(`Un tableau à 12 équipes (12 places), frais ${frais} / ${frais}.`);
  });

  it("conserve les sauts de ligne de la note (deux paragraphes)", () => {
    expect(
      interpolerMessageEdition("NOTE 1.\n\nNOTE 2 : {{nbEquipes}} équipes.", {
        fraisInscription: 0,
        nbPlacesMax: 16,
      }),
    ).toBe("NOTE 1.\n\nNOTE 2 : 16 équipes.");
  });

  it.each([[undefined], [null], [Number.NaN], [12.5]])(
    "laisse {{nbEquipes}} tel quel quand nbPlacesMax vaut %p",
    (nbPlacesMax) => {
      expect(
        interpolerMessageEdition("{{nbEquipes}} équipes, {{frais}}", {
          fraisInscription: 120,
          nbPlacesMax,
        }),
      ).toBe(`{{nbEquipes}} équipes, ${frais}`);
    },
  );

  it("remplace nbPlacesMax = 0 (entier valide)", () => {
    expect(
      interpolerMessageEdition("{{nbEquipes}}", { fraisInscription: 0, nbPlacesMax: 0 }),
    ).toBe("0");
  });

  it("laisse intact un jeton inconnu et un jeton mal formé", () => {
    const message = "{{inconnu}} {nbEquipes} {{ nbEquipes }} {{NBEQUIPES}}";
    expect(interpolerMessageEdition(message, { fraisInscription: 1, nbPlacesMax: 12 })).toBe(message);
  });

  it("renvoie une chaîne vide pour un message vide", () => {
    expect(interpolerMessageEdition("", { fraisInscription: 1, nbPlacesMax: 12 })).toBe("");
  });

  it("interpolerMsgPaiementAttendu (compatibilité) ignore {{nbEquipes}}", () => {
    expect(interpolerMsgPaiementAttendu("{{frais}} — {{nbEquipes}}", 120)).toBe(
      `${frais} — {{nbEquipes}}`,
    );
  });
});
