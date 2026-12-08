import { describe, it, expect } from "vitest";
import type { Match } from "../../../api/match";
import type { CreneauActivitePublic, StructureTournoi } from "../../../api/tournoi";
import type { ChallengeVitesseJ3Response } from "../../../api/challenge";
import { jour, structure } from "../../../utils/__tests__/tournoi5v5.fixture";
import {
  blocsAccueil,
  challengeParActivite,
  jourHeure,
  messageBlocVide,
  passagesChallenge,
  phasesChallengeVitesse,
  phrasesBandeau,
  vueBloc,
  type ItemBloc,
} from "../accueilBlocs";

/**
 * Spec ux-accueil-blocs-selon-formule — règles pures de l'accueil (Arch D3-D9).
 */

const LOCALE: StructureTournoi = structure({
  challenge: true,
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
  activites: [
    { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
    { id: 2, label: "Repas", dureeParEquipeMin: 45, jours: ["J1", "J2"] },
  ],
});

const LEGACY_2026: StructureTournoi = structure({
  challenge: true,
  jours: [
    jour("J1", 1, "2026-05-23", "Samedi"),
    jour("J2", 2, "2026-05-24", "Dimanche"),
    jour("J3", 3, "2026-05-25", "Lundi"),
  ],
  competitions: [
    { type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1", "J2", "J3"] },
    { type: "3v3", dureeMatchMin: 30, dureeMatchFinaleMin: null, jours: ["J2"] },
  ],
  activites: [{ id: -2, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] }],
});

function m(id: string, date: string, status: Match["status"], extra: Partial<Match> = {}): Match {
  return { id, date, teamA: `A${id}`, teamB: `B${id}`, status, scoreA: null, scoreB: null, competitionType: "5v5", ...extra };
}

function creneau(partial: Partial<CreneauActivitePublic> & Pick<CreneauActivitePublic, "id" | "debut" | "fin">): CreneauActivitePublic {
  return { activiteId: 1, activiteLabel: "Challenge", jour: "J1", equipeId: partial.id, equipeNom: `Équipe ${partial.id}`, ...partial };
}

const cles = (s: StructureTournoi | null | undefined, j: string | null, opts?: { phasesChallengeDuJour?: boolean }) =>
  blocsAccueil(s, j, opts).map((b) => b.cle);

describe("blocsAccueil (R1)", () => {
  it("CA1 — formule locale, dimanche : 5v5 seul", () => {
    expect(cles(LOCALE, "J2")).toEqual(["5v5"]);
  });

  it("CA2 — formule locale, samedi : 5v5 puis Challenge", () => {
    expect(blocsAccueil(LOCALE, "J1")).toEqual([
      { cle: "5v5", titre: "5v5" },
      { cle: "challenge", titre: "Challenge" },
    ]);
  });

  it("CA3 — formule 2026 : J1 5v5+Challenge, J2 5v5+3v3, J3 5v5 (+ Challenge si finales vitesse du jour)", () => {
    expect(cles(LEGACY_2026, "J1")).toEqual(["5v5", "challenge"]);
    expect(cles(LEGACY_2026, "J2")).toEqual(["5v5", "3v3"]);
    expect(cles(LEGACY_2026, "J3")).toEqual(["5v5"]);
    expect(cles(LEGACY_2026, "J3", { phasesChallengeDuJour: true })).toEqual(["5v5", "challenge"]);
  });

  it("3v3 et Challenge le même jour : deux blocs, 5v5 puis 3v3 puis Challenge", () => {
    const s = structure({
      ...LEGACY_2026,
      activites: [{ id: 1, label: "Challenge vitesse", dureeParEquipeMin: 30, jours: ["J2"] }],
    });
    expect(cles(s, "J2")).toEqual(["5v5", "3v3", "challenge"]);
  });

  it("pas de bloc Challenge si structure.challenge est faux, même avec une activité challenge", () => {
    expect(cles({ ...LOCALE, challenge: false }, "J1")).toEqual(["5v5"]);
    expect(cles({ ...LOCALE, challenge: false }, "J1", { phasesChallengeDuJour: true })).toEqual(["5v5"]);
  });

  it("reconnaît l'activité challenge sans casse ni accents", () => {
    const s = { ...LOCALE, activites: [{ id: 9, label: "CHALLENGE Habileté", dureeParEquipeMin: 30, jours: ["J1"] }] };
    expect(cles(s, "J1")).toEqual(["5v5", "challenge"]);
  });

  it("une compétition absente du jour n'a pas de bloc", () => {
    const s = structure({ ...LOCALE, competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J2"] }] });
    expect(cles(s, "J1")).toEqual(["challenge"]);
  });

  it("structure absente : repli sur le bloc 5v5", () => {
    expect(cles(undefined, null)).toEqual(["5v5"]);
    expect(cles(null, "J1")).toEqual(["5v5"]);
  });

  it("structure sans jours (jour null) : compétitions présentes, pas de Challenge", () => {
    expect(cles(LEGACY_2026, null)).toEqual(["5v5", "3v3"]);
  });
});

describe("challengeParActivite (R2)", () => {
  it("vrai seulement si une activité challenge a lieu ce jour-là", () => {
    expect(challengeParActivite(LOCALE, "J1")).toBe(true);
    expect(challengeParActivite(LOCALE, "J2")).toBe(false);
    expect(challengeParActivite(LOCALE, null)).toBe(false);
    expect(challengeParActivite(undefined, "J1")).toBe(false);
    expect(challengeParActivite({ ...LOCALE, challenge: false }, "J1")).toBe(false);
  });
});

describe("passagesChallenge (Arch D5)", () => {
  const creneaux: CreneauActivitePublic[] = [
    creneau({ id: 2, debut: "2027-05-29T08:10:00Z", fin: "2027-05-29T08:50:00Z", equipeNom: "La Roche" }),
    creneau({ id: 1, debut: "2027-05-29T07:30:00Z", fin: "2027-05-29T08:10:00Z", equipeNom: "Champigny" }),
    creneau({ id: 3, debut: "2027-05-29T10:00:00Z", fin: "2027-05-29T10:45:00Z", activiteId: 2, activiteLabel: "Repas" }),
    creneau({ id: 4, debut: "2027-05-30T07:30:00Z", fin: "2027-05-30T08:10:00Z", jour: "J2" }),
  ];

  it("garde les créneaux challenge du jour, triés par début", () => {
    const items = passagesChallenge(creneaux, "J1", new Date("2027-05-29T07:00:00Z"));
    expect(items.map((i) => i.match.id)).toEqual(["challenge-1", "challenge-2"]);
    expect(items[0].match).toMatchObject({
      teamA: "Champigny",
      teamB: "Challenge",
      competitionType: "challenge",
      surface: "PG",
      jour: "J1",
      date: "2027-05-29T07:30:00Z",
    });
  });

  it("statut horaire sans momentum : à venir, en cours, terminé", () => {
    const statut = (iso: string) =>
      passagesChallenge(creneaux, "J1", new Date(iso)).map((i) => i.match.status);
    expect(statut("2027-05-29T07:00:00Z")).toEqual(["planned", "planned"]);
    expect(statut("2027-05-29T07:45:00Z")).toEqual(["ongoing", "planned"]);
    expect(statut("2027-05-29T08:20:00Z")).toEqual(["finished", "ongoing"]);
    expect(statut("2027-05-29T09:00:00Z")).toEqual(["finished", "finished"]);
  });

  it("statut du momentum quand l'équipe y figure (teamId = equipeId)", () => {
    const items = passagesChallenge(creneaux, "J1", new Date("2027-05-29T07:00:00Z"), [
      {
        teamId: "2",
        teamName: "La Roche",
        teamLogoUrl: null,
        slotStart: "",
        slotEnd: "",
        status: "finished",
        startedAt: null,
        finishedAt: null,
      },
    ]);
    expect(items.map((i) => i.match.status)).toEqual(["planned", "finished"]);
  });

  it("logo résolu par nom d'équipe", () => {
    const items = passagesChallenge(creneaux, "J1", new Date(), [], (nom) => (nom === "Champigny" ? "logo-champigny" : null));
    expect(items[0].match.teamALogo).toBe("logo-champigny");
    expect(items[1].match.teamALogo).toBeNull();
  });
});

describe("phasesChallengeVitesse (Arch D6)", () => {
  const data: ChallengeVitesseJ3Response = {
    slots: {},
    phases: {
      QF: { label: "Quart de finale", scheduledAt: "2026-05-25T09:48:00+02:00", status: "finished", visible: true, homeVisible: true },
      DF: { label: "Demi-finale", scheduledAt: "2026-05-25T11:56:00+02:00", status: "ongoing", visible: true, homeVisible: true },
      F: { label: "Finale", scheduledAt: "2026-05-25T14:04:00+02:00", status: "planned", visible: false, homeVisible: false },
    },
  };

  it("garde les phases visibles à l'accueil programmées le jour courant", () => {
    const items = phasesChallengeVitesse(data, LEGACY_2026, "J3");
    expect(items.map((i) => i.match.id)).toEqual(["challenge-vitesse-phase-qf", "challenge-vitesse-phase-df"]);
    expect(items[1].match).toMatchObject({ teamA: "Demi-finale", status: "ongoing", jour: "J3", phase: "vitesse-j3" });
  });

  it("aucune phase un autre jour, sans données ou sans jour", () => {
    expect(phasesChallengeVitesse(data, LEGACY_2026, "J2")).toEqual([]);
    expect(phasesChallengeVitesse(undefined, LEGACY_2026, "J3")).toEqual([]);
    expect(phasesChallengeVitesse({ slots: {} }, LEGACY_2026, "J3")).toEqual([]);
    expect(phasesChallengeVitesse(data, LEGACY_2026, null)).toEqual([]);
  });

  it("formule locale : homeVisible toujours faux (pas de 3v3) → aucune phase", () => {
    const sans3v3: ChallengeVitesseJ3Response = {
      slots: {},
      phases: {
        QF: { ...data.phases!.QF, scheduledAt: "2027-05-30T09:48:00+02:00", homeVisible: false },
        DF: { ...data.phases!.DF, scheduledAt: "2027-05-30T11:56:00+02:00", homeVisible: false },
        F: { ...data.phases!.F, scheduledAt: "2027-05-30T14:04:00+02:00", homeVisible: false },
      },
    };
    expect(phasesChallengeVitesse(sans3v3, LOCALE, "J2")).toEqual([]);
  });
});

describe("vueBloc (Arch D4)", () => {
  const items = (list: Match[]): ItemBloc[] => list.map((match) => ({ match }));
  const bloc5v5 = { cle: "5v5" as const, titre: "5v5" };
  const blocChallenge = { cle: "challenge" as const, titre: "Challenge" };

  it("5v5 avant : 3 premiers matchs planifiés, focus sur le premier", () => {
    const v = vueBloc(
      bloc5v5,
      items([m("4", "2027-05-29T10:00:00Z", "planned"), m("1", "2027-05-29T07:00:00Z", "planned"), m("2", "2027-05-29T08:00:00Z", "planned"), m("3", "2027-05-29T09:00:00Z", "planned")]),
      { etat: "avant" },
    );
    expect(v.items.map((i) => i.match.id)).toEqual(["1", "2", "3"]);
    expect(v).toMatchObject({ etat: "avant", focusId: "1", autoFocusIndex: 0, vide: null });
  });

  it("pendant : fenêtre de 3 centrée sur le match en cours", () => {
    const v = vueBloc(
      bloc5v5,
      items([
        m("1", "2027-05-29T07:00:00Z", "finished"),
        m("2", "2027-05-29T08:00:00Z", "finished"),
        m("3", "2027-05-29T09:00:00Z", "ongoing"),
        m("4", "2027-05-29T10:00:00Z", "planned"),
        m("5", "2027-05-29T11:00:00Z", "planned"),
      ]),
      { etat: "pendant" },
    );
    expect(v.items.map((i) => i.match.id)).toEqual(["2", "3", "4"]);
    expect(v).toMatchObject({ focusId: "3", autoFocusIndex: 1, autoFocusAlign: "center" });
  });

  it("5v5 après : 3 derniers terminés, focus sur le dernier aligné à droite, ton bleu", () => {
    const v = vueBloc(
      bloc5v5,
      items(["1", "2", "3", "4"].map((id, i) => m(id, `2027-05-30T0${6 + i}:00:00Z`, "finished"))),
      { etat: "apres" },
    );
    expect(v.items.map((i) => i.match.id)).toEqual(["2", "3", "4"]);
    expect(v).toMatchObject({ focusId: "4", autoFocusIndex: 2, autoFocusAlign: "end", focusTone: "blue" });
  });

  it("glace 2 : état déduit des éléments, « après » du plus récent au plus ancien", () => {
    const v = vueBloc(
      blocChallenge,
      items([m("1", "2027-05-29T07:00:00Z", "finished"), m("2", "2027-05-29T08:00:00Z", "finished")]),
    );
    expect(v.etat).toBe("apres");
    expect(v.items.map((i) => i.match.id)).toEqual(["2", "1"]);
    expect(v.focusId).toBe("2");
    expect(v.focusTone).toBeUndefined();
  });

  it("glace 2 : un élément en cours ou à venir → « pendant »", () => {
    expect(vueBloc(blocChallenge, items([m("1", "2027-05-29T07:00:00Z", "planned")])).etat).toBe("pendant");
    expect(vueBloc(blocChallenge, items([])).etat).toBe("avant");
  });

  it("conserve les labels des éléments et ignore les matchs supprimés", () => {
    const v = vueBloc(blocChallenge, [
      { label: "QF", match: m("1", "2027-05-29T07:00:00Z", "planned") },
      { match: m("2", "2027-05-29T08:00:00Z", "deleted") },
    ]);
    expect(v.items).toEqual([{ label: "QF", match: expect.objectContaining({ id: "1" }) }]);
  });

  it("R3 : message de bloc vide seulement si aucun élément", () => {
    expect(vueBloc(blocChallenge, [], { vide: "Aucun passage programmé aujourd'hui" }).vide).toBe(
      "Aucun passage programmé aujourd'hui",
    );
    expect(
      vueBloc(blocChallenge, items([m("1", "2027-05-29T07:00:00Z", "planned")]), { vide: "x" }).vide,
    ).toBeNull();
  });
});

describe("messageBlocVide (R3)", () => {
  const creneaux = [
    creneau({ id: 1, debut: "2027-05-29T07:30:00Z", fin: "2027-05-29T08:10:00Z" }),
    creneau({ id: 2, debut: "2027-05-29T06:00:00Z", fin: "2027-05-29T06:40:00Z", activiteId: 2, activiteLabel: "Repas" }),
  ];

  it("Challenge : prochain créneau challenge avec jour et heure", () => {
    expect(messageBlocVide("challenge", LOCALE, creneaux, new Date("2026-12-06T10:00:00Z"))).toBe(
      "Challenge : premiers passages samedi à 09:30",
    );
  });

  it("Challenge : aucun créneau à venir → « Aucun passage programmé aujourd'hui »", () => {
    expect(messageBlocVide("challenge", LOCALE, creneaux, new Date("2027-05-29T09:00:00Z"))).toBe(
      "Aucun passage programmé aujourd'hui",
    );
    expect(messageBlocVide("challenge", LOCALE, [], new Date())).toBe("Aucun passage programmé aujourd'hui");
  });

  it("5v5 / 3v3 : « Aucun match programmé aujourd'hui »", () => {
    expect(messageBlocVide("5v5", LOCALE, creneaux, new Date())).toBe("Aucun match programmé aujourd'hui");
    expect(messageBlocVide("3v3", LOCALE, creneaux, new Date())).toBe("Aucun match programmé aujourd'hui");
  });
});

describe("jourHeure", () => {
  it("jour de structure.jours en minuscules + heure de Paris", () => {
    expect(jourHeure(LOCALE, "2027-05-29T07:00:00Z")).toBe("samedi 09:00");
    expect(jourHeure(LOCALE, "2027-05-30T06:00:00Z")).toBe("dimanche 08:00");
  });

  it("hors des jours du tournoi : jour de semaine calculé (Paris)", () => {
    expect(jourHeure(LOCALE, "2027-06-01T10:00:00Z")).toBe("mardi 12:00");
    expect(jourHeure(undefined, "2027-05-29T07:00:00Z")).toBe("samedi 09:00");
  });
});

describe("phrasesBandeau (R4, CA4)", () => {
  const champignyLaRoche = (status: Match["status"], extra: Partial<Match> = {}) =>
    m("1", "2027-05-29T07:00:00Z", status, { teamA: "Champigny", teamB: "La Roche", ...extra });

  it("avant le tournoi : seulement « À suivre » avec le jour", () => {
    expect(phrasesBandeau([champignyLaRoche("planned")], LOCALE)).toEqual([
      "À suivre : Champigny – La Roche, samedi 09:00",
    ]);
  });

  it("pendant : « En cours », « Dernier résultat », « À suivre »", () => {
    const phrases = phrasesBandeau(
      [
        m("0", "2027-05-29T06:00:00Z", "finished", { teamA: "Rennes", teamB: "Paris", scoreA: 3, scoreB: 2 }),
        champignyLaRoche("ongoing", { scoreA: 1, scoreB: 0 }),
        m("2", "2027-05-30T06:00:00Z", "planned", { teamA: "Lyon", teamB: "Nantes" }),
      ],
      LOCALE,
    );
    expect(phrases).toEqual([
      "En cours : Champigny – La Roche, 1 - 0",
      "Dernier résultat : Rennes 3 - 2 Paris",
      "À suivre : Lyon – Nantes, dimanche 08:00",
    ]);
  });

  it("score inconnu : pas de score dans la phrase", () => {
    expect(phrasesBandeau([champignyLaRoche("ongoing")], LOCALE)).toEqual(["En cours : Champigny – La Roche"]);
    expect(phrasesBandeau([champignyLaRoche("finished")], LOCALE)).toEqual(["Dernier résultat : Champigny – La Roche"]);
  });

  it("après le tournoi : seulement « Dernier résultat »", () => {
    expect(phrasesBandeau([champignyLaRoche("finished", { scoreA: 4, scoreB: 1 })], LOCALE)).toEqual([
      "Dernier résultat : Champigny 4 - 1 La Roche",
    ]);
  });

  it("aucun match (ou seulement supprimés) : liste vide", () => {
    expect(phrasesBandeau([], LOCALE)).toEqual([]);
    expect(phrasesBandeau([champignyLaRoche("deleted")], LOCALE)).toEqual([]);
  });

  it("CA4 : jamais « Focus » ni « Précédent »", () => {
    const toutes = [
      phrasesBandeau([], LOCALE),
      phrasesBandeau([champignyLaRoche("planned")], LOCALE),
      phrasesBandeau([champignyLaRoche("ongoing")], LOCALE),
      phrasesBandeau([champignyLaRoche("finished")], LOCALE),
    ].flat();
    for (const p of toutes) expect(p).not.toMatch(/Focus|Précédent|avant focus/);
  });
});
