import { describe, expect, it } from "vitest";
import { CHAMPS_TEXTE, controlerCoherence } from "../coherencePresentation";
import { buildStructureTokens } from "../presentationTokens";
import type { StructureTournoi } from "../../api/tournoi";
import type { PresentationArticle } from "../../api/presentation";
import {
  article,
  structure2027,
  structureNonPubliee,
  TEXTE_DATES_2027,
  TEXTE_FINALES_DIMANCHE,
} from "./infosFormule.fixture";

/** Spec ux-infos-coherence-avec-formule R2 / R2 bis / CA2 (Arch D4). */

function jetons(s: StructureTournoi) {
  return {
    fr: buildStructureTokens(s, "fr"),
    en: buildStructureTokens(s, "en"),
  };
}

function controler(
  articles: PresentationArticle[],
  s: StructureTournoi = structure2027(),
) {
  return controlerCoherence(articles, s, jetons(s));
}

function messages(description: string, s?: StructureTournoi) {
  return controler([article({ id: 1, description })], s).map(
    (i) => `${i.type} | ${i.message}`,
  );
}

describe("controlerCoherence — CA2 et R2 bis", () => {
  it("CA2 : le texte actuel déclenche « 21:00 ≠ 21:35 », et rien d'autre", () => {
    const res = controler([
      article({
        id: 7,
        groupe: "Présentation",
        titre: "Informations",
        description: TEXTE_DATES_2027,
      }),
    ]);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      type: "HEURES",
      articleId: 7,
      articleTitre: "Présentation / Informations",
      champ: "description",
      langue: "fr",
      message: "21:00 ≠ 21:35 (fin du samedi)",
    });
    expect(res[0].extrait).toContain("du Samedi 29 mai 2027 de 9:00 à 21:00");
    expect(res[0].extrait).not.toContain("<p>");
  });

  it("R2 bis : les finales individuelles du challenge le dimanche ne déclenchent rien", () => {
    expect(messages(TEXTE_FINALES_DIMANCHE)).toEqual([]);
    expect(
      messages(
        "Sunday: individual finals of the challenge during the resurfacing.",
      ),
    ).toEqual([]);
  });

  it("R2 bis : le challenge annoncé le dimanche sans parler de finales reste signalé", () => {
    expect(messages("Le challenge a lieu dimanche.")).toEqual([
      "ACTIVITE_HORS_JOUR | Challenge annoncé le dimanche, planifié le samedi",
    ]);
  });

  it("« Jour 3 » reste signalé même dans un texte sur les finales (N > nombre de jours)", () => {
    expect(messages("Jour 3 : finales du challenge.")).toEqual([
      "JOUR_INEXISTANT | Jour 3 annoncé, le tournoi compte 2 jours",
    ]);
  });
});

describe("controlerCoherence — règle 1 : jour inexistant", () => {
  it.each([
    ["Rendez-vous le Jour 3.", 3],
    ["Planning du J3 à venir.", 3],
    ["Planning du J 4.", 4],
    ["See you on Day 3.", 3],
  ])("%s", (texte, n) => {
    expect(messages(texte)).toEqual([
      `JOUR_INEXISTANT | Jour ${n} annoncé, le tournoi compte 2 jours`,
    ]);
  });

  it("jours existants, « j 3 » en minuscule et « 3 jours » : rien", () => {
    expect(
      messages(
        "Le Jour 2 et le J1 sont complets. Tournoi sur 3 jours, j 3 minuscule.",
      ),
    ).toEqual([]);
  });

  it("un seul jour : message au singulier", () => {
    const s = structure2027({ jours: [structure2027().jours[1]] });
    expect(messages("Le Jour 2.", s)).toEqual([
      "JOUR_INEXISTANT | Jour 2 annoncé, le tournoi compte 1 jour",
    ]);
  });

  it("structure sans jour : règle inactive", () => {
    expect(messages("Le Jour 5.", structure2027({ jours: [] }))).toEqual([]);
  });
});

