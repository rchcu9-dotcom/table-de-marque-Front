import { describe, expect, it } from "vitest";
import {
  construireFeuilleMatch,
  contexte,
  etatReference,
  formatDateHeure,
  formatHorodatage,
  JOUEUR_INCONNU,
  LIGNES_BUTS_VIERGES,
  LIGNES_EFFECTIF_INCONNU,
  LIGNES_PENALITES_VIERGES,
  LIGNES_VIERGES_EFFECTIF,
  libelleGlace,
  libellePhasePoule,
  resoudreJoueur,
  resultatHerite,
  titreFeuille,
  trierEffectif,
  type LigneBut,
  type LigneJoueur,
  type LignePenalite,
} from "../feuilleMatch";
import {
  ANGERS,
  BUTS30,
  CHOLET,
  EDITE_LE,
  PENALITES30,
  but,
  effectifs30,
  entrees,
  idJoueur,
  joueur,
  live30,
  match30,
  penalite,
  validation30,
} from "./feuilleMatch.fixture";

// Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.3 et §2.4.

const numeros = (lignes: LigneJoueur[]) => lignes.filter((l) => !l.vierge).map((l) => (l.vierge ? null : l.numero));
const vierges = (lignes: LigneJoueur[]) => lignes.filter((l) => l.vierge).length;
const lignesButs = (m: ReturnType<typeof construireFeuilleMatch>): LigneBut[] =>
  m.buts.statut === "rempli" ? m.buts.lignes : [];
const lignesPenalites = (m: ReturnType<typeof construireFeuilleMatch>): LignePenalite[] =>
  m.penalites.statut === "rempli" ? m.penalites.lignes : [];

describe("construireFeuilleMatch — version avant (CA1)", () => {
  const modele = construireFeuilleMatch(entrees(), "avant");

  it("en-tête : N°, date et heure, glace, format, phase et poule, équipes, temps réglementaire", () => {
    expect(modele.enTete).toMatchObject({
      numMatch: 30,
      glace: "Grande glace",
      format: "5v5",
      phasePoule: "Brassage · Poule A",
      tempsReglementaire: "27 min",
      equipe1: "Angers",
      equipe2: "Cholet",
    });
    expect(modele.enTete.dateHeure).toContain("22 mai 2027");
    expect(modele.enTete.dateHeure).toContain("10:35");
  });

  it("effectifs triés par numéro, puis 3 lignes vierges", () => {
    const [e1, e2] = modele.effectifs;
    expect(numeros(e1.lignes)).toEqual([4, 9, 12, 17]);
    expect(numeros(e2.lignes)).toEqual([5, 7, 11]);
    expect(vierges(e1.lignes)).toBe(LIGNES_VIERGES_EFFECTIF);
    expect(e1.lignes.slice(-3).every((l) => l.vierge)).toBe(true);
    expect(e1.lignes[0]).toEqual({ vierge: false, numero: 4, nom: "Durand", prenom: "Prenom4", poste: "G" });
  });

  it("coachs « Prénom NOM »", () => {
    expect(modele.effectifs[0].coachs).toEqual(["Paul LEROY"]);
    expect(modele.effectifs[1].coachs).toEqual([]);
  });

  it("buts et pénalités vierges (12 et 8 par équipe), score vierge, sans validation ni PROVISOIRE", () => {
    expect(modele.buts).toEqual({ statut: "vierge", lignesParEquipe: LIGNES_BUTS_VIERGES });
    expect(modele.penalites).toEqual({ statut: "vierge", lignesParEquipe: LIGNES_PENALITES_VIERGES });
    expect(LIGNES_BUTS_VIERGES).toBe(12);
    expect(LIGNES_PENALITES_VIERGES).toBe(8);
    expect(modele.score).toBeNull();
    expect(modele.validation).toBeNull();
    expect(modele.provisoire).toBe(false);
  });

  it("titre du document et date d'édition", () => {
    expect(modele.titreDocument).toBe("Feuille de match N°30 – Angers - Cholet – avant match");
    expect(modele.editeLe).toMatch(/22\/05\/2027.*11:12/);
  });

  it("version avant d'un match terminé : toujours vierge, sans PROVISOIRE", () => {
    const m = construireFeuilleMatch(entrees({ live: live30("TERMINE", { buts: BUTS30 }) }), "avant");
    expect(m.buts.statut).toBe("vierge");
    expect(m.provisoire).toBe(false);
    expect(m.score).toBeNull();
  });
});

