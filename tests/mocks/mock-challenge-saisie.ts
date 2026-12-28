/**
 * Routes `challenge-saisie/*` du faux back de la table de marque (spec
 * challenge-saisie-j1-ateliers-gardiens). Mêmes règles que le back :
 * résultat retenu par atelier (dernier gagne), absence sur les ateliers non
 * saisis, bornes 8-90 s (gammes) et 8-60 s (vitesse), saisie fermée hors
 * TOURNOI_DEMARRE.
 */

import type { Coureur } from "../../src/api/challengeSaisie";
import { creerMockFinales, gardiensFinalesParDefaut, type MockFinales } from "./mock-challenge-finales";
import { creerMockMitraillette, type MockGardienMitraillette, type MockMitraillette } from "./mock-challenge-mitraillette";
import { creerMockChallengeJoueurs, type MockChallengeJoueurs, type MockJoueurChamp } from "./mock-challenge-saisie-joueurs";

export type AtelierGardien = "gardien_gammes" | "gardien_vitesse";
const ATELIERS: AtelierGardien[] = ["gardien_gammes", "gardien_vitesse"];
const BORNES: Record<AtelierGardien, [number, number]> = {
  gardien_gammes: [8_000, 90_000],
  gardien_vitesse: [8_000, 60_000],
};

export type MockGardien = { taJoueurId: number; taEquipeId: number; numero: number; prenom: string; nom: string };
export type MockChallengeOptions = {
  equipes?: { taEquipeId: number; nom: string; challengeA: string | null }[];
  gardiens?: MockGardien[];
  /** Joueurs de champ (feature 1). Absent : faux back de la feature 2 seule (pas de fil ni de bloc joueurs). */
  joueurs?: MockJoueurChamp[];
  /** Qualifiés des finales vitesse J2 (feature 3) ; défaut : 24, un par rang J1. */
  finales?: Coureur[];
  /** Qualifiés de la finale vitesse gardiens (feature 4) ; défaut : 12, un par équipe. */
  finalesGardiens?: Coureur[];
  /** Gardiens de la mitraillette (feature 4) ; défaut : 5, dont un sans temps aux gammes. */
  mitraillette?: MockGardienMitraillette[];
};

export type MockChallengeSaisie = {
  /** PUT reçus, dans l'ordre. */
  ecritures: Array<{ url: string; corps: Record<string, unknown> }>;
  temps: (taJoueurId: number, atelier: AtelierGardien) => number | null;
  /** Feature 1 : présent si l'option joueurs est fournie. */
  joueurs: MockChallengeJoueurs | null;
  /** Feature 3 : finales vitesse joueurs J2. */
  finales: MockFinales;
  /** Feature 4 : gardiens du J2. */
  finalesGardiens: MockFinales;
  mitraillette: MockMitraillette;
  traiter: (
    methode: string,
    chemin: string,
    corps: unknown,
    repondre: (status: number, corps: unknown) => void,
  ) => boolean;
};

export function equipesChallengeParDefaut() {
  return [
    { taEquipeId: 10, nom: "Rennes", challengeA: "2027-05-22T07:00:00.000Z" },
    { taEquipeId: 11, nom: "Brest", challengeA: "2027-05-22T07:30:00.000Z" },
  ];
}

export function gardiensParDefaut(): MockGardien[] {
  return [
    { taJoueurId: 1, taEquipeId: 10, numero: 1, prenom: "Léo", nom: "Martin" },
    { taJoueurId: 30, taEquipeId: 10, numero: 30, prenom: "Zoé", nom: "Durand" },
  ];
}

