import { describe, expect, it } from "vitest";
import {
  LARGEUR_ONGLET_BAS,
  MAX_ONGLETS_BAS,
  NOM_TOURNOI_PAR_DEFAUT,
  estOngletActif,
  nbOngletsBas,
  ongletsNavigation,
  repartirOnglets,
  titreCourt,
} from "../navigation";
import type { EditionEtape, ProfilRole } from "../../api/types/inscription.types";
import { structure2026Complete as structure2026 } from "./structure2026.fixture";
import { jour, structure } from "./tournoi5v5.fixture";

/** Spec ux-nav-onglets-debordement-vers-plus — règles pures (Arch D1, D2, D4, D6, D8). */

describe("ongletsNavigation (D1)", () => {
  const ids = (p: { role: ProfilRole | null; etape: EditionEtape | null; publie?: boolean; dossier?: boolean; s?: unknown }) => {
    const o = ongletsNavigation({
      role: p.role,
      etape: p.etape,
      hasDossierAccess: p.dossier ?? false,
      affichagePlanningPublic: p.publie ?? false,
      structure: (p.s ?? structure2026()) as never,
    });
    return { principaux: o.principaux.map((i) => i.id), secondaires: o.secondaires.map((i) => i.id) };
  };

  it("visiteur, tournoi démarré : Accueil, Planning, 5v5, Inscription | Live, Challenge, 3v3", () => {
    expect(ids({ role: null, etape: "TOURNOI_DEMARRE" })).toEqual({
      principaux: ["home", "planning", "tournament", "inscription"],
      secondaires: ["live", "challenge", "threevthree"],
    });
  });

  it("organisateur, tournoi démarré : Inscription, Admin, Table de marque en fin de principaux", () => {
    expect(ids({ role: "ORGANISATEUR", etape: "TOURNOI_DEMARRE" }).principaux).toEqual([
      "home",
      "planning",
      "tournament",
      "inscription",
      "admin",
      "table-de-marque",
    ]);
  });

  it("clôturée non publiée : ni onglets du tournoi ni secondaires ; publiée : tout", () => {
    expect(ids({ role: null, etape: "CLOTUREE" })).toEqual({ principaux: ["home", "inscription"], secondaires: [] });
    expect(ids({ role: null, etape: "CLOTUREE", publie: true }).secondaires).toEqual(["live", "challenge", "threevthree"]);
  });

  it("structure sans challenge ni 3v3 : seuls Live reste en secondaire", () => {
    const s = structure({
      jours: [jour("J1", 1, "2027-05-29", "Samedi")],
      competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: null, jours: ["J1"] }],
      challenge: false,
    });
    expect(ids({ role: null, etape: "TOURNOI_DEMARRE", s })).toEqual({
      principaux: ["home", "planning", "tournament", "inscription"],
      secondaires: ["live"],
    });
  });

  it("responsable d'équipe, tournoi démarré : pas d'Inscription", () => {
    expect(ids({ role: "RESPONSABLE_EQUIPE", etape: "TOURNOI_DEMARRE" }).principaux).toEqual([
      "home",
      "planning",
      "tournament",
    ]);
  });

  it("toutes les entrées ont une icône (R6)", () => {
    const o = ongletsNavigation({
      role: "ORGANISATEUR",
      etape: "TOURNOI_DEMARRE",
      hasDossierAccess: false,
      affichagePlanningPublic: true,
      structure: structure2026(),
    });
    for (const i of [...o.principaux, ...o.secondaires]) expect(i.iconUrl).toBeTruthy();
  });
});

describe("repartirOnglets (D2)", () => {
  const base = { largeurPlus: 80, gap: 4 };

  it("tout tient sans secondaire : pas de « Plus », tous visibles", () => {
    expect(repartirOnglets({ ...base, largeurs: [100, 100], disponible: 204, secondaires: 0 })).toEqual({
      nbVisibles: 2,
      plus: false,
    });
  });

  it("tout tient mais des secondaires existent : « Plus » réservé (CA4)", () => {
    // 100 + 4 + 100 + 4 + 80 = 288
    expect(repartirOnglets({ ...base, largeurs: [100, 100], disponible: 288, secondaires: 2 })).toEqual({
      nbVisibles: 2,
      plus: true,
    });
    expect(repartirOnglets({ ...base, largeurs: [100, 100], disponible: 287, secondaires: 2 })).toEqual({
      nbVisibles: 1,
      plus: true,
    });
  });

  it("la réservation de « Plus » fait basculer le dernier onglet", () => {
    // Sans Plus : 3 × 100 + 2 × 4 = 308 tient dans 320 ; avec Plus (80 + 4), il n'en tient que 2.
    expect(repartirOnglets({ ...base, largeurs: [100, 100, 100, 50], disponible: 320, secondaires: 0 })).toEqual({
      nbVisibles: 2,
      plus: true,
    });
  });

  it("ordre conservé, pas de saut : un onglet court après un long qui ne tient pas reste replié", () => {
    expect(repartirOnglets({ ...base, largeurs: [100, 300, 10], disponible: 300, secondaires: 0 }).nbVisibles).toBe(1);
  });

  it("largeur nulle ou négative : aucun onglet visible, « Plus » porte tout", () => {
    expect(repartirOnglets({ ...base, largeurs: [100], disponible: 0, secondaires: 0 })).toEqual({ nbVisibles: 0, plus: true });
    expect(repartirOnglets({ ...base, largeurs: [100], disponible: -10, secondaires: 1 })).toEqual({ nbVisibles: 0, plus: true });
  });

  it("aucun principal : « Plus » seulement s'il y a des secondaires", () => {
    expect(repartirOnglets({ ...base, largeurs: [], disponible: 500, secondaires: 0 })).toEqual({ nbVisibles: 0, plus: false });
    expect(repartirOnglets({ ...base, largeurs: [], disponible: 500, secondaires: 3 })).toEqual({ nbVisibles: 0, plus: true });
  });

  it("largeurs réelles mesurées (Dev, 2026-12-07) : 1024 px → 4 onglets, 820 px → 2", () => {
    const largeurs = [102, 112, 130, 123]; // Accueil, Planning, Tournoi 5v5, Inscription
    expect(repartirOnglets({ largeurs, largeurPlus: 106, gap: 4, disponible: 598, secondaires: 2 })).toEqual({
      nbVisibles: 4,
      plus: true,
    });
    expect(repartirOnglets({ largeurs, largeurPlus: 106, gap: 4, disponible: 394, secondaires: 2 })).toEqual({
      nbVisibles: 2,
      plus: true,
    });
  });
});