describe("construireFeuilleMatch — version après (CA2, CA3, CA4)", () => {
  const valide = entrees({
    match: match30({ etat: "VALIDE", resultatAcquis: true, score1: 2, score2: 1 }),
    live: live30("VALIDE", { buts: BUTS30, penalites: PENALITES30 }),
    validation: validation30("VALIDE", { initiales: "JD", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: null }),
  });
  const modele = construireFeuilleMatch(valide, "apres");

  it("effectifs sans ligne vierge", () => {
    expect(vierges(modele.effectifs[0].lignes)).toBe(0);
    expect(numeros(modele.effectifs[0].lignes)).toEqual([4, 9, 12, 17]);
  });

  it("buts triés par temps de jeu, numéros du buteur et des passeurs, score cumulé", () => {
    const lignes = lignesButs(modele);
    expect(lignes.map((l) => l.temps)).toEqual(["05:00", "15:00", "20:00"]);
    expect(lignes.map((l) => l.equipe)).toEqual(["Angers", "Cholet", "Angers"]);
    expect(lignes.map((l) => l.buteur)).toEqual(["9", "5", "12"]);
    expect(lignes[0].passeurs).toEqual(["4"]);
    expect(lignes[2].passeurs).toEqual(["9", "17"]);
    expect(lignes.map((l) => l.score)).toEqual(["1 – 0", "1 – 1", "2 – 1"]);
  });

  it("le dernier score cumulé est égal au score final", () => {
    const dernier = lignesButs(modele).at(-1)!;
    expect(modele.score).toEqual({ score1: 2, score2: 1, vainqueurTab: null });
    expect(dernier.score).toBe(`${modele.score!.score1} – ${modele.score!.score2}`);
  });

  it("pénalités triées par temps, libellé du type, durée en mm:ss", () => {
    const lignes = lignesPenalites(modele);
    expect(lignes).toEqual([
      { id: 10, temps: "07:30", cote: 1, equipe: "Angers", joueur: "17", type: "Mineure", duree: "01:30" },
      { id: 11, temps: "16:40", cote: 2, equipe: "Cholet", joueur: "7", type: "Majeure", duree: "05:00" },
    ]);
  });

  it("validation : initiales et date, sans PROVISOIRE", () => {
    expect(modele.provisoire).toBe(false);
    expect(modele.validation?.initiales).toBe("JD");
    expect(modele.validation?.valideLe).toMatch(/22\/05\/2027.*11:05/);
    expect(modele.titreDocument).toBe("Feuille de match N°30 – Angers - Cholet – après match");
  });

  it("CA3 : TERMINE → PROVISOIRE, sans validation", () => {
    const m = construireFeuilleMatch(
      entrees({ live: live30("TERMINE", { buts: BUTS30 }), validation: validation30("TERMINE") }),
      "apres",
    );
    expect(m.provisoire).toBe(true);
    expect(m.validation).toBeNull();
  });

  it("CA3 : rouvert (TERMINE après VALIDE) → PROVISOIRE de nouveau, même si l'agenda dit encore VALIDE", () => {
    const m = construireFeuilleMatch(
      entrees({
        match: match30({ etat: "VALIDE", resultatAcquis: true }),
        live: live30("TERMINE", { buts: BUTS30 }),
        validation: validation30("TERMINE"),
      }),
      "apres",
    );
    expect(m.provisoire).toBe(true);
  });

  it("CA4 : vainqueur aux tirs au but", () => {
    const egalite = [but(1, ANGERS, idJoueur(ANGERS, 9), 300), but(2, CHOLET, idJoueur(CHOLET, 5), 900)];
    const m = construireFeuilleMatch(
      entrees({
        live: live30("VALIDE", { buts: egalite }),
        validation: validation30("VALIDE", { initiales: "AB", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: CHOLET }),
      }),
      "apres",
    );
    expect(m.score).toEqual({ score1: 1, score2: 1, vainqueurTab: "Cholet" });
  });

  it("vainqueur TAB résolu par les effectifs si la validation n'a pas les équipes", () => {
    const v = { ...validation30("VALIDE", { initiales: "AB", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: ANGERS }), equipes: null };
    const m = construireFeuilleMatch(entrees({ live: live30("VALIDE"), validation: v }), "apres");
    expect(m.score?.vainqueurTab).toBe("Angers");
  });
});