export function creerMockChallengeSaisie(options: MockChallengeOptions, saisieOuverte: () => boolean): MockChallengeSaisie {
  const equipes = options.equipes ?? equipesChallengeParDefaut();
  const gardiens = options.gardiens ?? gardiensParDefaut();
  const temps = new Map<string, number>();
  const absents = new Set<string>();
  const ecritures: MockChallengeSaisie["ecritures"] = [];
  const cle = (id: number, a: AtelierGardien) => `${id}:${a}`;

  const fiche = (g: MockGardien) => {
    const ateliers = Object.fromEntries(
      ATELIERS.map((a) => {
        const t = temps.get(cle(g.taJoueurId, a));
        if (t) return [a, { statut: "SAISI", tempsMs: t, saisieId: 1 }];
        if (absents.has(cle(g.taJoueurId, a))) return [a, { statut: "ABSENT", tempsMs: null, saisieId: 1 }];
        return [a, { statut: "A_PASSER", tempsMs: null, saisieId: null }];
      }),
    ) as Record<AtelierGardien, { statut: string }>;
    const statuts = ATELIERS.map((a) => ateliers[a].statut);
    const saisis = statuts.filter((s) => s === "SAISI").length;
    const aPasser = statuts.filter((s) => s === "A_PASSER").length;
    const statut = saisis === 2 ? "COMPLET" : aPasser === 0 ? "ABSENT" : saisis > 0 ? "UN_SUR_DEUX" : "A_PASSER";
    return { taJoueurId: g.taJoueurId, numero: g.numero, prenom: g.prenom, nom: g.nom, ateliers, absent: statut === "ABSENT", statut };
  };

  const gardiensDe = (taEquipeId: number) =>
    gardiens
      .filter((g) => g.taEquipeId === taEquipeId)
      .sort((a, b) => a.numero - b.numero)
      .map(fiche);
  const champ = options.joueurs ? creerMockChallengeJoueurs(options.joueurs, equipes, saisieOuverte, gardiensDe) : null;

  const finales = creerMockFinales(options.finales, saisieOuverte);
  const finalesGardiens = creerMockFinales(options.finalesGardiens ?? gardiensFinalesParDefaut(), saisieOuverte, "vitesse_gardiens");
  const mitraillette = creerMockMitraillette(options.mitraillette, saisieOuverte, !options.joueurs);

  const traiter: MockChallengeSaisie["traiter"] = (methode, chemin, corps, repondre) => {
    if (finales.traiter(methode, chemin, corps, repondre)) return true;
    if (finalesGardiens.traiter(methode, chemin, corps, repondre)) return true;
    if (mitraillette.traiter(methode, chemin, corps, repondre)) return true;
    if (champ?.traiter(methode, chemin, corps, repondre)) return true;
    if (methode === "GET" && chemin === "/challenge-saisie/equipes") {
      repondre(
        200,
        equipes.map((e) => ({ ...e, nbGardiens: gardiens.filter((g) => g.taEquipeId === e.taEquipeId).length })),
      );
      return true;
    }
    const passage = /^\/challenge-saisie\/equipes\/(\d+)\/passage$/.exec(chemin);
    if (methode === "GET" && passage) {
      const e = equipes.find((x) => x.taEquipeId === Number(passage[1]));
      if (!e) return (repondre(404, { code: "EQUIPE_INCONNUE", message: "Équipe introuvable." }), true);
      const fiches = gardiens
        .filter((g) => g.taEquipeId === e.taEquipeId)
        .sort((a, b) => a.numero - b.numero)
        .map(fiche);
      repondre(200, {
        editionId: 3,
        saisieOuverte: saisieOuverte(),
        equipe: { taEquipeId: e.taEquipeId, nom: e.nom },
        gardiens: fiches,
        terminable: fiches.every((f) => f.statut === "COMPLET" || f.statut === "ABSENT"),
        ...(champ ? champ.blocPassage(e.taEquipeId) : {}),
      });
      return true;
    }
    const ecriture = /^\/challenge-saisie\/joueurs\/(\d+)\/(?:ateliers\/(\w+)|presence)$/.exec(chemin);
    if (methode === "PUT" && ecriture) {
      const c = (corps ?? {}) as Record<string, unknown>;
      ecritures.push({ url: chemin, corps: c });
      if (!saisieOuverte()) {
        repondre(409, { code: "CHALLENGE_NON_DEMARRE", message: "Le tournoi n’est pas démarré : la saisie du challenge n’est pas ouverte." });
        return true;
      }
      const g = gardiens.find((x) => x.taJoueurId === Number(ecriture[1]));
      if (!g) return (repondre(404, { code: "JOUEUR_INCONNU", message: "Joueur introuvable." }), true);
      const atelier = ecriture[2] as AtelierGardien | undefined;
      if (atelier) {
        if (!ATELIERS.includes(atelier)) return (repondre(400, { message: "atelier invalide" }), true);
        const t = c.tempsMs as number;
        const [min, max] = BORNES[atelier];
        if (!Number.isInteger(t) || t < min || t > max) {
          repondre(422, { code: "TEMPS_HORS_BORNES", message: `Vérifie la saisie (entre ${min / 1000} et ${max / 1000} s).` });
          return true;
        }
        temps.set(cle(g.taJoueurId, atelier), t);
        absents.delete(cle(g.taJoueurId, atelier));
      } else {
        for (const a of ATELIERS) {
          if (temps.has(cle(g.taJoueurId, a))) continue;
          if (c.atelier && c.atelier !== a) continue;
          if (c.absent) absents.add(cle(g.taJoueurId, a));
          else absents.delete(cle(g.taJoueurId, a));
        }
      }
      repondre(200, fiche(g));
      return true;
    }
    return false;
  };

  return { ecritures, temps: (id, a) => temps.get(cle(id, a)) ?? null, joueurs: champ, finales, finalesGardiens, mitraillette, traiter };
}
