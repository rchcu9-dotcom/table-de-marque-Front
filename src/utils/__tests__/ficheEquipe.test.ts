import { describe, expect, it } from "vitest";
import type { ChallengeAttempt } from "../../api/challenge";
import type { Match } from "../../api/match";
import {
  aDesResultatsChallenge,
  filProchains,
  groupesDeLEquipe,
  joursDuGroupe,
  meilleursChallenge,
  parcoursDepuisGroupe,
  parserLibelleRang,
  titreGroupe,
} from "../ficheEquipe";
import {
  AVANT_TOURNOI,
  FE,
  WEASPORT,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "./ficheEquipe.fixture";
import { classementsGraphe, matchsGraphe, structureGraphe } from "./tournoi5v5.fixture";

// Spec ux-fiche-equipe-selon-formule — R1-R4 / CA1-CA3 (Arch D2-D5).

const S = structureLocale();
const brassage = S.phases[0];
const pouleA = brassage.groupes[0];
const champigny = (m: Match) => m.teamA === "Champigny" || m.teamB === "Champigny";

describe("parserLibelleRang", () => {
  it.each([
    ["1er Groupe Poule A", 1, "Poule A"],
    ["2e Groupe Poule A", 2, "Poule A"],
    ["1re Groupe Poule B", 1, "Poule B"],
    ["3ème Poule C", 3, "Poule C"],
    ["1er Poule A", 1, "Poule A"],
    ["  12e   Groupe Poule Or  ", 12, "Poule Or"],
  ])("« %s » → rang %i, groupe « %s »", (libelle, rang, groupe) => {
    expect(parserLibelleRang(libelle)).toEqual({ rang, groupe });
  });

  it.each(["Champigny", "Vainqueur Groupe Demi 1", "Perdant Groupe Demi 2", "", "0e Groupe Poule A", "1er"])(
    "« %s » → null",
    (libelle) => {
      expect(parserLibelleRang(libelle)).toBeNull();
    },
  );
});

describe("joursDuGroupe / titreGroupe", () => {
  it("jours des matchs du groupe, libellés de la structure en minuscules, joints par « et »", () => {
    const matchsA = matchsLocaux().filter((m) => m.groupeId === FE.POULE_A);
    expect(joursDuGroupe(S, matchsA)).toBe("samedi et dimanche");
    expect(joursDuGroupe(S, matchsA.filter((m) => m.date.startsWith("2027-05-29")))).toBe("samedi");
  });

  it("trois jours et plus : « samedi, dimanche et lundi »", () => {
    const s = structureGraphe({ jours4: true });
    const ms = ["2027-05-15", "2027-05-16", "2027-05-17"].map((d, i) => ({ ...matchsGraphe()[0], id: `x${i}`, date: `${d}T10:00:00.000Z` }));
    expect(joursDuGroupe(s, ms)).toBe("samedi, dimanche et lundi");
  });

  it("aucun match → chaîne vide", () => {
    expect(joursDuGroupe(S, [])).toBe("");
  });

  it("titre avec partenaire naming (code A) et jours", () => {
    expect(titreGroupe(brassage, pouleA, "samedi et dimanche", [WEASPORT])).toBe(
      "Brassage · Poule A (Weasport) — samedi et dimanche",
    );
  });

  it("titre sans partenaire, sans jours", () => {
    expect(titreGroupe(brassage, pouleA, "", [])).toBe("Brassage · Poule A");
    expect(titreGroupe(S.phases[1], S.phases[1].groupes[0], "dimanche", [WEASPORT])).toBe("Phases finales · Demi 1 — dimanche");
  });
});

describe("parcoursDepuisGroupe (R3)", () => {
  it("poule A : 1er–2e → Demi-finale, 3e → 5e place, 4e → 7e place, horaires du dimanche", () => {
    const etapes = parcoursDepuisGroupe(S, pouleA, matchsLocaux(), 3);
    expect(etapes.map((e) => `${e.libelleRangs} → ${e.destination} (${e.horaires.join(" / ")})`)).toEqual([
      "1er–2e → Demi-finale (Dim. 11:02 / Dim. 11:35)",
      "3e → Match pour la 5e place (Dim. 12:28)",
      "4e → Match pour la 7e place (Dim. 13:00)",
    ]);
    expect(etapes[0]).toMatchObject({ rangMin: 1, rangMax: 2, rangs: [1, 2] });
    expect(etapes[0].groupeIds.sort()).toEqual([FE.DEMI_1, FE.DEMI_2]);
  });

  it("le rang actuel marque une seule étape ; rang inconnu → aucune", () => {
    expect(parcoursDepuisGroupe(S, pouleA, matchsLocaux(), 3).map((e) => e.rangCourant)).toEqual([false, true, false]);
    expect(parcoursDepuisGroupe(S, pouleA, matchsLocaux(), null).some((e) => e.rangCourant)).toBe(false);
    expect(parcoursDepuisGroupe(S, pouleA, matchsLocaux(), 6).some((e) => e.rangCourant)).toBe(false);
  });

  it("n'emprunte pas les libellés d'une autre poule (« Poule A » ≠ « Poule AB »)", () => {
    const ms = matchsLocaux().map((m) =>
      m.id === "13" ? { ...m, teamA: "3e Groupe Poule AB", teamB: "3e Groupe Poule B" } : m,
    );
    const etapes = parcoursDepuisGroupe(S, pouleA, ms, null);
    expect(etapes.map((e) => e.destination)).not.toContain("Match pour la 5e place");
  });

  it("format legacy « 1er Poule A » reconnu", () => {
    const ms = matchsLocaux().map((m) => ({
      ...m,
      teamA: m.teamA.replace(" Groupe ", " "),
      teamB: m.teamB.replace(" Groupe ", " "),
    }));
    expect(parcoursDepuisGroupe(S, pouleA, ms, null)[0].libelleRangs).toBe("1er–2e");
  });

  it("rangs non contigus vers une même destination : « 1er, 4e »", () => {
    const ms = matchsLocaux().map((m) => (m.id === "12" ? { ...m, teamB: "4e Groupe Poule A" } : m));
    const demi = parcoursDepuisGroupe(S, pouleA, ms, null).find((e) => e.destination === "Demi-finale");
    expect(demi?.libelleRangs).toBe("1er, 4e");
  });

  it("équipes résolues dans les groupes suivants → plus d'étape correspondante", () => {
    const resolus = matchsLocaux().map((m) => ({
      ...m,
      teamA: /Groupe Poule A/.test(m.teamA) ? "Rennes" : m.teamA,
      teamB: /Groupe Poule A/.test(m.teamB) ? "Paris" : m.teamB,
    }));
    expect(parcoursDepuisGroupe(S, pouleA, resolus, 1)).toEqual([]);
  });

  it("ignore les matchs du groupe source, les 3v3 et les pseudo-matchs challenge", () => {
    const ms: Match[] = [
      { ...matchsLocaux()[0], id: "z1", teamA: "1er Groupe Poule A", teamB: "X" },
      { ...matchsLocaux().find((m) => m.id === "13")!, id: "z2", competitionType: "3v3" },
      { ...matchsLocaux().find((m) => m.id === "13")!, id: "z3", competitionType: "challenge" },
    ];
    expect(parcoursDepuisGroupe(S, pouleA, ms, null)).toEqual([]);
  });

  it("fixture du tableau 5v5 (libellés « 1er Groupe 1 ») : 1er → Demi, 2e → 5e place", () => {
    const s = structureGraphe();
    const groupe1 = s.phases[0].groupes[0];
    const etapes = parcoursDepuisGroupe(s, groupe1, matchsGraphe(), 1);
    expect(etapes.map((e) => `${e.libelleRangs} → ${e.destination}`)).toEqual([
      "1er → Demi-finale",
      "2e → Match pour la 5e place",
    ]);
    expect(etapes[0].rangCourant).toBe(true);
  });
});

describe("groupesDeLEquipe (R2, CA2)", () => {
  it("avant le tournoi : une carte « Brassage · Poule A (Weasport) — samedi et dimanche », 6 équipes, parcours", () => {
    const g = groupesDeLEquipe(S, matchsLocaux(), classementsLocaux(), "Champigny", [WEASPORT]);
    expect(g).toHaveLength(1);
    expect(g[0].titre).toBe("Brassage · Poule A (Weasport) — samedi et dimanche");
    expect(g[0].poule).toBe(true);
    expect(g[0].classement?.equipes).toHaveLength(6);
    expect(g[0].rangActuel).toBe(3);
    expect(g[0].matchsEquipe.map((m) => m.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(g[0].parcours.map((e) => e.destination)).toEqual([
      "Demi-finale",
      "Match pour la 5e place",
      "Match pour la 7e place",
    ]);
  });

  it("nom d'équipe comparé sans casse ni espaces superflus", () => {
    expect(groupesDeLEquipe(S, matchsLocaux(), classementsLocaux(), "  champigny ", [])).toHaveLength(1);
  });

  it("équipe inconnue → aucune carte", () => {
    expect(groupesDeLEquipe(S, matchsLocaux(), classementsLocaux(), "Inconnue", [])).toEqual([]);
  });

  it("équipe présente seulement au classement : carte avec les jours de la phase", () => {
    const g = groupesDeLEquipe(S, [], classementsLocaux(), "Champigny", []);
    expect(g).toHaveLength(1);
    expect(g[0].titre).toBe("Brassage · Poule A — samedi et dimanche");
    expect(g[0].matchsEquipe).toEqual([]);
  });

  it("ligne de classement en attente : rang actuel inconnu", () => {
    const cl = classementsLocaux();
    cl[0].equipes[2] = { ...cl[0].equipes[2], enAttente: true };
    expect(groupesDeLEquipe(S, matchsLocaux(), cl, "Champigny", [])[0].rangActuel).toBeNull();
  });

  it("brassage commencé, finales à venir : Brassage en premier", () => {
    const g = groupesDeLEquipe(S, matchsLocaux({ brassageCommence: true }), classementsLocaux(), "Champigny", []);
    expect(g.map((x) => x.groupe.id)).toEqual([FE.POULE_A]);
  });

  it("finales commencées : phase finale devant le brassage, groupes dans l'ordre de la phase", () => {
    const g = groupesDeLEquipe(S, matchsLocaux({ finalesCommencees: true }), classementsLocaux(), "Champigny", []);
    expect(g.map((x) => x.groupe.id)).toEqual([FE.DEMI_1, FE.FINALE, FE.POULE_A]);
    const demi = g[0];
    expect(demi.poule).toBe(false);
    expect(demi.badge).toBe("Demi-finale");
    expect(demi.libellePlaces).toBe("Places 1 à 4");
    expect(demi.parcours).toEqual([]);
    expect(demi.titre).toBe("Phases finales · Demi 1 — dimanche");
  });

  it("aucune phase commencée : ordre croissant des phases", () => {
    const ms = matchsLocaux({ finalesCommencees: true }).map((m) => ({ ...m, status: "planned" as const, scoreA: null, scoreB: null }));
    const g = groupesDeLEquipe(S, ms, classementsLocaux(), "Champigny", []);
    expect(g.map((x) => x.groupe.id)).toEqual([FE.POULE_A, FE.DEMI_1, FE.FINALE]);
  });

  it("ignore les groupes legacy (id ≤ 0) et les matchs 3v3", () => {
    const s = structureLocale();
    s.phases[0].groupes.push({ id: -5, nom: "Poule legacy", ordre: 9, code: "C" });
    const ms = [...matchsLocaux(), { ...matchsLocaux()[0], id: "x", groupeId: -5 }, { ...matchsLocaux()[0], id: "y", groupeId: FE.POULE_B, competitionType: "3v3" as const }];
    expect(groupesDeLEquipe(s, ms, classementsLocaux(), "Champigny", []).map((x) => x.groupe.id)).toEqual([FE.POULE_A]);
  });

  it("fixture du tableau 5v5 : Rennes dans le Groupe 1", () => {
    const g = groupesDeLEquipe(structureGraphe(), matchsGraphe(), classementsGraphe(), "Rennes", []);
    expect(g.map((x) => x.titre)).toEqual(["Phase de poules · Groupe 1 — samedi"]);
  });
});

describe("filProchains (R4, CA3)", () => {
  const matchsChampigny = matchsLocaux().filter(champigny);
  const creneauxChampigny = creneauxLocaux().filter((c) => c.equipeNom === "Champigny");

  it("avant le tournoi : 5 matchs + 3 activités, ordre chronologique", () => {
    const fil = filProchains(S, matchsChampigny, creneauxChampigny, AVANT_TOURNOI);
    expect(fil).toHaveLength(8);
    expect(fil.map((e) => (e.kind === "match" ? `m${e.match.id}` : e.creneau.activiteLabel))).toEqual([
      "m1",
      "Challenge",
      "m2",
      "Repas",
      "m3",
      "m4",
      "m5",
      "Repas",
    ]);
    const temps = fil.map((e) => new Date(e.debut).getTime());
    expect([...temps].sort((a, b) => a - b)).toEqual(temps);
  });

  it("matchs non planifiés et créneaux terminés exclus, repas en cours conservé", () => {
    const pendantRepas = new Date("2027-05-29T11:00:00.000Z"); // repas samedi 10:40–11:25 UTC
    const ms = matchsLocaux({ brassageCommence: true }).filter(champigny);
    const fil = filProchains(S, ms, creneauxChampigny, pendantRepas);
    const ids = fil.map((e) => e.id);
    expect(ids).not.toContain("match-1");
    expect(ids).not.toContain("activite-101");
    expect(ids).toContain("activite-201");
  });

  it("créneau qui se termine exactement maintenant → exclu", () => {
    const fin = new Date("2027-05-29T08:50:00+00:00");
    expect(filProchains(S, [], creneauxChampigny, fin).map((e) => e.id)).not.toContain("activite-101");
  });

  it("pseudo-matchs challenge écartés (le créneau Challenge les remplace)", () => {
    const pseudo: Match = { ...matchsChampigny[0], id: "c1", competitionType: "challenge" };
    const fil = filProchains(S, [pseudo], creneauxChampigny, AVANT_TOURNOI);
    expect(fil.some((e) => e.kind === "match")).toBe(false);
  });

  it("limite : 12 par défaut, paramétrable", () => {
    const beaucoup = Array.from({ length: 20 }, (_, i) => ({ ...matchsChampigny[0], id: `b${i}`, date: `2027-05-29T${String(6 + (i % 12)).padStart(2, "0")}:${i < 12 ? "00" : "30"}:00.000Z` }));
    expect(filProchains(S, beaucoup, [], AVANT_TOURNOI)).toHaveLength(12);
    expect(filProchains(S, beaucoup, creneauxChampigny, AVANT_TOURNOI, 3)).toHaveLength(3);
  });
});

function tentative(o: Partial<ChallengeAttempt>): ChallengeAttempt {
  return {
    joueurId: "1",
    joueurName: "Alice",
    equipeId: "champigny",
    equipeName: "Champigny",
    atelierId: "atelier-vitesse",
    atelierLabel: "Vitesse",
    atelierType: "vitesse",
    phase: "Jour 1",
    metrics: { type: "vitesse", tempsMs: 27000 },
    ...o,
  } as ChallengeAttempt;
}

describe("meilleursChallenge (R1, CA1)", () => {
  const effectif = [
    { id: "1", numero: 7, poste: "Attaquant" },
    { id: "2", numero: 12, poste: "Défenseur" },
    { id: "3", numero: 1, poste: "Gardien" },
  ];

  it("effectif sans aucune tentative : aucun résultat, aucun bloc", () => {
    const m = meilleursChallenge([], effectif);
    expect(m).toEqual({ vitesse: [], tir: [], agilite: [], gardienVitesse: [], gardienAtelier: [] });
    expect(aDesResultatsChallenge(m)).toBe(false);
  });

  it("vitesse : 2 meilleurs temps croissants, temps nuls et gardien-vitesse exclus", () => {
    const m = meilleursChallenge(
      [
        tentative({ joueurId: "1", joueurName: "Alice", metrics: { type: "vitesse", tempsMs: 27500 } }),
        tentative({ joueurId: "2", joueurName: "Bob", metrics: { type: "vitesse", tempsMs: 26120 } }),
        tentative({ joueurId: "4", joueurName: "Chloé", metrics: { type: "vitesse", tempsMs: 29000 } }),
        tentative({ joueurId: "5", joueurName: "Non passé", metrics: { type: "vitesse", tempsMs: 0 } }),
        tentative({ joueurId: "3", joueurName: "Gaby", atelierId: "atelier-gardien-vitesse", metrics: { type: "vitesse", tempsMs: 20000 } }),
      ],
      effectif,
    );
    expect(m.vitesse).toEqual([
      { name: "Bob", numero: 12, poste: "Défenseur", resultLabel: "26.12 s" },
      { name: "Alice", numero: 7, poste: "Attaquant", resultLabel: "27.50 s" },
    ]);
    expect(m.gardienVitesse).toEqual([{ name: "Gaby", resultLabel: "20.00 s" }]);
  });

  it("tir : points décroissants, tentative sans tir exclue", () => {
    const m = meilleursChallenge(
      [
        tentative({ joueurId: "1", atelierType: "tir", metrics: { type: "tir", tirs: [1, 1], totalPoints: 12 } }),
        tentative({ joueurId: "2", joueurName: "Bob", atelierType: "tir", metrics: { type: "tir", tirs: [3, 3], totalPoints: 18 } }),
        tentative({ joueurId: "4", joueurName: "Vide", atelierType: "tir", metrics: { type: "tir", tirs: [], totalPoints: 0 } }),
        tentative({ joueurId: "5", joueurName: "Trois", atelierType: "tir", metrics: { type: "tir", tirs: [0], totalPoints: 3 } }),
      ],
      effectif,
    );
    expect(m.tir.map((j) => `${j.name} ${j.resultLabel}`)).toEqual(["Bob 18 pts", "Alice 12 pts"]);
  });

  it("tir à 0 point mais avec des tirs : vrai résultat", () => {
    const m = meilleursChallenge(
      [tentative({ atelierType: "tir", metrics: { type: "tir", tirs: [0, 0, 0], totalPoints: 0 } })],
      effectif,
    );
    expect(m.tir).toEqual([{ name: "Alice", numero: 7, poste: "Attaquant", resultLabel: "0 pts" }]);
  });

  it("agilité : pénalités de 5 s par défaut ajoutées avant le tri", () => {
    const m = meilleursChallenge(
      [
        tentative({ joueurId: "1", atelierType: "glisse_crosse", metrics: { type: "glisse_crosse", tempsMs: 28000, penalites: 2 } }),
        tentative({ joueurId: "2", joueurName: "Bob", atelierType: "glisse_crosse", metrics: { type: "glisse_crosse", tempsMs: 31000, penalites: 0 } }),
        tentative({ joueurId: "4", joueurName: "Zéro", atelierType: "glisse_crosse", metrics: { type: "glisse_crosse", tempsMs: 0, penalites: 0 } }),
      ],
      effectif,
    );
    expect(m.agilite.map((j) => `${j.name} ${j.resultLabel}`)).toEqual(["Bob 31.00 s", "Alice 38.00 s"]);
  });

  it("agilité : pénalité de l'édition (metrics.penaliteMs) appliquée", () => {
    const m = meilleursChallenge(
      [
        tentative({ joueurId: "1", atelierType: "glisse_crosse", metrics: { type: "glisse_crosse", tempsMs: 28000, penalites: 2, penaliteMs: 1000 } }),
        tentative({ joueurId: "2", joueurName: "Bob", atelierType: "glisse_crosse", metrics: { type: "glisse_crosse", tempsMs: 31000, penalites: 0, penaliteMs: 1000 } }),
      ],
      effectif,
    );
    expect(m.agilite.map((j) => `${j.name} ${j.resultLabel}`)).toEqual(["Alice 30.00 s", "Bob 31.00 s"]);
  });

  it("gardien atelier : tous les gardiens triés par temps", () => {
    const m = meilleursChallenge(
      [
        tentative({ joueurId: "3", joueurName: "Gaby", atelierType: "gardien_arret", atelierId: "atelier-gardien-arret", metrics: { type: "gardien_arret", tempsMs: 41000, nbButs: 2, tempsTotal: 47000 } }),
        tentative({ joueurId: "6", joueurName: "Hugo", atelierType: "gardien_arret", atelierId: "atelier-gardien-arret", metrics: { type: "gardien_arret", tempsMs: 39000, nbButs: 3, tempsTotal: 48000 } }),
        tentative({ joueurId: "7", joueurName: "Inès", atelierType: "gardien_arret", atelierId: "atelier-gardien-arret", metrics: { type: "gardien_arret", tempsMs: 45000, nbButs: 1, tempsTotal: 48000 } }),
      ],
      effectif,
    );
    expect(m.gardienAtelier.map((j) => j.name)).toEqual(["Hugo", "Gaby", "Inès"]);
    expect(aDesResultatsChallenge(m)).toBe(true);
  });

  it("joueur absent de l'effectif : numéro et poste null ; ids comparés en chaîne", () => {
    const m = meilleursChallenge([tentative({ joueurId: "99" }), tentative({ joueurId: "2", joueurName: "Bob", metrics: { type: "vitesse", tempsMs: 30000 } })], [{ id: 2 as unknown as string, numero: 12 }]);
    expect(m.vitesse[0]).toMatchObject({ name: "Alice", numero: null, poste: null });
    expect(m.vitesse[1]).toMatchObject({ name: "Bob", numero: 12 });
  });

  it("le nombre de joueurs de l'effectif ne crée jamais de résultat", () => {
    const grosEffectif = Array.from({ length: 15 }, (_, i) => ({ id: String(i), numero: i }));
    expect(aDesResultatsChallenge(meilleursChallenge([], grosEffectif))).toBe(false);
  });
});
