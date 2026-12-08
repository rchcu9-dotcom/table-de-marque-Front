import { describe, expect, it } from "vitest";
import {
  HAUTEUR_ENTETE_CALENDRIER,
  HAUTEUR_LIGNE_MAX,
  HAUTEUR_LIGNE_MIN,
  construireCalendrier,
  hauteurLigne,
  libelleBarre,
  minuteDefilementInitial,
  type BarreCalendrier,
  type Calendrier,
} from "../planningCalendaire";
import { COULEUR_MATCH_HEX, couleurActiviteHex } from "../structureTournoi";
import { MENTION_HORAIRE_INCERTAIN } from "../planningItems";
import { creneauxLocaux, matchsLocaux, structureLocale } from "./ficheEquipe.fixture";

/**
 * Passe UX 2026-12-06, lot A (spec ux-planning-calendaire-et-timeline R1, R3, R5) :
 * défilement initial, hauteur des lignes, libellés des barres et infobulles.
 */

const barre = (debut: string, fin = debut): BarreCalendrier => ({
  debut,
  fin,
  type: "match",
  couleur: "#000",
  libelle: "vs X",
  libelleCourt: "5v5",
  infobulle: "",
});

function cal(debuts: string[], axe = { debut: 8 * 60, fin: 20 * 60 }): Calendrier {
  return {
    axe,
    lignes: [
      { cle: "a", libelle: "A", type: "equipe", barres: debuts.slice(0, 1).map((d) => barre(d)) },
      { cle: "b", libelle: "B", type: "equipe", barres: debuts.slice(1).map((d) => barre(d)) },
    ],
    legende: [],
  };
}

describe("minuteDefilementInitial (R1)", () => {
  it("CA1 — jour non courant : premier début − 15 min (09:00 → 08:45)", () => {
    expect(minuteDefilementInitial(cal(["10:00", "09:00"]), false, 0)).toBe(8 * 60 + 45);
  });

  it("le premier début est cherché sur toutes les lignes", () => {
    expect(minuteDefilementInitial(cal(["14:00", "11:30", "09:30"]), false, 0)).toBe(9 * 60 + 15);
  });

  // Formule littérale de la spec : min(maintenant − 30, premier début) — voir decisions.json (QA).
  it("aujourd'hui, avant le premier élément : maintenant − 30 min", () => {
    expect(minuteDefilementInitial(cal(["09:00"]), true, 8 * 60 + 45)).toBe(8 * 60 + 15);
  });

  it("aujourd'hui, en cours de journée : premier début (sans −15), jamais au-delà", () => {
    expect(minuteDefilementInitial(cal(["09:00"]), true, 14 * 60)).toBe(9 * 60);
  });

  it("borné au début de l'axe", () => {
    expect(minuteDefilementInitial(cal(["08:05"]), false, 0)).toBe(8 * 60);
  });

  it("borné à la fin de l'axe", () => {
    expect(minuteDefilementInitial(cal(["09:00"], { debut: 480, fin: 600 }), true, 23 * 60)).toBe(9 * 60);
    expect(minuteDefilementInitial(cal(["11:00"], { debut: 480, fin: 600 }), false, 0)).toBe(600);
  });

  it("aucune barre : début de l'axe", () => {
    expect(minuteDefilementInitial(cal([]), false, 0)).toBe(8 * 60);
    expect(minuteDefilementInitial(cal([]), true, 15 * 60)).toBe(8 * 60);
  });

  it("CA1 — formule locale, samedi : premier match à 09:00 → défilement à 08:45", () => {
    const c = construireCalendrier(structureLocale(), "J1", matchsLocaux(), creneauxLocaux());
    expect(minuteDefilementInitial(c, false, 0)).toBe(8 * 60 + 45);
  });
});

describe("hauteurLigne (R5)", () => {
  it("remplit la hauteur disponible, bornée à [44, 64]", () => {
    // (600 − 36 − 10) / 10 = 55,4 → 55
    expect(hauteurLigne(600, 10)).toBe(55);
    expect(hauteurLigne(2000, 3)).toBe(HAUTEUR_LIGNE_MAX);
    expect(hauteurLigne(400, 20)).toBe(HAUTEUR_LIGNE_MIN);
  });

  it("valeur exacte aux bornes", () => {
    expect(hauteurLigne(HAUTEUR_ENTETE_CALENDRIER + 10 + 64 * 4, 4)).toBe(64);
    expect(hauteurLigne(HAUTEUR_ENTETE_CALENDRIER + 10 + 44 * 4, 4)).toBe(44);
  });

  it("aucune ligne ou hauteur invalide : minimum", () => {
    expect(hauteurLigne(800, 0)).toBe(HAUTEUR_LIGNE_MIN);
    expect(hauteurLigne(800, -1)).toBe(HAUTEUR_LIGNE_MIN);
    expect(hauteurLigne(Number.NaN, 5)).toBe(HAUTEUR_LIGNE_MIN);
    expect(hauteurLigne(Number.POSITIVE_INFINITY, 5)).toBe(HAUTEUR_LIGNE_MIN);
  });
});