describe("controlerCoherence — règle 2 : heures du jour", () => {
  it("début et fin comparés, formats 9h / 21h30 / tirets", () => {
    expect(messages("Samedi de 9h à 21h30.")).toEqual([
      "HEURES | 21:30 ≠ 21:35 (fin du samedi)",
    ]);
    expect(messages("Dimanche 7:30 - 17:00.")).toEqual([
      "HEURES | 07:30 ≠ 08:00 (début du dimanche)",
    ]);
    expect(messages("Sunday 8:00 to 18:00.")).toEqual([
      "HEURES | 18:00 ≠ 17:00 (fin du dimanche)",
    ]);
  });

  it("plage conforme : rien", () => {
    expect(
      messages("Samedi de 9:00 à 21:35, dimanche de 8:00 à 17:00."),
    ).toEqual([]);
  });

  it("la plage est rattachée au jour qui la précède", () => {
    expect(
      messages("Samedi de 9:00 à 21:35 et dimanche de 8:00 à 16:00."),
    ).toEqual(["HEURES | 16:00 ≠ 17:00 (fin du dimanche)"]);
  });

  it("plage éloignée de la mention du jour (> 40 caractères) : non comparée", () => {
    expect(
      messages(
        "Samedi, après la cérémonie d'ouverture et la photo officielle, challenge de 8:10 à 12:00.",
      ),
    ).toEqual([]);
  });

  it("heure isolée (« vers 14:40 ») ou plage sans jour : non comparée", () => {
    expect(
      messages("Le troisième surfaçage du dimanche a lieu vers 14:40."),
    ).toEqual([]);
    expect(messages("Accueil de 7:00 à 8:00.")).toEqual([]);
  });

  it("ordinaux (« premier jour », « second day ») rattachés au bon jour", () => {
    expect(messages("Le premier jour de 9:00 à 21:00.")).toEqual([
      "HEURES | 21:00 ≠ 21:35 (fin du samedi)",
    ]);
    expect(messages("The second day 8:00 to 16:00.")).toEqual([
      "HEURES | 16:00 ≠ 17:00 (fin du dimanche)",
    ]);
  });

  it("actif avant publication du planning (les jours sont publics)", () => {
    expect(messages(TEXTE_DATES_2027, structureNonPubliee())).toEqual([
      "HEURES | 21:00 ≠ 21:35 (fin du samedi)",
    ]);
  });
});

describe("controlerCoherence — règle 3 : activité hors jour", () => {
  it("activité citée un jour non planifié, insensible à la casse et aux accents", () => {
    expect(messages("Le REPAS est servi samedi et dimanche.")).toEqual([]);
    expect(messages("CHALLENGE le Dimanche !")).toEqual([
      "ACTIVITE_HORS_JOUR | Challenge annoncé le dimanche, planifié le samedi",
    ]);
  });

  it("activité sans jour planifié : « planifié aucun jour »", () => {
    const s = structure2027({
      activites: [{ id: 3, label: "Photo", dureeParEquipeMin: 10, jours: [] }],
    });
    expect(messages("Photo d'équipe samedi.", s)).toEqual([
      "ACTIVITE_HORS_JOUR | Photo annoncé le samedi, planifié aucun jour",
    ]);
  });

  it("activité planifiée sur plusieurs jours : liste des jours prévus", () => {
    const s = structure2027({
      jours: [
        ...structure2027().jours,
        {
          code: "J3",
          numero: 3,
          date: "2027-05-31",
          libelle: "Lundi",
          heureDebut: "08:00",
          heureFin: "12:00",
          typeJournee: "5V5",
        },
      ],
      activites: [
        { id: 2, label: "Repas", dureeParEquipeMin: 30, jours: ["J1", "J2"] },
      ],
    });
    expect(messages("Repas lundi midi.", s)).toEqual([
      "ACTIVITE_HORS_JOUR | Repas annoncé le lundi, planifié le samedi et le dimanche",
    ]);
  });

  it("un seul signalement par (activité, jour) dans une phrase", () => {
    expect(
      messages("Challenge dimanche matin, et encore dimanche après-midi."),
    ).toHaveLength(1);
  });

  it("activité non citée ou phrase sans jour : rien", () => {
    expect(messages("Le challenge est ouvert à tous.")).toEqual([]);
    expect(messages("Dimanche, place aux finales.")).toEqual([]);
  });

  it("label vide ignoré ; inactif avant publication", () => {
    const s = structure2027({
      activites: [{ id: 9, label: "  ", dureeParEquipeMin: 0, jours: [] }],
    });
    expect(messages("Samedi.", s)).toEqual([]);
    expect(
      messages("Le challenge a lieu dimanche.", structureNonPubliee()),
    ).toEqual([]);
  });
});

