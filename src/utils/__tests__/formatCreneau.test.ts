import { describe, it, expect } from "vitest";
import {
  abregerJour,
  compteARebours,
  contexteListe,
  formatCreneau,
  grouperParJour,
  heureCreneau,
  libelleJourDe,
  libelleJourLong,
  libelleOngletJour,
  nbJoursDistincts,
  prochainMatchDans,
} from "../formatCreneau";
import { jour, structure } from "./tournoi5v5.fixture";

/** Spec ux-dates-heures-multi-jours — formateur partagé (Arch D1, D6). */

const LOCALE = structure({
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
});

const SAM_9H = "2027-05-29T07:00:00Z"; // 09:00 à Paris (UTC+2)
const DIM_8H = "2027-05-30T06:00:00Z"; // 08:00 à Paris
const HMS = /\d{2}:\d{2}:\d{2}/;

describe("heureCreneau", () => {
  it("HH:mm à Paris, sans secondes", () => {
    expect(heureCreneau(SAM_9H)).toBe("09:00");
    expect(heureCreneau("2027-05-29T16:26:59Z")).toBe("18:26");
    // Heure d'hiver (UTC+1)
    expect(heureCreneau("2026-12-06T23:30:00Z")).toBe("00:30");
  });
});

describe("abregerJour", () => {
  it("3 premières lettres + point", () => {
    expect(abregerJour("Samedi")).toBe("Sam.");
    expect(abregerJour("Dimanche")).toBe("Dim.");
    expect(abregerJour("Lundi")).toBe("Lun.");
    expect(abregerJour("Mercredi")).toBe("Mer.");
    expect(abregerJour(" Mardi ")).toBe("Mar.");
  });

  it("libellé court inchangé", () => {
    expect(abregerJour("J1")).toBe("J1");
  });
});

describe("libelleJourDe", () => {
  it("libellé de structure.jours pour un jour du tournoi", () => {
    const s = structure({ jours: [jour("J1", 1, "2027-05-29", "Jour des poules")] });
    expect(libelleJourDe(s, SAM_9H)).toBe("Jour des poules");
  });

  it("hors tournoi ou sans structure : jour de semaine de Paris, capitalisé", () => {
    expect(libelleJourDe(LOCALE, "2027-06-01T10:00:00Z")).toBe("Mardi");
    expect(libelleJourDe(null, SAM_9H)).toBe("Samedi");
    // 23:30 UTC le vendredi = samedi 01:30 à Paris
    expect(libelleJourDe(undefined, "2027-05-28T23:30:00Z")).toBe("Samedi");
  });
});

describe("formatCreneau (R2)", () => {
  it("liste mono-jour → « 09:00 »", () => {
    expect(formatCreneau(SAM_9H, LOCALE, "heure")).toBe("09:00");
  });

  it("liste multi-jours → « Sam. 09:00 », « Dim. 08:00 »", () => {
    expect(formatCreneau(SAM_9H, LOCALE, "multi-jours")).toBe("Sam. 09:00");
    expect(formatCreneau(DIM_8H, LOCALE, "multi-jours")).toBe("Dim. 08:00");
  });

  it("en-tête de fiche match → « Samedi 29 mai · 09:00 »", () => {
    expect(formatCreneau(SAM_9H, LOCALE, "entete")).toBe("Samedi 29 mai · 09:00");
    expect(formatCreneau(DIM_8H, LOCALE, "entete")).toBe("Dimanche 30 mai · 08:00");
  });

  it("phrase → « samedi 09:00 »", () => {
    expect(formatCreneau(SAM_9H, LOCALE, "phrase")).toBe("samedi 09:00");
  });

  it("jamais de secondes", () => {
    for (const c of ["heure", "multi-jours", "entete", "phrase"] as const) {
      expect(formatCreneau("2027-05-29T07:00:42Z", LOCALE, c)).not.toMatch(HMS);
    }
  });
});

describe("libelleJourLong / libelleOngletJour (R1, R3)", () => {
  it("intercalaire « Dimanche 30 mai »", () => {
    expect(libelleJourLong(LOCALE, DIM_8H)).toBe("Dimanche 30 mai");
  });

  it("onglet « Sam. 29/05 » depuis jour.libelle et jour.date", () => {
    expect(libelleOngletJour(LOCALE.jours[0])).toBe("Sam. 29/05");
    expect(libelleOngletJour(LOCALE.jours[1])).toBe("Dim. 30/05");
    expect(libelleOngletJour(jour("J3", 3, "2028-06-05", "Lundi"))).toBe("Lun. 05/06");
  });
});

