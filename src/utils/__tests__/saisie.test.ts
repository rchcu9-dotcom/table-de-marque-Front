import { describe, it, expect } from "vitest";
import {
  DUREE_PENALITE_MAX,
  DUREE_PENALITE_MIN,
  DUREE_PENALITE_PAS,
  MESSAGE_CHRONO_EN_MARCHE,
  RACCOURCIS_DUREE,
  dureeValide,
  formatDuree,
  formatMmSs,
  minutesEnSecondes,
  motifSaisieFermee,
  parseMmSs,
  saisieAutorisee,
} from "../saisie";
import { tempsDeJeuCourant } from "../chrono";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.1 à §2.3.

describe("saisieAutorisee (miroir de assertSaisieAutorisee)", () => {
  it.each([
    ["EN_PAUSE", false, true],
    ["EN_PAUSE", true, true],
    ["TERMINE", false, true],
    ["TERMINE", true, false],
    ["EN_COURS", false, false],
    ["ANNONCE", false, false],
    ["PLANIFIE", false, false],
    ["VALIDE", false, false],
  ])("%s (acquis=%s) → %s", (etat, acquis, attendu) => {
    expect(saisieAutorisee(etat, acquis)).toBe(attendu);
  });
});

describe("motifSaisieFermee", () => {
  it("chrono en marche : message exact de la spec", () => {
    expect(motifSaisieFermee("EN_COURS", false)).toBe(MESSAGE_CHRONO_EN_MARCHE);
    expect(MESSAGE_CHRONO_EN_MARCHE).toBe("Chrono en marche : arrête-le pour saisir un but ou une pénalité.");
  });

  it("saisie ouverte : null", () => {
    expect(motifSaisieFermee("EN_PAUSE", false)).toBeNull();
  });

  it.each(["ANNONCE", "PLANIFIE"])("%s : motif générique", (etat) => {
    expect(motifSaisieFermee(etat, false)).toBe("Saisie possible chrono arrêté (match en pause).");
  });

  it("TERMINE acquis : motif générique", () => {
    expect(motifSaisieFermee("TERMINE", true)).toMatch(/chrono arrêté/);
  });

  it("TERMINE non validé : saisie ouverte (journal modifiable avant validation)", () => {
    expect(motifSaisieFermee("TERMINE", false)).toBeNull();
  });

  it.each([false, true])("VALIDE (acquis=%p) : « rouvre le match pour corriger »", (acquis) => {
    expect(motifSaisieFermee("VALIDE", acquis)).toBe("Résultat validé : rouvre le match pour corriger.");
  });
});

describe("parseMmSs", () => {
  it.each([
    ["12:05", 725],
    ["00:00", 0],
    ["0:59", 59],
    [" 27:00 ", 1620],
    ["100:00", 6000],
  ])("« %s » → %i", (s, attendu) => {
    expect(parseMmSs(s)).toBe(attendu);
  });

  it.each(["", "abc", "5:3", "12:60", "12", "12:5a", "-1:00", "1234:00", "12.05"])("« %s » → null", (s) => {
    expect(parseMmSs(s)).toBeNull();
  });
});

describe("formatMmSs", () => {
  it.each([
    [725, "12:05"],
    [0, "00:00"],
    [59.9, "00:59"],
    [-5, "00:00"],
    [6000, "100:00"],
  ])("%d → %s", (s, attendu) => {
    expect(formatMmSs(s)).toBe(attendu);
  });

  it("aller-retour avec parseMmSs", () => {
    for (const s of [0, 1, 61, 725, 1620]) expect(parseMmSs(formatMmSs(s))).toBe(s);
  });
});

describe("formatDuree", () => {
  it.each([
    [60, "1 min"],
    [90, "1 min 30"],
    [30, "30 s"],
    [120, "2 min"],
    [1200, "20 min"],
    [65, "1 min 05"],
  ])("%i → « %s »", (s, attendu) => {
    expect(formatDuree(s)).toBe(attendu);
  });
});

describe("durées de pénalité", () => {
  it("raccourcis : 1, 2, 5 et 10 min", () => {
    expect([...RACCOURCIS_DUREE]).toEqual([60, 120, 300, 600]);
    for (const s of RACCOURCIS_DUREE) expect(dureeValide(s)).toBe(true);
  });

  it("bornes 0,5 à 20 min par pas de 0,5 (identiques au back)", () => {
    expect([DUREE_PENALITE_MIN, DUREE_PENALITE_MAX, DUREE_PENALITE_PAS]).toEqual([30, 1200, 30]);
  });

  it.each([30, 90, 600, 1170, 1200])("%i s valide", (s) => {
    expect(dureeValide(s)).toBe(true);
  });

  it.each([0, 29, 45, 1230, -30, 60.5, Number.NaN])("%d s invalide", (s) => {
    expect(dureeValide(s)).toBe(false);
  });
});

describe("minutesEnSecondes (champ libre)", () => {
  it.each([
    ["1,5", 90],
    ["1.5", 90],
    [" 2 ", 120],
    ["0.5", 30],
    ["20", 1200],
    ["0,25", 15],
  ])("« %s » → %i", (s, attendu) => {
    expect(minutesEnSecondes(s)).toBe(attendu);
  });

  it.each(["", "  ", "abc", "1,5,2"])("« %s » → null", (s) => {
    expect(minutesEnSecondes(s)).toBeNull();
  });
});

describe("tempsDeJeuCourant", () => {
  const maj = "2027-05-22T10:00:00.000Z";
  const t0 = new Date(maj).getTime();

  it("sans état : 0", () => {
    expect(tempsDeJeuCourant(null)).toBe(0);
    expect(tempsDeJeuCourant(undefined)).toBe(0);
  });

  it("chrono arrêté : temps écoulé tel quel", () => {
    expect(
      tempsDeJeuCourant({ tempsEcouleSecondes: 300, chronoEnCours: false, chronoDerniereMajAt: maj }, t0 + 60_000),
    ).toBe(300);
  });

  it("chrono en marche : temps écoulé + secondes depuis la dernière mise à jour (arrondi bas)", () => {
    expect(
      tempsDeJeuCourant({ tempsEcouleSecondes: 300, chronoEnCours: true, chronoDerniereMajAt: maj }, t0 + 12_900),
    ).toBe(312);
  });

  it("en marche sans date de mise à jour : temps écoulé", () => {
    expect(tempsDeJeuCourant({ tempsEcouleSecondes: 10, chronoEnCours: true, chronoDerniereMajAt: null }, t0)).toBe(10);
  });

  it("horloge locale en retard : jamais de temps négatif ajouté", () => {
    expect(
      tempsDeJeuCourant({ tempsEcouleSecondes: 10, chronoEnCours: true, chronoDerniereMajAt: maj }, t0 - 5_000),
    ).toBe(10);
  });
});
