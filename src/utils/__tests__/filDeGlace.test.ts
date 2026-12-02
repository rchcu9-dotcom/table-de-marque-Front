import { describe, expect, it } from "vitest";
import {
  agendaDeLaGlace,
  choisirMatchOuvert,
  construireFilDeGlace,
  dernierMatchDeLaGlace,
  dernierResultat,
  heure,
  matchSuivantNonAcquis,
  surfacagePrecedant,
  trouverMatch,
  type FilCarte,
} from "../filDeGlace";
import { agenda2027, iso, match, surfacage } from "./agenda-2027.fixture";

/** Représentation lisible d'un fil : « 28 · S09:48 · [29] · 30 … ». */
function resume(fil: FilCarte[]): string[] {
  return fil.map((c) =>
    c.kind === "surfacage"
      ? `surf ${heure(c.debut)}-${heure(c.fin)}`
      : `${c.role === "ancre" ? "[" : ""}${c.match.numMatch}${c.role === "ancre" ? "]" : ""}:${c.role}`,
  );
}

describe("construireFilDeGlace", () => {
  it("critère 1 : N°29 ouvert → N°28, surfaçage 09:48, N°29, N°30, surfaçage 11:02, N°31", () => {
    const agenda = agenda2027({ 29: { etat: "EN_COURS" } });

    expect(resume(construireFilDeGlace(agenda, 29))).toEqual([
      "28:precedent",
      "surf 09:48-10:08",
      "[29]:ancre",
      "30:suivant",
      "surf 11:02-11:45",
      "31:suivant",
    ]);
  });

  it("ignore les matchs de l'autre glace (3v3 PG intercalé dans le temps)", () => {
    const nums = construireFilDeGlace(agenda2027(), 29)
      .filter((c) => c.kind === "match")
      .map((c) => (c.kind === "match" ? c.match.numMatch : 0));

    expect(nums).not.toContain(120);
  });

  it("le précédent porte son résultat (score acquis)", () => {
    const [precedent] = construireFilDeGlace(agenda2027(), 29);

    expect(precedent).toMatchObject({ kind: "match", role: "precedent", match: { numMatch: 28, resultatAcquis: true, score1: 3, score2: 1 } });
  });

  it("premier match de la journée : pas de précédent, pas de surfaçage avant", () => {
    const agenda = [surfacage(1, "08:30"), match(1, "09:00"), match(2, "09:27"), match(3, "09:54")];

    expect(resume(construireFilDeGlace(agenda, 1))).toEqual(["[1]:ancre", "2:suivant", "3:suivant"]);
  });

  it("moins de 2 suivants : le fil s'arrête au dernier match, sans surfaçage final", () => {
    const agenda = agenda2027();

    expect(resume(construireFilDeGlace(agenda, 31))).toEqual([
      "30:precedent",
      "surf 11:02-11:45",
      "[31]:ancre",
      "32:suivant",
    ]);
  });

  it("dernier match du jour : ne déborde pas sur le jour suivant", () => {
    expect(resume(construireFilDeGlace(agenda2027(), 32))).toEqual(["31:precedent", "[32]:ancre"]);
  });

  it("un surfaçage en fin de journée, après le dernier suivant, n'est pas affiché", () => {
    const agenda = [match(1, "09:00"), match(2, "09:27"), surfacage(9, "09:54")];

    expect(resume(construireFilDeGlace(agenda, 1))).toEqual(["[1]:ancre", "2:suivant"]);
  });

  it("invariant : un surfaçage du fil est toujours suivi d'un match, sa fin est donc connue", () => {
    const agenda = [match(1, "09:00"), surfacage(9, "09:27"), match(2, "09:54"), surfacage(10, "10:21")];
    const fil = construireFilDeGlace(agenda, 2, 2);

    expect(resume(fil)).toEqual(["1:precedent", "surf 09:27-09:54", "[2]:ancre"]);
    for (const carte of construireFilDeGlace(agenda2027(), 29)) {
      if (carte.kind === "surfacage") expect(carte.fin).not.toBeNull();
    }
  });

  it("plusieurs surfaçages consécutifs sont tous intercalés", () => {
    const agenda = [match(1, "09:00"), surfacage(8, "09:27"), surfacage(9, "09:40"), match(2, "10:00")];

    expect(resume(construireFilDeGlace(agenda, 2))).toEqual([
      "1:precedent",
      "surf 09:27-09:40",
      "surf 09:40-10:00",
      "[2]:ancre",
    ]);
  });

  it("nbSuivants paramétrable", () => {
    expect(construireFilDeGlace(agenda2027(), 29, 0).filter((c) => c.kind === "match")).toHaveLength(2);
    expect(construireFilDeGlace(agenda2027(), 29, 3).filter((c) => c.kind === "match")).toHaveLength(5);
  });

  it("fil d'un match 3v3 : seulement la petite glace", () => {
    const agenda = [...agenda2027(), match(121, "10:45", { surface: "PG", competitionType: "3v3" })];

    expect(resume(construireFilDeGlace(agenda, 120))).toEqual(["[120]:ancre", "121:suivant"]);
  });

  it("agenda non trié : l'ordre de passage est rétabli (heure puis numéro)", () => {
    const agenda = [...agenda2027()].reverse();

    expect(resume(construireFilDeGlace(agenda, 29))[0]).toBe("28:precedent");
  });

  it("match inconnu : fil vide", () => {
    expect(construireFilDeGlace(agenda2027(), 999)).toEqual([]);
  });
});

