import { describe, expect, it } from "vitest";
import type { ArriveePayload } from "../../../api/challengeSaisie";
import { controlerArrivees, libelleCourse, libellePlace, QUALIFIES_PAR_TOUR } from "../controlesCourse";

// docs/specs/challenge-saisie-j2-finales-vitesse-joueurs.md — miroir des contrôles du back :
// mêmes cas, codes et messages que back/test/domain/challenge/finales-vitesse.spec.ts.
const arr = (...choix: (number | "AB" | null)[]): ArriveePayload[] =>
  choix.map((c, i) => ({ taJoueurId: i + 1, place: c === "AB" ? null : c, abandon: c === "AB" }));
const ids = (a: ArriveePayload[]) => a.map((x) => x.taJoueurId);
const { QF, DF, F } = QUALIFIES_PAR_TOUR;

describe("controlerArrivees", () => {
  it.each([
    ["quart complet", arr(2, 1, 3), QF],
    ["quart avec 2 abandons", arr("AB", 1, "AB"), QF],
    ["demie avec 2 abandons", arr(2, "AB", 1, "AB"), DF],
    ["finale avec 1 arrivant", arr("AB", "AB", 1, "AB"), F],
  ])("accepte : %s", (_nom, arrivees, qualifies) => {
    expect(controlerArrivees(ids(arrivees), arrivees, qualifies)).toEqual({ ok: true });
  });

  it.each([
    ["couloir vide", arr(1, null, 2), QF, "PLACE_MANQUANTE", "Chaque couloir doit avoir une place ou « Ab. »."],
    ["place en double", arr(1, 2, 2), QF, "PLACE_EN_DOUBLE", "La place 2 est donnée deux fois."],
    ["places qui ne se suivent pas", arr(1, 3, "AB"), QF, "PLACES_NON_CONSECUTIVES", "Les places doivent se suivre à partir de 1."],
    ["places sans 1er", arr(2, 3, 4, "AB"), DF, "PLACES_NON_CONSECUTIVES", "Les places doivent se suivre à partir de 1."],
    ["quart sans arrivant", arr("AB", "AB", "AB"), QF, "ARRIVANTS_INSUFFISANTS", "Il faut au moins 1 arrivant pour désigner les qualifiés."],
    ["demie à 1 arrivant", arr(1, "AB", "AB", "AB"), DF, "ARRIVANTS_INSUFFISANTS", "Il faut au moins 2 arrivants pour désigner les qualifiés."],
    ["finale sans arrivant", arr("AB", "AB", "AB", "AB"), F, "ARRIVANTS_INSUFFISANTS", "Il faut au moins 1 arrivant pour désigner les qualifiés."],
  ])("refuse : %s", (_nom, arrivees, qualifies, code, message) => {
    expect(controlerArrivees(ids(arrivees), arrivees, qualifies)).toEqual({ ok: false, code, message });
  });

  it("refuse un coureur étranger, en double ou manquant, et une place avec abandon", () => {
    for (const [partants, arrivees] of [
      [[1, 2], arr(1, 2, 3)],
      [[1, 2, 9], arr(1, 2, 3)],
      [[1, 2, 3, 4], arr(1, 2, 3)],
      [[1, 2], [...arr(1), ...arr(2)]],
    ] as [number[], ArriveePayload[]][]) {
      expect(controlerArrivees(partants, arrivees, 1)).toMatchObject({ code: "COUREUR_INCONNU" });
    }
    expect(controlerArrivees([1], [{ taJoueurId: 1, place: 1, abandon: true }], 1)).toMatchObject({ code: "PLACE_MANQUANTE" });
  });
});

it("libellés des courses et des places", () => {
  expect([
    libelleCourse({ tour: "QF", numero: 3 }),
    libelleCourse({ tour: "DF", numero: 2 }),
    libelleCourse({ tour: "F", numero: 1 }),
    libellePlace(1),
    libellePlace(2),
  ]).toEqual(["Quart 3", "Demie 2", "Finale", "1er", "2e"]);
});
