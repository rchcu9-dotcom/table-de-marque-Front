import { describe, it, expect } from "vitest";
import type {
  EditionEtape,
  StatutInscription,
} from "../../../api/types/inscription.types";
import {
  afficheMessageVerrouillage,
  estDossierVerrouille,
  messageParcours,
  type EditionMessages,
} from "../messagesParcours";

const STATUTS: StatutInscription[] = [
  "CANDIDATE",
  "LISTE_ATTENTE",
  "RESERVEE",
  "PAIEMENT_ATTENDU",
  "VALIDEE",
  "DOSSIER_EN_COURS",
  "DOSSIER_COMPLET",
  "REFUSEE",
];

const VERROUILLAGE = "Le tournoi a démarré, les dossiers ne sont plus modifiables.";

const REPLIS: [StatutInscription, string][] = [
  ["CANDIDATE", "Ta demande a bien été soumise. En attente de validation."],
  ["LISTE_ATTENTE", "Tu es sur liste d'attente."],
  ["RESERVEE", "Paiement attendu."],
  ["PAIEMENT_ATTENDU", "Paiement attendu."],
  ["VALIDEE", "Inscription confirmée !"],
  ["DOSSIER_EN_COURS", "Complète le dossier de ton équipe (joueurs, coachs, droits à l'image)."],
  ["DOSSIER_COMPLET", "Le dossier de ton équipe a été validé par l'organisateur."],
  [
    "REFUSEE",
    "Nous ne sommes malheureusement pas en mesure de confirmer l'inscription de ton équipe pour cette édition du tournoi. N'hésite pas à contacter l'organisateur si tu as des questions — et à retenter ta chance lors d'une prochaine édition !",
  ],
];

const PERSONNALISES: [StatutInscription, keyof EditionMessages][] = [
  ["CANDIDATE", "msgDemandeSoumise"],
  ["LISTE_ATTENTE", "msgListeAttente"],
  ["PAIEMENT_ATTENDU", "msgPaiementAttendu"],
  ["VALIDEE", "msgInscriptionConfirmee"],
  ["DOSSIER_EN_COURS", "msgRenseigneJoueurs"],
  ["DOSSIER_COMPLET", "msgInscriptionValidee"],
  ["REFUSEE", "msgEquipeRefusee"],
];

function edition(valeurs: Partial<EditionMessages> = {}): EditionMessages {
  return { fraisInscription: 300, ...valeurs };
}

describe("messageParcours — replis", () => {
  it.each(REPLIS)("%s sans édition donne le repli de l'application", (statut, repli) => {
    expect(messageParcours(statut, null, "INSCRIPTIONS_OUVERTES")).toEqual([repli]);
  });

  it.each(REPLIS)("%s avec un message vide donne le repli", (statut, repli) => {
    const vide = edition(
      Object.fromEntries(PERSONNALISES.map(([, champ]) => [champ, ""])) as Partial<EditionMessages>,
    );

    expect(messageParcours(statut, vide, "INSCRIPTIONS_OUVERTES")).toEqual([repli]);
  });

  it("un message composé d'espaces ramène au repli (critère 2)", () => {
    expect(
      messageParcours("LISTE_ATTENTE", edition({ msgListeAttente: "   \n " }), null),
    ).toEqual(["Tu es sur liste d'attente."]);
  });

  it("une valeur null, telle que renvoyée par l'API, ramène au repli", () => {
    const nul = edition({ msgListeAttente: null as unknown as string });

    expect(messageParcours("LISTE_ATTENTE", nul, null)).toEqual(["Tu es sur liste d'attente."]);
  });
});

describe("messageParcours — messages de l'édition", () => {
  it.each(PERSONNALISES)("%s reprend %s tel quel", (statut, champ) => {
    const texte = "  Texte de l'édition\navec un saut de ligne  ";

    expect(messageParcours(statut, edition({ [champ]: texte }), null)).toEqual([texte]);
  });

  it("RESERVEE et PAIEMENT_ATTENDU donnent le même message", () => {
    const e = edition({ msgPaiementAttendu: "À payer", msgChequeInfo1: "Chèque" });

    expect(messageParcours("RESERVEE", e, null)).toEqual(messageParcours("PAIEMENT_ATTENDU", e, null));
  });
});

describe("messageParcours — paiement", () => {
  it("remplace {{frais}} par le montant formaté (critère 7)", () => {
    const [principal] = messageParcours(
      "PAIEMENT_ATTENDU",
      edition({ msgPaiementAttendu: "Frais : {{frais}}, soit {{frais}}." }),
      null,
    );

    expect(principal).toContain("300,00");
    expect(principal).toContain("€");
    expect(principal).not.toContain("{{frais}}");
  });

  it("garde l'ordre message, chèque 1, chèque 2 (critère 8)", () => {
    expect(
      messageParcours(
        "PAIEMENT_ATTENDU",
        edition({ msgPaiementAttendu: "Principal", msgChequeInfo1: "Un", msgChequeInfo2: "Deux" }),
        null,
      ),
    ).toEqual(["Principal", "Un", "Deux"]);
  });

  it.each([[""], ["   "], [null], [undefined]])(
    "ignore un message chèque valant %j (critère 9)",
    (valeur) => {
      expect(
        messageParcours(
          "PAIEMENT_ATTENDU",
          edition({
            msgPaiementAttendu: "Principal",
            msgChequeInfo1: valeur as string,
            msgChequeInfo2: "Deux",
          }),
          null,
        ),
      ).toEqual(["Principal", "Deux"]);
    },
  );

  it("sans édition, le jeton est remplacé avec un montant nul", () => {
    expect(messageParcours("RESERVEE", null, null)).toEqual(["Paiement attendu."]);
  });
});

