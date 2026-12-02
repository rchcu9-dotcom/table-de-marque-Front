import { describe, it, expect } from "vitest";
import {
  ECART_DOUBLON_SECONDES,
  MAX_PENALISES_SIMULTANES,
  SEUIL_FIN_DE_MATCH,
  blocagesBut,
  blocagesPenalite,
  controleFinDeMatch,
  controlerJournal,
  libelleJoueur,
  niveauGlobal,
  validerBut,
  validerPenalite,
  type Controle,
} from "../controlesSaisie";
import { but, ctx, penalite, REGLES } from "./saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.5 — critère 4 (tests unitaires des contrôles).

const codes = (l: Controle[]) => l.map((c) => c.code);
const saisieBut = (extra: Partial<Parameters<typeof blocagesBut>[0]> = {}) => ({
  equipeId: 10,
  buteurId: 109,
  assist1Id: null,
  assist2Id: null,
  tempsJeuSecondes: 300,
  ...extra,
});
const saisiePen = (extra: Partial<Parameters<typeof blocagesPenalite>[0]> = {}) => ({
  equipeId: 10,
  joueurId: 109,
  typePenaliteCode: "mineure",
  dureeSecondes: 60,
  tempsJeuDebut: 200,
  ...extra,
});

describe("constantes", () => {
  it("doublon ≤ 10 s, plus de 2 pénalisés, 90 %", () => {
    expect([ECART_DOUBLON_SECONDES, MAX_PENALISES_SIMULTANES, SEUIL_FIN_DE_MATCH]).toEqual([10, 2, 0.9]);
  });
});

describe("blocagesBut", () => {
  it("but valide (buteur et deux passeurs de la feuille) : aucun blocage", () => {
    expect(blocagesBut(saisieBut({ assist1Id: 112, assist2Id: 104 }), ctx())).toEqual([]);
  });

  it("APRES_TEMPS_REGLEMENTAIRE : 27:01 bloquant, 27:00 accepté", () => {
    const [c] = blocagesBut(saisieBut({ tempsJeuSecondes: 1621 }), ctx());
    expect(c).toEqual({
      code: "APRES_TEMPS_REGLEMENTAIRE",
      niveau: "bloquant",
      message: "Événement à 27:01, après la fin du temps réglementaire (27:00).",
      cible: null,
    });
    expect(blocagesBut(saisieBut({ tempsJeuSecondes: 1620 }), ctx())).toEqual([]);
  });

  it("JOUEUR_HORS_FEUILLE : buteur d'une autre équipe", () => {
    const l = blocagesBut(saisieBut({ buteurId: 205 }), ctx());
    expect(codes(l)).toEqual(["JOUEUR_HORS_FEUILLE"]);
    expect(l[0].message).toBe("Le buteur n'est pas sur la feuille de match de Rennes.");
  });

  it("JOUEUR_HORS_FEUILLE : passeurs absents, un contrôle par joueur", () => {
    const l = blocagesBut(saisieBut({ assist1Id: 999, assist2Id: 998 }), ctx());
    expect(l.map((c) => c.message)).toEqual([
      "Le 1er passeur n'est pas sur la feuille de match de Rennes.",
      "Le 2e passeur n'est pas sur la feuille de match de Rennes.",
    ]);
  });

  it.each([
    [{ assist1Id: 109 }],
    [{ assist1Id: 112, assist2Id: 109 }],
  ])("PASSEUR_EGAL_BUTEUR : %o", (extra) => {
    expect(codes(blocagesBut(saisieBut(extra), ctx()))).toEqual(["PASSEUR_EGAL_BUTEUR"]);
  });

  it("PASSEURS_IDENTIQUES", () => {
    expect(codes(blocagesBut(saisieBut({ assist1Id: 112, assist2Id: 112 }), ctx()))).toEqual(["PASSEURS_IDENTIQUES"]);
  });

  it("EQUIPE_HORS_MATCH (équipe inconnue ou id 0)", () => {
    expect(codes(blocagesBut(saisieBut({ equipeId: 30 }), ctx()))).toEqual(["EQUIPE_HORS_MATCH"]);
    expect(codes(blocagesBut(saisieBut({ equipeId: 0 }), ctx()))).toEqual(["EQUIPE_HORS_MATCH"]);
  });

  it("cumul de blocages, avec la cible fournie", () => {
    const cible = { type: "but" as const, id: 4 };
    const l = blocagesBut(saisieBut({ tempsJeuSecondes: 2000, assist1Id: 109 }), ctx(), cible);
    expect(codes(l)).toEqual(["APRES_TEMPS_REGLEMENTAIRE", "PASSEUR_EGAL_BUTEUR"]);
    expect(l.every((c) => c.cible === cible && c.niveau === "bloquant")).toBe(true);
  });
});