describe("construireFeuilleMatch — cas particuliers §2.4 (CA6)", () => {
  it("équipe pas encore connue : libellé de place, 20 lignes vierges, pas de coach", () => {
    const m = construireFeuilleMatch(
      entrees({ match: match30({ equipe2: { nom: "1er Poule A", connue: false } }) }),
      "avant",
    );
    const e2 = m.effectifs[1];
    expect(e2.nom).toBe("1er Poule A");
    expect(e2.connue).toBe(false);
    expect(e2.lignes).toHaveLength(LIGNES_EFFECTIF_INCONNU);
    expect(vierges(e2.lignes)).toBe(20);
    expect(e2.coachs).toEqual([]);
    expect(m.enTete.equipe2).toBe("1er Poule A");
  });

  it("équipe connue sans joueur : nom de l'équipe, 20 lignes vierges (avant et après)", () => {
    const e = entrees({ effectifs: effectifs30({ joueurs2: [] }), live: live30("VALIDE") });
    for (const version of ["avant", "apres"] as const) {
      const e2 = construireFeuilleMatch(e, version).effectifs[1];
      expect(e2.nom).toBe("Cholet");
      expect(e2.lignes).toHaveLength(20);
      expect(vierges(e2.lignes)).toBe(20);
    }
  });

  it("résultat acquis sans journal (hérité) : score de l'agenda, détail non disponible", () => {
    const m = construireFeuilleMatch(
      entrees({ match: match30({ etat: "PLANIFIE", resultatAcquis: true, score1: 3, score2: 1 }), live: live30("PLANIFIE") }),
      "apres",
    );
    expect(m.score).toEqual({ score1: 3, score2: 1, vainqueurTab: null });
    expect(m.buts).toEqual({ statut: "non-disponible" });
    expect(m.penalites).toEqual({ statut: "non-disponible" });
    expect(m.provisoire).toBe(false);
  });

  it("TERMINE ou VALIDE sans but ni pénalité : « vide »", () => {
    for (const etat of ["TERMINE", "VALIDE"] as const) {
      const m = construireFeuilleMatch(entrees({ live: live30(etat) }), "apres");
      expect(m.buts).toEqual({ statut: "vide" });
      expect(m.penalites).toEqual({ statut: "vide" });
      expect(m.score).toEqual({ score1: 0, score2: 0, vainqueurTab: null });
    }
  });

  it("buts sans pénalité : seul le bloc pénalités est vide", () => {
    const m = construireFeuilleMatch(entrees({ live: live30("TERMINE", { buts: BUTS30 }) }), "apres");
    expect(m.buts.statut).toBe("rempli");
    expect(m.penalites.statut).toBe("vide");
  });

  it("joueur absent de l'effectif : « Joueur inconnu », l'événement n'est jamais omis", () => {
    const m = construireFeuilleMatch(
      entrees({
        live: live30("TERMINE", {
          buts: [but(1, ANGERS, 999_999, 60, [888_888, null])],
          penalites: [penalite(5, CHOLET, 777_777, 120)],
        }),
      }),
      "apres",
    );
    expect(lignesButs(m)).toHaveLength(1);
    expect(lignesButs(m)[0].buteur).toBe(JOUEUR_INCONNU);
    expect(lignesButs(m)[0].passeurs).toEqual([JOUEUR_INCONNU]);
    expect(lignesPenalites(m)[0].joueur).toBe(JOUEUR_INCONNU);
  });

  it("type de pénalité désactivé : le code est affiché", () => {
    const m = construireFeuilleMatch(
      entrees({ live: live30("TERMINE", { penalites: [penalite(5, CHOLET, idJoueur(CHOLET, 7), 120, "ancien-type", 120)] }) }),
      "apres",
    );
    expect(lignesPenalites(m)[0].type).toBe("ancien-type");
    expect(lignesPenalites(m)[0].duree).toBe("02:00");
  });

  it("événement d'une équipe non reconnue : listé avec « ? », sans changer le score cumulé", () => {
    const m = construireFeuilleMatch(
      entrees({ live: live30("TERMINE", { buts: [but(1, 4242, idJoueur(ANGERS, 9), 60), but(2, ANGERS, idJoueur(ANGERS, 9), 120)] }) }),
      "apres",
    );
    expect(lignesButs(m).map((l) => [l.equipe, l.cote, l.score])).toEqual([
      ["?", null, "0 – 0"],
      ["Angers", 1, "1 – 0"],
    ]);
  });

  it("équipe d'id 0 (non résolue côté back) jamais associée à un événement d'équipe 0", () => {
    const eff = effectifs30();
    eff.equipe2 = { ...eff.equipe2, equipeId: 0, joueurs: [] };
    const ctx = contexte(match30(), eff);
    expect(ctx.coteDe(0)).toBeNull();
    expect(ctx.coteDe(ANGERS)).toBe(1);
  });

  it("buts au même temps de jeu : ordre stable par id", () => {
    const m = construireFeuilleMatch(
      entrees({ live: live30("TERMINE", { buts: [but(8, CHOLET, idJoueur(CHOLET, 5), 300), but(7, ANGERS, idJoueur(ANGERS, 9), 300)] }) }),
      "apres",
    );
    expect(lignesButs(m).map((l) => l.id)).toEqual([7, 8]);
  });
});

