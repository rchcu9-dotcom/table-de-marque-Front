import { describe, it, expect } from "vitest";
import type { CleLigneCloture, LigneCloture } from "../../api/cloture";
import {
  TITRES_CLOTURE,
  dateCourte,
  motifLancement,
  motifReouverture,
  phraseLigne,
  phrasesPublication,
} from "../cloture";

function ligne(cle: CleLigneCloture, fait: boolean, details: LigneCloture["details"] = {}): LigneCloture {
  return { cle, fait, avertissement: false, details, motifBlocage: null };
}

describe("motifLancement / motifReouverture (spec cloture-2 §3)", () => {
  it("CLOTUREE non publiée : Lancer grisé, Rouvrir possible", () => {
    const e = { etape: "CLOTUREE" as const, affichagePlanningPublic: false };
    expect(motifLancement(e)).toBe("Publiez d'abord le planning.");
    expect(motifReouverture(e)).toBeNull();
  });

  it("CLOTUREE publiée : Lancer possible, Rouvrir grisé", () => {
    const e = { etape: "CLOTUREE" as const, affichagePlanningPublic: true };
    expect(motifLancement(e)).toBeNull();
    expect(motifReouverture(e)).toBe("Dépubliez d'abord le planning.");
  });

  it.each(["CREEE", "INSCRIPTIONS_OUVERTES", "TOURNOI_DEMARRE"] as const)(
    "%s : aucun motif (les boutons concernés n'y existent pas)",
    (etape) => {
      for (const affichagePlanningPublic of [true, false]) {
        expect(motifLancement({ etape, affichagePlanningPublic })).toBeNull();
        expect(motifReouverture({ etape, affichagePlanningPublic })).toBeNull();
      }
    },
  );
});

describe("dateCourte", () => {
  it("jour YYYY-MM-DD et ISO → JJ/MM/AAAA, sans fuseau", () => {
    expect(dateCourte("2027-05-15")).toBe("15/05/2027");
    expect(dateCourte("2027-04-01T23:30:00.000Z")).toBe("01/04/2027");
  });

  it.each([null, undefined, 3, "", "2027"])("valeur inexploitable %s → null", (v) => {
    expect(dateCourte(v)).toBeNull();
  });
});

describe("phraseLigne", () => {
  it("ligne 1 : retenues, dossiers complets, paiements", () => {
    expect(
      phraseLigne(
        ligne("EQUIPES_INSCRITES", true, { retenues: 10, nbPlacesMax: 12, dossiersComplets: 8, paiementsAttendus: 2 }),
      ),
    ).toBe("Retenues 10/12 · dossiers complets 8/10 · paiements en attente 2");
  });

  it("ligne 2 : paramètres à compléter, places fictives, faite avec ou sans graphe", () => {
    expect(phraseLigne(ligne("FORMULE_POULES", false, { parametresSportifsRemplis: false }))).toBe(
      "Paramètres sportifs à compléter",
    );
    expect(
      phraseLigne(
        ligne("FORMULE_POULES", false, { parametresSportifsRemplis: true, places: 12, affectees: 10, fictives: 2 }),
      ),
    ).toBe("Places de phase 1 affectées : 10/12");
    expect(
      phraseLigne(ligne("FORMULE_POULES", true, { parametresSportifsRemplis: true, avecGraphe: true, places: 12, fictives: 0 })),
    ).toBe("Paramètres remplis · 12 places de phase 1 affectées");
    expect(
      phraseLigne(ligne("FORMULE_POULES", true, { parametresSportifsRemplis: true, avecGraphe: false, fictives: 0 })),
    ).toBe("Paramètres remplis");
  });

  it("ligne 3 : faite / à faire", () => {
    expect(phraseLigne(ligne("SAISON_ARCHIVEE", true))).toBe("Sauvegardée puis retirée du site");
    expect(phraseLigne(ligne("SAISON_ARCHIVEE", false))).toBe("Sauvegarde puis retrait du site à faire");
  });

  it("ligne 4 : N équipes, M joueurs, synchronisés le …", () => {
    expect(
      phraseLigne(ligne("EQUIPES_JOUEURS_SITE", true, { nbEquipes: 12, nbJoueurs: 180, synchroLe: "2027-04-01T10:00:00.000Z" })),
    ).toBe("12 équipes, 180 joueurs, synchronisés le 01/04/2027");
    expect(phraseLigne(ligne("EQUIPES_JOUEURS_SITE", true, { nbEquipes: 12, nbJoueurs: 180, synchroLe: null }))).toBe(
      "12 équipes, 180 joueurs",
    );
    expect(phraseLigne(ligne("EQUIPES_JOUEURS_SITE", false))).toBe("Équipes et joueurs à synchroniser");
  });

  it("ligne 5 : K matchs, le …", () => {
    expect(phraseLigne(ligne("PLANNING_CONFIRME", true, { nbMatchs: 66, confirmeLe: "2027-04-02T09:00:00.000Z" }))).toBe(
      "66 matchs, le 02/04/2027",
    );
    expect(phraseLigne(ligne("PLANNING_CONFIRME", true, { nbMatchs: null, confirmeLe: null }))).toBe("Confirmé");
    expect(phraseLigne(ligne("PLANNING_CONFIRME", false))).toBe("Planning à confirmer depuis le simulateur");
  });

  it("ligne 6 : publié ou non", () => {
    expect(phraseLigne(ligne("PLANNING_PUBLIE", true))).toBe("Le site public affiche le planning");
    expect(phraseLigne(ligne("PLANNING_PUBLIE", false))).toBe("Le site public n'affiche pas encore le planning");
  });

  it("un titre par ligne", () => {
    expect(Object.keys(TITRES_CLOTURE)).toHaveLength(6);
  });
});

describe("phrasesPublication (fenêtre « Publier le planning ? »)", () => {
  it("les 3 phrases de la spec, avec matchs et plage", () => {
    expect(
      phrasesPublication(ligne("PLANNING_CONFIRME", true, { nbMatchs: 66, du: "2027-05-15", au: "2027-05-17" })),
    ).toEqual([
      "Le site public affichera le planning (66 matchs du 15/05/2027 au 17/05/2027), les équipes et les challenges de l'édition.",
      "La formule sportive et le planning ne seront plus modifiables tant que le planning est publié.",
      "Les joueurs ajoutés dans les dossiers d'ici le lancement seront repris à la prochaine synchronisation, automatique au lancement.",
    ]);
  });

  it("sans détails : phrase générique", () => {
    expect(phrasesPublication(undefined)[0]).toBe(
      "Le site public affichera le planning (les matchs), les équipes et les challenges de l'édition.",
    );
  });
});