describe("blocagesPenalite", () => {
  it("pénalité valide : aucun blocage", () => {
    expect(blocagesPenalite(saisiePen(), ctx())).toEqual([]);
  });

  it.each([0, 45, 1230])("DUREE_PENALITE_INVALIDE : %i s", (dureeSecondes) => {
    expect(codes(blocagesPenalite(saisiePen({ dureeSecondes }), ctx()))).toEqual(["DUREE_PENALITE_INVALIDE"]);
  });

  it("joueur pénalisé hors feuille", () => {
    const l = blocagesPenalite(saisiePen({ joueurId: 205 }), ctx());
    expect(l).toEqual([
      expect.objectContaining({
        code: "JOUEUR_HORS_FEUILLE",
        message: "Le joueur pénalisé n'est pas sur la feuille de match de Rennes.",
      }),
    ]);
  });

  it("après le temps réglementaire", () => {
    expect(codes(blocagesPenalite(saisiePen({ tempsJeuDebut: 1700 }), ctx()))).toEqual(["APRES_TEMPS_REGLEMENTAIRE"]);
  });
});

describe("validerBut (avant envoi)", () => {
  it("DOUBLON_PROBABLE : un but de la même équipe à 5 s, alerte ciblant le but existant", () => {
    const l = validerBut(saisieBut({ tempsJeuSecondes: 305 }), ctx({ buts: [but(1, { tempsJeuSecondes: 300 })] }));
    expect(l).toEqual([
      {
        code: "DOUBLON_PROBABLE",
        niveau: "alerte",
        message: "Doublon probable : deux buts de Rennes à 05:05 et 05:00.",
        cible: { type: "but", id: 1 },
      },
    ]);
  });

  it("écart de 10 s : doublon ; 11 s : pas de doublon", () => {
    const c = ctx({ buts: [but(1, { tempsJeuSecondes: 300 })] });
    expect(codes(validerBut(saisieBut({ tempsJeuSecondes: 310 }), c))).toEqual(["DOUBLON_PROBABLE"]);
    expect(validerBut(saisieBut({ tempsJeuSecondes: 311 }), c)).toEqual([]);
    expect(codes(validerBut(saisieBut({ tempsJeuSecondes: 290 }), c))).toEqual(["DOUBLON_PROBABLE"]);
  });

  it("but de l'autre équipe au même instant : pas de doublon", () => {
    const c = ctx({ buts: [but(1, { equipeId: 20, buteurId: 205 })] });
    expect(validerBut(saisieBut(), c)).toEqual([]);
  });

  it("correction : le but corrigé ne se compte pas comme doublon de lui-même", () => {
    const c = ctx({ buts: [but(1, { tempsJeuSecondes: 300 })] });
    expect(validerBut(saisieBut({ buteurId: 112 }), c, 1)).toEqual([]);
  });

  it("bloquants et alertes cumulés", () => {
    const c = ctx({ buts: [but(1)] });
    expect(codes(validerBut(saisieBut({ assist1Id: 109 }), c))).toEqual(["PASSEUR_EGAL_BUTEUR", "DOUBLON_PROBABLE"]);
  });
});