describe("helpers", () => {
  it("etatReference : live sauf PLANIFIE, sinon agenda", () => {
    expect(etatReference(live30("EN_COURS"), match30({ etat: "PLANIFIE" }))).toBe("EN_COURS");
    expect(etatReference(live30("PLANIFIE"), match30({ etat: "VALIDE" }))).toBe("VALIDE");
    expect(etatReference(undefined, match30({ etat: "TERMINE" }))).toBe("TERMINE");
    expect(etatReference(undefined, null)).toBe("PLANIFIE");
  });

  it("resultatHerite : acquis à l'agenda et live PLANIFIE", () => {
    expect(resultatHerite(live30("PLANIFIE"), match30({ resultatAcquis: true }))).toBe(true);
    expect(resultatHerite(live30("VALIDE"), match30({ resultatAcquis: true }))).toBe(false);
    expect(resultatHerite(live30("PLANIFIE"), match30({ resultatAcquis: false }))).toBe(false);
  });

  it("trierEffectif : numéro, puis nom à numéro égal, sans muter l'entrée", () => {
    const entree = [joueur(ANGERS, 9, "Zola"), joueur(ANGERS, 2), { ...joueur(ANGERS, 9, "Abel"), id: 1 }];
    const tries = trierEffectif(entree);
    expect(tries.map((j) => j.nom)).toEqual(["Nom2", "Abel", "Zola"]);
    expect(entree[0].nom).toBe("Zola");
  });

  it("resoudreJoueur : numéro, inconnu, ou vide sans id", () => {
    const joueurs = new Map([[1, joueur(ANGERS, 9)]]);
    expect(resoudreJoueur(joueurs, 1)).toBe("9");
    expect(resoudreJoueur(joueurs, 2)).toBe(JOUEUR_INCONNU);
    expect(resoudreJoueur(joueurs, null)).toBe("");
  });

  it("libellés de glace et de phase", () => {
    expect(libelleGlace("GG")).toBe("Grande glace");
    expect(libelleGlace("PG")).toBe("Petite glace");
    expect(libellePhasePoule({ phase: "finales", pouleName: null })).toBe("Finales");
    expect(libellePhasePoule({ phase: null, pouleName: "Poule B" })).toBe("Poule B");
    expect(libellePhasePoule({ phase: null, pouleName: null })).toBeNull();
  });

  it("titreFeuille : sans match, sans version, avec version", () => {
    expect(titreFeuille(30, null, null)).toBe("Feuille de match N°30");
    expect(titreFeuille(30, match30(), null)).toBe("Feuille de match N°30 – Angers - Cholet");
    expect(titreFeuille(30, match30(), "apres")).toBe("Feuille de match N°30 – Angers - Cholet – après match");
  });

  it("formats de date Paris, chaîne vide si invalide", () => {
    expect(formatDateHeure("2027-05-22T10:35:00+02:00")).toMatch(/samedi 22 mai 2027.*10:35/);
    expect(formatDateHeure("pas une date")).toBe("");
    expect(formatDateHeure(null)).toBe("");
    expect(formatHorodatage(EDITE_LE)).toMatch(/22\/05\/2027.*11:12/);
  });

  it("3v3 sur la petite glace", () => {
    const m = construireFeuilleMatch(
      entrees({ match: match30({ competitionType: "3v3", surface: "PG", phase: null, pouleName: null }) }),
      "avant",
    );
    expect(m.enTete.format).toBe("3v3");
    expect(m.enTete.glace).toBe("Petite glace");
    expect(m.enTete.phasePoule).toBeNull();
  });
});