describe("agendaDeLaGlace", () => {
  it("même jour et même glace que l'ancre", () => {
    const items = agendaDeLaGlace(agenda2027(), match(29, "10:08"));

    expect(items.every((i) => i.surface === "GG" && i.jour === "J1")).toBe(true);
    expect(items).toHaveLength(7);
  });
});

describe("surfacagePrecedant", () => {
  it("critère 2 : le N°31 (11:45) est précédé du surfaçage de 11:02", () => {
    expect(surfacagePrecedant(agenda2027(), 31)).toEqual({ debut: iso("11:02"), fin: iso("11:45") });
  });

  it("null si l'élément précédent est un match", () => {
    expect(surfacagePrecedant(agenda2027(), 30)).toBeNull();
  });

  it("null pour le premier élément ou un match inconnu", () => {
    expect(surfacagePrecedant([match(1, "09:00")], 1)).toBeNull();
    expect(surfacagePrecedant(agenda2027(), 999)).toBeNull();
  });
});

describe("choisirMatchOuvert", () => {
  it("le match en cours prime", () => {
    expect(choisirMatchOuvert(agenda2027({ 30: { etat: "EN_PAUSE" } }), "GG")?.numMatch).toBe(30);
  });

  it("ANNONCE compte comme en cours (match ouvert)", () => {
    expect(choisirMatchOuvert(agenda2027({ 31: { etat: "ANNONCE" } }), "GG")?.numMatch).toBe(31);
  });

  it("sans match en cours : le premier non acquis dans l'ordre de passage", () => {
    expect(choisirMatchOuvert(agenda2027(), "GG")?.numMatch).toBe(29);
  });

  it("ignore les matchs acquis, y compris un TERMINE", () => {
    const agenda = agenda2027({ 29: { etat: "TERMINE", resultatAcquis: true } });

    expect(choisirMatchOuvert(agenda, "GG")?.numMatch).toBe(30);
  });

  it("respecte la glace demandée", () => {
    expect(choisirMatchOuvert(agenda2027(), "PG")?.numMatch).toBe(120);
  });

  it("null si tout est acquis ou si la glace est vide", () => {
    const tout = agenda2027().map((i) => (i.type === "match" ? { ...i, resultatAcquis: true, etat: "TERMINE" } : i));
    expect(choisirMatchOuvert(tout, "GG")).toBeNull();
    expect(choisirMatchOuvert([], "GG")).toBeNull();
  });
});

describe("matchSuivantNonAcquis", () => {
  it("critère 2 : après validation du N°30, le suivant est le N°31", () => {
    const agenda = agenda2027({ 29: { etat: "TERMINE", resultatAcquis: true }, 30: { etat: "TERMINE", resultatAcquis: true } });

    expect(matchSuivantNonAcquis(agenda, 30)?.numMatch).toBe(31);
  });

  it("saute les matchs déjà acquis et les surfaçages", () => {
    const agenda = agenda2027({ 31: { resultatAcquis: true } });

    expect(matchSuivantNonAcquis(agenda, 30)?.numMatch).toBe(32);
  });

  it("passe au jour suivant sur la même glace", () => {
    expect(matchSuivantNonAcquis(agenda2027(), 32)?.numMatch).toBe(40);
  });

  it("reste sur la glace du match (3v3 → rien d'autre en PG)", () => {
    expect(matchSuivantNonAcquis(agenda2027(), 120)).toBeNull();
  });

  it("null pour un match inconnu", () => {
    expect(matchSuivantNonAcquis(agenda2027(), 999)).toBeNull();
  });
});

describe("dernierMatchDeLaGlace", () => {
  it("dernier match de la glace, tous jours confondus", () => {
    expect(dernierMatchDeLaGlace(agenda2027(), "GG")?.numMatch).toBe(40);
    expect(dernierMatchDeLaGlace(agenda2027(), "PG")?.numMatch).toBe(120);
  });

  it("null pour une glace sans match", () => {
    expect(dernierMatchDeLaGlace([surfacage(1, "09:00")], "GG")).toBeNull();
  });
});

describe("dernierResultat", () => {
  it("dernier match acquis avant le match, même glace et même jour", () => {
    expect(dernierResultat(agenda2027(), 31)?.numMatch).toBe(28);
    expect(dernierResultat(agenda2027({ 30: { resultatAcquis: true } }), 31)?.numMatch).toBe(30);
  });

  it("null s'il n'y en a pas, ou d'un autre jour", () => {
    expect(dernierResultat(agenda2027(), 28)).toBeNull();
    expect(dernierResultat(agenda2027({ 32: { resultatAcquis: true } }), 40)).toBeNull();
  });
});

describe("trouverMatch / heure", () => {
  it("trouverMatch ignore les surfaçages et les entrées absentes", () => {
    expect(trouverMatch(agenda2027(), 29)?.numMatch).toBe(29);
    expect(trouverMatch(agenda2027(), 1029)).toBeNull();
    expect(trouverMatch(undefined, 29)).toBeNull();
    expect(trouverMatch(agenda2027(), null)).toBeNull();
  });

  it("heure : HH:MM à Paris, vide si absente ou invalide", () => {
    expect(heure("2027-05-22T10:08:00+02:00")).toBe("10:08");
    expect(heure("2027-05-22T08:08:00Z")).toBe("10:08");
    expect(heure(null)).toBe("");
    expect(heure("n'importe quoi")).toBe("");
  });
});
