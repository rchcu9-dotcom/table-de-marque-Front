/**
 * Finales vitesse du J2 (spec challenge-saisie-j2-finales-vitesse-joueurs) pour le
 * faux back et les tests de composants. Mêmes règles que le back : 2 qualifiés par
 * équipe, quart k = rangs k, 8 + k et 25 − k, demies en serpentin, tirage figé à la
 * 1re course validée, réouverture en cascade.
 * Gardiens (spec challenge-saisie-j2-gardiens-vitesse-et-mitraillette) : 1 par équipe,
 * 4 demies de 3 en serpentin (1-8-9, 2-7-10, 3-6-11, 4-5-12), le 1er passe, finale à 4.
 */
import type { ArriveePayload, Coureur, CourseFinale, DisciplineFinale, FinalesVitesse, RefCourse, TourFinale } from "../../src/api/challengeSaisie";

/** 12 équipes, 24 qualifiés : le n° et l'id (1000 + rang) suivent le rang J1. */
export function coureursParDefaut(n = 24): Coureur[] {
  return Array.from({ length: n }, (_, i) => i + 1).map((rang) => {
    const equipe = rang <= 12 ? rang : 25 - rang;
    return {
      taJoueurId: 1000 + rang,
      numero: rang,
      prenom: "Joueur",
      nom: `Rang${rang}`,
      taEquipeId: equipe,
      equipeNom: `Équipe ${equipe}`,
      rangJ1: rang,
      tempsJ1Ms: 12_000 + rang * 100,
    };
  });
}

/** 12 gardiens, un par équipe : l'id est 2000 + rang J1. */
export function gardiensFinalesParDefaut(n = 12): Coureur[] {
  return Array.from({ length: n }, (_, i) => i + 1).map((rang) => ({
    taJoueurId: 2000 + rang,
    numero: rang,
    prenom: "Gardien",
    nom: `Rang${rang}`,
    taEquipeId: rang,
    equipeNom: `Équipe ${rang}`,
    rangJ1: rang,
    tempsJ1Ms: 12_000 + rang * 100,
  }));
}

type Format = Record<TourFinale, { courses: number; qualifies: number }>;
const FORMATS: Record<DisciplineFinale, Format> = {
  vitesse_joueurs: { QF: { courses: 8, qualifies: 1 }, DF: { courses: 2, qualifies: 2 }, F: { courses: 1, qualifies: 0 } },
  vitesse_gardiens: { QF: { courses: 0, qualifies: 0 }, DF: { courses: 4, qualifies: 1 }, F: { courses: 1, qualifies: 0 } },
};
const CHEMINS: Record<DisciplineFinale, string> = {
  vitesse_joueurs: "/challenge-saisie/finales/vitesse",
  vitesse_gardiens: "/challenge-saisie/finales/vitesse-gardiens",
};
const DEPENDANTES: Record<TourFinale, RefCourse[]> = {
  QF: [{ tour: "DF", numero: 1 }, { tour: "DF", numero: 2 }, { tour: "F", numero: 1 }],
  DF: [{ tour: "F", numero: 1 }],
  F: [],
};
const cle = (c: RefCourse) => `${c.tour}${c.numero}`;
const quartDe = (rang: number) => (rang <= 8 ? rang : rang <= 16 ? rang - 8 : 25 - rang);
const demieGardienDe = (rang: number) => (rang <= 4 ? rang : rang <= 8 ? 9 - rang : rang - 8);

export type ReponseMock = { status: number; corps: unknown };
export type MockFinales = {
  etat: () => FinalesVitesse;
  valider: (course: RefCourse, arrivees: ArriveePayload[]) => ReponseMock;
  rouvrir: (course: RefCourse) => ReponseMock;
  /** Écritures acceptées, dans l'ordre. */
  ecritures: Array<{ action: "valider" | "rouvrir"; course: string; arrivees?: ArriveePayload[] }>;
  traiter: (methode: string, chemin: string, corps: unknown, repondre: (status: number, corps: unknown) => void) => boolean;
};