describe("nbOngletsBas (D4, R4)", () => {
  it("constantes : onglets de 64 px, borne de 5", () => {
    expect(LARGEUR_ONGLET_BAS).toBe(64);
    expect(MAX_ONGLETS_BAS).toBe(5);
  });

  it.each([
    [344, 4], // 360 px - px-2
    [374, 4], // 390 px
    [320, 4], // exactement 5 × 64
    [319, 3],
    [1008, 5], // borne
  ])("largeur %i, 6 principaux + secondaires → %i onglets + « Plus »", (largeur, n) => {
    expect(nbOngletsBas(largeur, 6, 3)).toEqual({ nbVisibles: n, plus: true });
  });

  it("tout tient sans secondaire : pas de « Plus », jusqu'à 5 onglets", () => {
    expect(nbOngletsBas(344, 2, 0)).toEqual({ nbVisibles: 2, plus: false });
    expect(nbOngletsBas(344, 5, 0)).toEqual({ nbVisibles: 5, plus: false }); // 5 × 64 = 320 ≤ 344
  });

  it("6 principaux sans secondaire : la borne de 5 impose « Plus »", () => {
    expect(nbOngletsBas(1008, 6, 0)).toEqual({ nbVisibles: 5, plus: true });
  });

  it("peu de principaux et des secondaires : tous visibles + « Plus »", () => {
    expect(nbOngletsBas(344, 2, 3)).toEqual({ nbVisibles: 2, plus: true });
  });

  it("largeur nulle : aucun onglet", () => {
    expect(nbOngletsBas(0, 3, 0)).toEqual({ nbVisibles: 0, plus: true });
    expect(nbOngletsBas(-5, 0, 0)).toEqual({ nbVisibles: 0, plus: false });
  });

  it("aucun dépassement : N onglets + « Plus » × 64 ≤ largeur", () => {
    for (let l = 64; l <= 800; l += 7) {
      const { nbVisibles, plus } = nbOngletsBas(l, 9, 3);
      expect((nbVisibles + (plus ? 1 : 0)) * LARGEUR_ONGLET_BAS).toBeLessThanOrEqual(l);
    }
  });
});

describe("estOngletActif (D6)", () => {
  it.each([
    ["/", "/", true],
    ["/", "/matches", false],
    ["/planning", "/planning", true],
    ["/planning", "/planning/calendaire", true],
    ["/planning", "/planning-ancien", false],
    ["/admin", "/admin/planning/simulation", true],
    ["/tournament/5v5", "/tournament/3v3", false],
  ])("%s sur %s → %s", (path, pathname, attendu) => {
    expect(estOngletActif(path, pathname)).toBe(attendu);
  });
});

describe("titreCourt (D8, R7)", () => {
  it.each([
    ["Tournoi RCHC U11 2027", "RCHC U11 2027"],
    ["tournoi  RCHC U11 2027", "RCHC U11 2027"],
    ["  Tournoi RCHC U11 2027  ", "RCHC U11 2027"],
    ["RCHC U11 2027", "RCHC U11 2027"],
    ["Tournoi", "Tournoi"], // rien après le préfixe : on garde le nom
    ["Tournoiement RCHC", "Tournoiement RCHC"], // pas de préfixe « Tournoi » isolé
  ])("« %s » → « %s »", (nom, attendu) => {
    expect(titreCourt(nom)).toBe(attendu);
  });

  it("sans nom : « RCHC U11 {année} », « RCHC » sans année (spec ux-pages-et-liens-selon-formule R4)", () => {
    expect(titreCourt(null, 2027)).toBe("RCHC U11 2027");
    expect(titreCourt(undefined)).toBe("RCHC");
    expect(titreCourt(undefined, null)).toBe("RCHC");
    expect(titreCourt("   ", 2028)).toBe("RCHC U11 2028");
    expect(titreCourt("   ")).toBe("RCHC");
  });

  it("R4 : repli du nom complet sans année", () => {
    expect(NOM_TOURNOI_PAR_DEFAUT).toBe("Tournoi RCHC");
    expect(NOM_TOURNOI_PAR_DEFAUT).not.toMatch(/\d{4}/);
  });
});