describe("libelleBarre (R3)", () => {
  const b = { libelle: "vs La Roche", libelleCourt: "5v5" };
  // « vs La Roche » : 11 × 5,5 + 8 = 68,5 px ; « 5v5 » : 3 × 5,5 + 8 = 24,5 px.

  it("libellé complet s'il tient", () => {
    expect(libelleBarre(b, 69)).toBe("vs La Roche");
    expect(libelleBarre(b, 200)).toBe("vs La Roche");
  });

  it("repli sur le libellé court", () => {
    expect(libelleBarre(b, 68)).toBe("5v5");
    expect(libelleBarre(b, 25)).toBe("5v5");
  });

  it("rien si même le court ne tient pas", () => {
    expect(libelleBarre(b, 24)).toBeNull();
    expect(libelleBarre(b, 0)).toBeNull();
  });

  it("libellés vides : rien", () => {
    expect(libelleBarre({ libelle: "", libelleCourt: "" }, 500)).toBeNull();
  });
});

describe("construireCalendrier — libellés, teintes et infobulles (R2, R3)", () => {
  const c = () => construireCalendrier(structureLocale(), "J1", matchsLocaux(), creneauxLocaux());
  const ligne = (nom: string) => c().lignes.find((l) => l.libelle === nom)!;

  it("barre de match sur une ligne d'équipe : « vs adversaire », court = type, teinte 5v5", () => {
    const premier = ligne("Champigny").barres[0];
    expect(premier).toMatchObject({
      type: "match",
      debut: "09:00",
      fin: "09:27",
      libelle: "vs Rennes",
      libelleCourt: "5v5",
      couleur: COULEUR_MATCH_HEX["5v5"],
    });
    expect(premier.infobulle).toBe("Match 5v5 · 09:00–09:27 · vs Rennes");
  });

  it("barre d'activité : libellé = activité, court = initiale, infobulle « Libellé · HH:mm–HH:mm »", () => {
    const challenge = ligne("Champigny").barres.find((x) => x.type === "activite")!;
    expect(challenge).toMatchObject({
      libelle: "Challenge",
      libelleCourt: "C",
      couleur: couleurActiviteHex(structureLocale(), 1),
    });
    expect(challenge.infobulle).toBe("Challenge · 10:10–10:50");
    expect(challenge.incertain).toBeUndefined();
  });

  it("aucune heure avec secondes ni tiret simple dans les infobulles", () => {
    for (const l of c().lignes)
      for (const x of l.barres) {
        expect(x.infobulle).not.toMatch(/\d{2}:\d{2}:\d{2}/);
        expect(x.infobulle).toMatch(/\d{2}:\d{2}–\d{2}:\d{2}/);
      }
  });

  it("créneau à l'horaire incertain : barre marquée et mention en fin d'infobulle", () => {
    const creneaux = creneauxLocaux().map((x) => (x.id === 202 ? { ...x, horaireIncertain: true } : x));
    const repas = construireCalendrier(structureLocale(), "J2", matchsLocaux(), creneaux)
      .lignes.find((l) => l.libelle === "Champigny")!
      .barres.find((x) => x.type === "activite")!;
    expect(repas.incertain).toBe(true);
    expect(repas.infobulle).toBe(`Repas · 11:20–12:05 · ${MENTION_HORAIRE_INCERTAIN}`);
  });

  it("ligne de groupe : libellé « A vs B » (libellés d'attente nettoyés)", () => {
    const demi = construireCalendrier(structureLocale(), "J2", matchsLocaux(), []).lignes.find(
      (l) => l.type === "groupe" && l.barres.some((x) => x.debut === "11:02"),
    )!;
    expect(demi.barres[0].libelle).toBe("1er Poule A vs 2e Poule B");
    expect(demi.barres[0].libelleCourt).toBe("5v5");
  });
});