describe("Verrouillage à l'étape TOURNOI_DEMARRE (critère 5)", () => {
  it.each<StatutInscription>(["VALIDEE", "DOSSIER_EN_COURS"])(
    "%s prend le message de verrouillage, même avec un message d'édition",
    (statut) => {
      const e = edition({ msgInscriptionConfirmee: "Confirmé", msgRenseigneJoueurs: "Complète" });

      expect(messageParcours(statut, e, "TOURNOI_DEMARRE")).toEqual([VERROUILLAGE]);
    },
  );

  it.each<StatutInscription>([
    "CANDIDATE",
    "LISTE_ATTENTE",
    "RESERVEE",
    "PAIEMENT_ATTENDU",
    "DOSSIER_COMPLET",
    "REFUSEE",
  ])("%s garde son message", (statut) => {
    expect(messageParcours(statut, null, "TOURNOI_DEMARRE")).toEqual(
      messageParcours(statut, null, "INSCRIPTIONS_OUVERTES"),
    );
  });

  it.each<EditionEtape | null>([
    "CREEE",
    "CREATION_NOUVEAU_TOURNOI",
    "INSCRIPTIONS_OUVERTES",
    "CLOTUREE",
    null,
  ])("l'étape %s ne verrouille rien", (etape) => {
    for (const statut of STATUTS) {
      expect(estDossierVerrouille(statut, etape)).toBe(false);
      expect(afficheMessageVerrouillage(statut, etape)).toBe(false);
    }
  });

  it("estDossierVerrouille vaut pour tout statut, sauf DOSSIER_COMPLET", () => {
    expect(STATUTS.filter((s) => !estDossierVerrouille(s, "TOURNOI_DEMARRE"))).toEqual([
      "DOSSIER_COMPLET",
    ]);
  });

  it("le message de verrouillage ne remplace que deux statuts", () => {
    expect(STATUTS.filter((s) => afficheMessageVerrouillage(s, "TOURNOI_DEMARRE"))).toEqual([
      "VALIDEE",
      "DOSSIER_EN_COURS",
    ]);
  });
});

// Spec ajouter-dans-mails-paiement-attendu-note-merci-de-confirmer- (P4, CA1–CA5).
describe("messageParcours — note paiement attendu (msgPaiementAttenduNote)", () => {
  const NOTE = "NOTE : confirmez vite.\n\nNOTE 2 : tableau à {{nbEquipes}} équipes, frais {{frais}}.";
  const complet = (valeurs: Partial<EditionMessages> = {}) =>
    edition({
      nbPlacesMax: 12,
      msgPaiementAttendu: "Principal",
      msgChequeInfo1: "Un",
      msgChequeInfo2: "Deux",
      msgPaiementAttenduNote: NOTE,
      ...valeurs,
    });

  it.each<StatutInscription>(["RESERVEE", "PAIEMENT_ATTENDU"])(
    "%s : note en 4e position, après chèque 2, jetons interpolés (CA1, CA3)",
    (statut) => {
      const paragraphes = messageParcours(statut, complet(), "INSCRIPTIONS_OUVERTES");
      expect(paragraphes).toHaveLength(4);
      expect(paragraphes.slice(0, 3)).toEqual(["Principal", "Un", "Deux"]);
      expect(paragraphes[3]).toMatch(
        /^NOTE : confirmez vite\.\n\nNOTE 2 : tableau à 12 équipes, frais 300,00.€\.$/,
      );
    },
  );

  it("la note reste un seul paragraphe (son saut de ligne interne est conservé)", () => {
    const [, , , note] = messageParcours("PAIEMENT_ATTENDU", complet(), null);
    expect(note.split("\n\n")).toHaveLength(2);
  });

  it("la note suit le message principal même sans infos chèque", () => {
    expect(
      messageParcours(
        "PAIEMENT_ATTENDU",
        complet({ msgChequeInfo1: undefined, msgChequeInfo2: "  ", msgPaiementAttenduNote: "Vite" }),
        null,
      ),
    ).toEqual(["Principal", "Vite"]);
  });

  it("la note s'ajoute aussi au repli « Paiement attendu. »", () => {
    expect(
      messageParcours(
        "RESERVEE",
        edition({ msgPaiementAttenduNote: "Vite" }),
        null,
      ),
    ).toEqual(["Paiement attendu.", "Vite"]);
  });

  it.each([[""], ["   "], ["\n\n"], [null], [undefined]])(
    "aucun paragraphe ajouté quand la note vaut %j (CA5)",
    (valeur) => {
      expect(
        messageParcours(
          "PAIEMENT_ATTENDU",
          complet({ msgPaiementAttenduNote: valeur as string }),
          null,
        ),
      ).toEqual(["Principal", "Un", "Deux"]);
    },
  );

  it("sans nbPlacesMax, le jeton {{nbEquipes}} n'est pas remplacé", () => {
    const [, , , note] = messageParcours(
      "PAIEMENT_ATTENDU",
      complet({ nbPlacesMax: undefined }),
      null,
    );
    expect(note).toContain("{{nbEquipes}}");
  });

  it.each<StatutInscription>([
    "CANDIDATE",
    "LISTE_ATTENTE",
    "VALIDEE",
    "DOSSIER_EN_COURS",
    "DOSSIER_COMPLET",
    "REFUSEE",
  ])("%s ne contient jamais la note (CA4)", (statut) => {
    for (const etape of ["INSCRIPTIONS_OUVERTES", "TOURNOI_DEMARRE"] as EditionEtape[]) {
      expect(messageParcours(statut, complet(), etape).join("\n")).not.toContain("NOTE");
    }
  });
});