describe("validerPenalite (avant envoi)", () => {
  it("JOUEUR_DEJA_PENALISE : pénalité antérieure du même joueur", () => {
    const l = validerPenalite(saisiePen({ tempsJeuDebut: 500 }), ctx({ penalites: [penalite(1, { tempsJeuDebut: 100 })] }));
    expect(l).toEqual([
      {
        code: "JOUEUR_DEJA_PENALISE",
        niveau: "alerte",
        message: "n°9 Martin (Rennes) a déjà été pénalisé dans ce match.",
        cible: null,
      },
    ]);
  });

  it("pénalité postérieure du joueur ou d'un autre joueur : pas d'alerte", () => {
    expect(validerPenalite(saisiePen({ tempsJeuDebut: 100 }), ctx({ penalites: [penalite(1, { tempsJeuDebut: 500 })] }))).toEqual([]);
    expect(validerPenalite(saisiePen(), ctx({ penalites: [penalite(1, { joueurId: 112, tempsJeuDebut: 10 })] }))).toEqual([]);
  });

  it("correction : la pénalité corrigée est exclue", () => {
    const c = ctx({ penalites: [penalite(1, { tempsJeuDebut: 100 })] });
    expect(validerPenalite(saisiePen({ tempsJeuDebut: 150 }), c, 1)).toEqual([]);
  });

  it("TROP_DE_PENALISES : un 3e joueur de la même équipe pénalisé pendant deux pénalités en cours", () => {
    const c = ctx({
      penalites: [
        penalite(1, { joueurId: 112, tempsJeuDebut: 100, dureeSecondes: 120 }),
        penalite(2, { joueurId: 104, tempsJeuDebut: 150, dureeSecondes: 120 }),
      ],
    });
    const l = validerPenalite(saisiePen({ joueurId: 109, tempsJeuDebut: 200 }), c);
    expect(l).toEqual([
      expect.objectContaining({
        code: "TROP_DE_PENALISES",
        niveau: "alerte",
        message: "3 joueurs de Rennes pénalisés en même temps à 03:20.",
      }),
    ]);
  });

  it("TROP_DE_PENALISES : pas d'alerte si une pénalité est finie, ou si elle est contre l'autre équipe", () => {
    const fini = ctx({
      penalites: [
        penalite(1, { joueurId: 112, tempsJeuDebut: 100, dureeSecondes: 60 }),
        penalite(2, { joueurId: 104, tempsJeuDebut: 150, dureeSecondes: 120 }),
      ],
    });
    expect(validerPenalite(saisiePen({ tempsJeuDebut: 160 }), fini)).toEqual([]);
    const autre = ctx({
      penalites: [
        penalite(1, { equipeId: 20, joueurId: 205, tempsJeuDebut: 100, dureeSecondes: 300 }),
        penalite(2, { joueurId: 104, tempsJeuDebut: 150, dureeSecondes: 300 }),
      ],
    });
    expect(validerPenalite(saisiePen({ tempsJeuDebut: 200 }), autre)).toEqual([]);
  });

  it("deux pénalités simultanées du même joueur : un seul joueur compté", () => {
    const c = ctx({
      penalites: [
        penalite(1, { joueurId: 112, tempsJeuDebut: 100, dureeSecondes: 300 }),
        penalite(2, { joueurId: 109, tempsJeuDebut: 150, dureeSecondes: 300 }),
      ],
    });
    expect(codes(validerPenalite(saisiePen({ joueurId: 109, tempsJeuDebut: 200 }), c))).toEqual(["JOUEUR_DEJA_PENALISE"]);
  });
});

describe("controleFinDeMatch", () => {
  it("sous 90 % du temps réglementaire : alerte sans cible", () => {
    expect(controleFinDeMatch(1200, REGLES)).toEqual({
      code: "FIN_AVANT_90_POURCENT",
      niveau: "alerte",
      message: "Chrono arrêté à 20:00 sur 27:00 (74 %), avant 90 % du temps réglementaire.",
      cible: null,
    });
  });

  it("à 90 % pile (1458 s) et au-delà : null", () => {
    expect(controleFinDeMatch(1458, REGLES)).toBeNull();
    expect(controleFinDeMatch(1620, REGLES)).toBeNull();
    expect(controleFinDeMatch(1457, REGLES)).not.toBeNull();
  });

  it("temps réglementaire nul : null", () => {
    expect(controleFinDeMatch(0, { tempsReglementaireSecondes: 0 })).toBeNull();
  });
});