export function creerMockFinales(
  coureurs: Coureur[] = coureursParDefaut(),
  saisieOuverte: () => boolean = () => true,
  discipline: DisciplineFinale = "vitesse_joueurs",
): MockFinales {
  const gardiens = discipline === "vitesse_gardiens";
  const FORMAT = FORMATS[discipline];
  const premiereCourseDe = gardiens ? demieGardienDe : quartDe;
  const parEquipe = gardiens ? 1 : 2;
  const minimum = gardiens ? 4 : 8;
  const arrivees = new Map<string, ArriveePayload[]>();
  const ecritures: MockFinales["ecritures"] = [];
  const parRang = (ids: number[]) => coureurs.filter((c) => ids.includes(c.taJoueurId)).sort((a, b) => a.rangJ1 - b.rangJ1);

  const etat = (): FinalesVitesse => {
    const course = (tour: TourFinale, numero: number, partants: Coureur[]): CourseFinale => {
      const a = partants.length ? arrivees.get(cle({ tour, numero })) : undefined;
      const ordre = a ? [...a].sort((x, y) => (x.place ?? 99) - (y.place ?? 99)) : null;
      const arrivants = (ordre ?? []).filter((x) => !x.abandon).map((x) => x.taJoueurId);
      return {
        tour,
        numero,
        statut: !partants.length ? "EN_ATTENTE" : a ? "VALIDEE" : "A_COURIR",
        partants,
        arrivees: ordre,
        qualifies: FORMAT[tour].qualifies ? arrivants.slice(0, FORMAT[tour].qualifies) : arrivants,
        valideeLe: a ? "2027-05-23T09:00:00.000Z" : null,
        dependantesValidees: a ? DEPENDANTES[tour].filter((d) => arrivees.has(cle(d))) : [],
      };
    };
    const premierTour = (tour: TourFinale) =>
      Array.from({ length: FORMAT[tour].courses }, (_, i) => course(tour, i + 1, coureurs.filter((c) => premiereCourseDe(c.rangJ1) === i + 1)));
    const quarts = gardiens ? [] : premierTour("QF");
    const vainqueurs = quarts.every((q) => q.statut === "VALIDEE") ? parRang(quarts.flatMap((q) => q.qualifies)) : [];
    const demies = gardiens
      ? premierTour("DF")
      : [1, 2].map((n) => course("DF", n, vainqueurs.filter((_, i) => ([0, 3].includes(i % 4) ? 1 : 2) === n)));
    const finale = course("F", 1, demies.every((d) => d.statut === "VALIDEE") ? parRang(demies.flatMap((d) => d.qualifies)) : []);
    const tour = (courses: CourseFinale[]) => ({
      courses,
      validees: courses.filter((c) => c.statut === "VALIDEE").length,
      total: courses.length,
    });
    const prochaine = [...quarts, ...demies, finale].find((c) => c.statut === "A_COURIR");
    const nb = new Map<number, number>();
    for (const c of coureurs) nb.set(c.taEquipeId, (nb.get(c.taEquipeId) ?? 0) + 1);
    return {
      saisieOuverte: saisieOuverte(),
      fige: arrivees.size > 0,
      figeLe: arrivees.size > 0 ? "2027-05-23T08:00:00.000Z" : null,
      qualifies: coureurs.map((c) => ({ ...c, quart: premiereCourseDe(c.rangJ1) })),
      tours: { QF: tour(quarts), DF: tour(demies), F: tour([finale]) },
      prochaineCourse: prochaine ? { tour: prochaine.tour, numero: prochaine.numero } : null,
      classementFinal:
        finale.arrivees?.map((a) => ({
          ...coureurs.find((c) => c.taJoueurId === a.taJoueurId)!,
          place: a.place,
          abandon: a.abandon,
        })) ?? null,
      anomalies: {
        equipesIncompletes: [...nb].filter(([, n]) => n < parEquipe).map(([taEquipeId, n]) => ({ taEquipeId, nom: `Équipe ${taEquipeId}`, tempsSaisis: n })),
      },
    };
  };

  const refus = (status: number, code: string, message: string): ReponseMock => ({ status, corps: { statusCode: status, code, message } });
  const trouver = (c: RefCourse) => etat().tours[c.tour].courses.find((x) => x.numero === c.numero);
  const ferme = () => refus(409, "CHALLENGE_NON_DEMARRE", "Le tournoi n’est pas démarré : la saisie du challenge n’est pas ouverte.");

  const valider: MockFinales["valider"] = (ref, recues) => {
    if (!saisieOuverte()) return ferme();
    const c = trouver(ref);
    if (!c) return refus(404, "COURSE_INCONNUE", `Course ${cle(ref)} inconnue.`);
    if (c.statut === "EN_ATTENTE") return refus(409, "COURSE_EN_ATTENTE", "Cette course attend les résultats du tour précédent.");
    if (c.statut === "VALIDEE") return refus(409, "COURSE_DEJA_VALIDEE", "Cette course est déjà validée. Rouvre-la pour la corriger.");
    const ids = new Set(recues.map((a) => a.taJoueurId));
    if (ids.size !== c.partants.length || c.partants.some((p) => !ids.has(p.taJoueurId))) {
      return refus(422, "COUREUR_INCONNU", "La course a changé : recharge la fiche.");
    }
    const places = recues.flatMap((a) => (a.place === null ? [] : [a.place])).sort((a, b) => a - b);
    if (recues.some((a) => (a.place !== null) === a.abandon) || places.some((p, i) => p !== i + 1) || places.length < Math.max(1, FORMAT[ref.tour].qualifies)) {
      return refus(422, "PLACE_MANQUANTE", "Ordre d'arrivée invalide.");
    }
    arrivees.set(cle(ref), recues);
    ecritures.push({ action: "valider", course: cle(ref), arrivees: recues });
    return { status: 200, corps: etat() };
  };

  const rouvrir: MockFinales["rouvrir"] = (ref) => {
    if (!saisieOuverte()) return ferme();
    const c = trouver(ref);
    if (!c) return refus(404, "COURSE_INCONNUE", `Course ${cle(ref)} inconnue.`);
    if (c.statut !== "VALIDEE") return refus(409, "COURSE_NON_VALIDEE", "Cette course n’est pas validée : il n’y a rien à rouvrir.");
    for (const d of [ref, ...DEPENDANTES[ref.tour]]) arrivees.delete(cle(d));
    ecritures.push({ action: "rouvrir", course: cle(ref) });
    return { status: 201, corps: etat() };
  };

  const traiter: MockFinales["traiter"] = (methode, chemin, corps, repondre) => {
    const envoyer = (r: ReponseMock) => (repondre(r.status, r.corps), true);
    if (methode === "GET" && chemin === CHEMINS[discipline]) {
      return envoyer(
        coureurs.length < minimum
          ? refus(409, "FINALES_IMPOSSIBLES", `Finales impossibles pour l’instant : ${coureurs.length} qualifié(s) au J1, il en faut au moins ${minimum}.`)
          : { status: 200, corps: etat() },
      );
    }
    if (!chemin.startsWith(`${CHEMINS[discipline]}/courses/`)) return false;
    const m = /\/courses\/(QF|DF|F)\/(\d+)(\/rouvrir)?$/.exec(chemin);
    if (!m) return false;
    const ref: RefCourse = { tour: m[1] as TourFinale, numero: Number(m[2]) };
    if (methode === "PUT" && !m[3]) return envoyer(valider(ref, (corps as { arrivees: ArriveePayload[] }).arrivees));
    if (methode === "POST" && m[3]) return envoyer(rouvrir(ref));
    return false;
  };

  return { etat, valider, rouvrir, ecritures, traiter };
}