describe("controlerCoherence — règle 4 : 3v3", () => {
  it.each(["Tournoi 3v3 le samedi.", "Matchs à 3 contre 3.", "3 vs 3 games."])(
    "%s",
    (texte) => {
      expect(messages(texte)).toEqual([
        "COMPETITION_3V3 | 3v3 annoncé, aucune compétition 3v3 planifiée",
      ]);
    },
  );

  it("compétition 3v3 présente : rien ; avant publication : inactif", () => {
    const s = structure2027({
      competitions: [
        {
          type: "3v3",
          dureeMatchMin: 30,
          dureeMatchFinaleMin: null,
          jours: ["J1"],
        },
      ],
    });
    expect(messages("Tournoi 3v3.", s)).toEqual([]);
    expect(messages("Tournoi 3v3.", structureNonPubliee())).toEqual([]);
  });
});

describe("controlerCoherence — règle 5 : nombre de matchs", () => {
  it("texte actuel « 6 matchs minimum et jusqu'à 7 matchs maximum » : cohérent", () => {
    expect(
      messages(
        "Chaque équipe jouera 6 matchs minimum et jusqu'à 7 matchs maximum.",
      ),
    ).toEqual([]);
    expect(
      messages(
        "Chaque équipe jouera 6 matchs minimum et jusqu’à 7 matchs maximum.",
      ),
    ).toEqual([]);
  });

  it("hors [min, max] dans une phrase de garantie", () => {
    expect(messages("Au moins 5 matchs garantis.")).toEqual([
      "NB_MATCHS | 5 matchs annoncés, la formule en garantit 6 à 7",
    ]);
    expect(messages("Up to 8 games per team.")).toEqual([
      "NB_MATCHS | 8 matchs annoncés, la formule en garantit 6 à 7",
    ]);
  });

  it("min = max : message avec un seul nombre", () => {
    const s = structure2027({ matchsParEquipe: { min: 6, max: 6 } });
    expect(messages("Minimum 5 matchs.", s)).toEqual([
      "NB_MATCHS | 5 matchs annoncés, la formule en garantit 6",
    ]);
  });

  it("phrase sans mot de garantie, ou matchsParEquipe inconnu : rien", () => {
    expect(messages("Samedi, 40 matchs au programme.")).toEqual([]);
    expect(
      messages("Au moins 5 matchs.", structure2027({ matchsParEquipe: null })),
    ).toEqual([]);
  });
});