describe("controlerJournal (onglet Contrôles)", () => {
  it("journal propre : aucun contrôle", () => {
    expect(
      controlerJournal(ctx({ buts: [but(1), but(2, { equipeId: 20, buteurId: 205, tempsJeuSecondes: 302 })], penalites: [penalite(3)] })),
    ).toEqual([]);
  });

  it("doublon : un contrôle par but, chacun ciblant son but", () => {
    const l = controlerJournal(ctx({ buts: [but(2, { tempsJeuSecondes: 295 }), but(1, { tempsJeuSecondes: 300 })] }));
    expect(l.map((c) => [c.code, c.cible])).toEqual([
      ["DOUBLON_PROBABLE", { type: "but", id: 2 }],
      ["DOUBLON_PROBABLE", { type: "but", id: 1 }],
    ]);
  });

  it("joueur déjà pénalisé : seule la pénalité postérieure est signalée", () => {
    const l = controlerJournal(ctx({ penalites: [penalite(5, { tempsJeuDebut: 600 }), penalite(4, { tempsJeuDebut: 100 })] }));
    expect(l.map((c) => [c.code, c.cible])).toEqual([["JOUEUR_DEJA_PENALISE", { type: "penalite", id: 5 }]]);
  });

  it("même temps de jeu : l'id le plus récent est signalé", () => {
    const l = controlerJournal(ctx({ penalites: [penalite(4), penalite(5)] }));
    expect(l.map((c) => c.cible)).toEqual([{ type: "penalite", id: 5 }]);
  });

  it("trop de pénalisés : signalé sur la pénalité qui fait passer à 3", () => {
    const l = controlerJournal(
      ctx({
        penalites: [
          penalite(1, { joueurId: 112, tempsJeuDebut: 100, dureeSecondes: 120 }),
          penalite(2, { joueurId: 104, tempsJeuDebut: 110, dureeSecondes: 120 }),
          penalite(3, { joueurId: 109, tempsJeuDebut: 120, dureeSecondes: 60 }),
        ],
      }),
    );
    expect(l.map((c) => [c.code, c.cible?.id])).toEqual([["TROP_DE_PENALISES", 3]]);
  });

  it("données antérieures invalides : bloquants ciblés, listés avant les alertes", () => {
    const l = controlerJournal(
      ctx({
        buts: [but(1, { tempsJeuSecondes: 100 }), but(2, { tempsJeuSecondes: 105 }), but(3, { buteurId: 205, tempsJeuSecondes: 900 })],
        penalites: [penalite(7, { dureeSecondes: 45 })],
      }),
    );
    expect(l.map((c) => c.niveau)).toEqual(["bloquant", "bloquant", "alerte", "alerte"]);
    expect(l.slice(0, 2).map((c) => [c.code, c.cible])).toEqual([
      ["JOUEUR_HORS_FEUILLE", { type: "but", id: 3 }],
      ["DUREE_PENALITE_INVALIDE", { type: "penalite", id: 7 }],
    ]);
  });

  it("temps réglementaire réduit depuis la saisie : le but devient bloquant", () => {
    const l = controlerJournal(ctx({ regles: { tempsReglementaireSecondes: 240 }, buts: [but(1, { tempsJeuSecondes: 300 })] }));
    expect(codes(l)).toEqual(["APRES_TEMPS_REGLEMENTAIRE"]);
  });

  it("FIN_AVANT_90_POURCENT seulement en TERMINE", () => {
    expect(controlerJournal(ctx({ etat: "EN_PAUSE", tempsEcouleSecondes: 600 }))).toEqual([]);
    const l = controlerJournal(ctx({ etat: "TERMINE", tempsEcouleSecondes: 600 }));
    expect(l).toEqual([expect.objectContaining({ code: "FIN_AVANT_90_POURCENT", cible: null })]);
    expect(controlerJournal(ctx({ etat: "TERMINE", tempsEcouleSecondes: 1620 }))).toEqual([]);
  });
});

describe("niveauGlobal (pastille)", () => {
  const b: Controle = { code: "PASSEUR_EGAL_BUTEUR", niveau: "bloquant", message: "", cible: null };
  const a: Controle = { code: "DOUBLON_PROBABLE", niveau: "alerte", message: "", cible: null };

  it("vert / orange / rouge", () => {
    expect(niveauGlobal([])).toBe("vert");
    expect(niveauGlobal([a])).toBe("orange");
    expect(niveauGlobal([a, b])).toBe("rouge");
    expect(niveauGlobal([b])).toBe("rouge");
  });
});

describe("libelleJoueur", () => {
  it("n° et nom, ou identifiant si absent de la feuille", () => {
    expect(libelleJoueur(ctx(), 20, 207)).toBe("n°7 Roux");
    expect(libelleJoueur(ctx(), 10, 207)).toBe("joueur #207");
  });
});