describe("nbJoursDistincts / contexteListe", () => {
  it("compte les dates de Paris (pas UTC)", () => {
    expect(nbJoursDistincts([])).toBe(0);
    expect(nbJoursDistincts([SAM_9H, "2027-05-29T16:00:00Z"])).toBe(1);
    expect(nbJoursDistincts([SAM_9H, DIM_8H])).toBe(2);
    // 22:30 UTC le samedi = dimanche 00:30 à Paris
    expect(nbJoursDistincts([SAM_9H, "2027-05-29T22:30:00Z"])).toBe(2);
  });

  it("« multi-jours » dès 2 jours, « heure » sinon", () => {
    expect(contexteListe([SAM_9H])).toBe("heure");
    expect(contexteListe([])).toBe("heure");
    expect(contexteListe([SAM_9H, DIM_8H])).toBe("multi-jours");
  });
});

describe("grouperParJour (R3)", () => {
  it("un groupe par jour, dans l'ordre de la liste, avec le libellé long", () => {
    const items = [
      { id: "a", date: SAM_9H },
      { id: "b", date: "2027-05-29T16:26:00Z" },
      { id: "c", date: DIM_8H },
    ];
    const groupes = grouperParJour(items, (i) => i.date, LOCALE);
    expect(groupes.map((g) => [g.cle, g.libelle, g.items.map((i) => i.id)])).toEqual([
      ["2027-05-29", "Samedi 29 mai", ["a", "b"]],
      ["2027-05-30", "Dimanche 30 mai", ["c"]],
    ]);
  });

  it("liste vide → aucun groupe", () => {
    expect(grouperParJour([], (i: { date: string }) => i.date, LOCALE)).toEqual([]);
  });
});

describe("compteARebours / prochainMatchDans (R6)", () => {
  const debut = new Date("2027-05-29T07:00:00Z");

  it("≥ 48 h : « Début du tournoi dans 173 jours »", () => {
    expect(compteARebours(debut, new Date("2026-12-06T10:00:00Z"))).toBe("Début du tournoi dans 173 jours");
    expect(compteARebours(debut, new Date("2027-05-27T07:00:00Z"))).toBe("Début du tournoi dans 2 jours");
  });

  it("< 48 h : « Début dans 10 h 12 », minutes sur deux chiffres", () => {
    expect(compteARebours(debut, new Date("2027-05-28T20:48:00Z"))).toBe("Début dans 10 h 12");
    expect(compteARebours(debut, new Date("2027-05-27T07:01:00Z"))).toBe("Début dans 47 h 59");
    expect(compteARebours(debut, new Date("2027-05-29T05:55:00Z"))).toBe("Début dans 1 h 05");
  });

  it("< 1 h : « Début dans 12 min » ; échéance passée : « Début imminent »", () => {
    expect(compteARebours(debut, new Date("2027-05-29T06:48:00Z"))).toBe("Début dans 12 min");
    expect(compteARebours(debut, new Date("2027-05-29T06:59:50Z"))).toBe("Début dans 1 min");
    expect(compteARebours(debut, new Date("2027-05-29T07:05:00Z"))).toBe("Début imminent");
  });

  it("entre deux matchs : « Prochain match dans 25 min »", () => {
    expect(prochainMatchDans(debut, new Date("2027-05-29T06:35:00Z"))).toBe("Prochain match dans 25 min");
    expect(prochainMatchDans(debut, new Date("2027-05-28T20:48:00Z"))).toBe("Prochain match dans 10 h 12");
    expect(prochainMatchDans(debut, new Date("2027-05-29T07:00:00Z"))).toBe("Prochain match imminent");
  });

  it("jamais de « Live » ni de « j »/« h » collés", () => {
    const textes = [
      compteARebours(debut, new Date("2026-12-06T10:00:00Z")),
      compteARebours(debut, new Date("2027-05-28T20:48:00Z")),
      prochainMatchDans(debut, new Date("2027-05-29T06:35:00Z")),
    ];
    for (const t of textes) {
      expect(t).not.toMatch(/Live|\d+j|\d+h/);
    }
  });
});