describe("controlerCoherence — jetons, champs, dédoublonnage, ordre", () => {
  it("un texte à jetons ne déclenche aucune alerte (FR et EN)", () => {
    const res = controler([
      article({
        description:
          "Du {{jour1.date}} de {{jour1.heureDebut}} à {{jour1.heureFin}} ; {{nbMatchsMin}} matchs minimum, {{nbMatchsMax}} maximum.",
        descriptionEn:
          "On {{jour2.date}} from {{jour2.heureDebut}} to {{jour2.heureFin}}.",
      }),
    ]);
    expect(res).toEqual([]);
  });

  it("champs anglais contrôlés et signalés comme EN", () => {
    const res = controler([
      article({ id: 3, descriptionEn: "Saturday from 9:00 to 21:00." }),
    ]);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      champ: "descriptionEn",
      langue: "en",
      message: "21:00 ≠ 21:35 (fin du samedi)",
    });
  });

  it("tous les champs texte sont contrôlés", () => {
    for (const champ of CHAMPS_TEXTE) {
      const res = controler([article({ [champ]: "Jour 3" })]);
      expect(res.map((r) => r.champ)).toEqual([champ]);
    }
  });

  it("HTML et entités retirés, phrases découpées sur les sauts de ligne", () => {
    const res = controler([
      article({
        description:
          "<ul><li>Samedi&nbsp;: de 9:00 à 21:00</li><li>Dimanche de 8:00 à 17:00</li></ul>",
      }),
    ]);
    expect(res.map((r) => r.message)).toEqual([
      "21:00 ≠ 21:35 (fin du samedi)",
    ]);
    expect(res[0].extrait).toBe("Samedi : de 9:00 à 21:00");
  });

  it("même constat répété dans un champ : une seule alerte ; autre champ : alerte distincte", () => {
    const res = controler([
      article({ description: "Jour 3. Encore le Jour 3.", faits: "Jour 3" }),
    ]);
    expect(res.map((r) => r.champ)).toEqual(["description", "faits"]);
  });

  it("extrait tronqué à 160 caractères", () => {
    const res = controler([
      article({ description: `Jour 3 ${"x".repeat(300)}` }),
    ]);
    expect(res[0].extrait).toHaveLength(160);
    expect(res[0].extrait.endsWith("…")).toBe(true);
  });

  it("articles parcourus par ordre de groupe puis d'article ; titres de repli", () => {
    const res = controler([
      article({
        id: 1,
        groupeOrdre: 2,
        ordre: 1,
        groupe: "Challenge",
        titre: "Samedi",
        description: "Jour 3",
      }),
      article({
        id: 2,
        groupeOrdre: 1,
        ordre: 2,
        groupe: "",
        titre: "",
        titreEn: "Venue",
        description: "Jour 3",
      }),
      article({
        id: 3,
        groupeOrdre: 1,
        ordre: 1,
        groupe: "",
        titre: "",
        titreEn: "",
        surtitre: "",
        description: "Jour 3",
      }),
    ]);
    expect(res.map((r) => [r.articleId, r.articleTitre])).toEqual([
      [3, "Article 3"],
      [2, "Venue"],
      [1, "Challenge / Samedi"],
    ]);
  });

  it("champs vides ignorés, aucun article : aucune alerte", () => {
    expect(controler([article({ description: "   " })])).toEqual([]);
    expect(controler([])).toEqual([]);
  });
});

describe("controlerCoherence — non-régression QA", () => {
  it("un nombre suivi d'une heure n'est pas un numéro de jour (« second day 8:00 », « J 9h30 »)", () => {
    expect(messages("The second day 8:00 to 17:00.")).toEqual([]);
    expect(messages("Rendez-vous Jour 9:30 sur place.")).toEqual([]);
    expect(messages("Ouverture J 9h30.")).toEqual([]);
    expect(messages("Le Jour 3 9:00.")).toEqual([
      "JOUR_INEXISTANT | Jour 3 annoncé, le tournoi compte 2 jours",
    ]);
  });
});

describe("controlerCoherence — texte décomposé (NFD) et accents", () => {
  it("un texte saisi en forme décomposée est contrôlé comme le texte composé", () => {
    const nfd = TEXTE_DATES_2027.normalize("NFD");
    expect(messages(nfd)).toEqual(["HEURES | 21:00 ≠ 21:35 (fin du samedi)"]);
  });

  it("activité accentuée retrouvée sans tenir compte des accents", () => {
    const s = structure2027({
      activites: [
        { id: 4, label: "Défi Vitesse", dureeParEquipeMin: 20, jours: ["J1"] },
      ],
    });
    expect(messages("Le DEFI VITESSE se court dimanche.", s)).toEqual([
      "ACTIVITE_HORS_JOUR | Défi Vitesse annoncé le dimanche, planifié le samedi",
    ]);
  });
});
