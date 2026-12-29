import http from "node:http";
import { creerMockChallengeSaisie, type MockChallengeOptions, type MockChallengeSaisie } from "./mock-challenge-saisie";

/**
 * Faux back de la table de marque pour les E2E (features tdm-ecran-operateur-modes-et-fil-de-glace
 * et tdm-appel-equipes-et-preparation). État en mémoire : agenda de la glace (matchs et
 * surfaçages), état live et préparation de chaque match. Le flux /matches/stream est diffusé à
 * TOUS les postes connectés, comme MatchStreamService.
 */

export type MockAgendaMatch = {
  type: "match";
  numMatch: number;
  debut: string;
  jour: "J1" | "J2" | "J3" | null;
  surface: "GG" | "PG";
  competitionType: "5v5" | "3v3";
  pouleCode: string | null;
  pouleName: string | null;
  phase: string | null;
  equipe1: { nom: string; connue: boolean };
  equipe2: { nom: string; connue: boolean };
  etat: string;
  resultatAcquis: boolean;
  score1: number | null;
  score2: number | null;
};

export type MockAgendaSurfacage = {
  type: "surfacage";
  numLigne: number;
  debut: string;
  jour: "J1" | "J2" | "J3" | null;
  surface: "GG";
};

export type MockAgendaItem = MockAgendaMatch | MockAgendaSurfacage;

type Prep = {
  numMatch: number;
  equipe1: { connue: boolean; appeleeAt: string | null };
  equipe2: { connue: boolean; appeleeAt: string | null };
  feuillesVerifiees: boolean;
  arbitresPresents: boolean;
  complete: boolean;
  updatedAt: string | null;
};

export type MockBut = {
  id: number;
  numMatch: number;
  equipeId: number;
  buteurId: number;
  assist1Id: number | null;
  assist2Id: number | null;
  tempsJeuSecondes: number;
  createdAt: string;
};

export type MockPenalite = {
  id: number;
  numMatch: number;
  equipeId: number;
  joueurId: number;
  typePenaliteCode: string;
  dureeSecondes: number;
  tempsJeuDebut: number;
  createdAt: string;
};

export type MockTdm = {
  close: () => Promise<void>;
  appels: Array<{ methode: string; url: string; corps: unknown; authorization?: string }>;
  /** Toutes les requêtes reçues, lectures comprises (« GET /table-de-marque/agenda »). */
  requetes: string[];
  etat: (n: number) => string;
  /** Change l'état live d'un match et le diffuse (événement match-live), comme le back. */
  emettreMatchLive: (n: number, etat: string, score1?: number, score2?: number) => void;
  /** La prochaine écriture du journal (POST/PUT/DELETE buts ou pénalités) répond ce refus. */
  refuserProchaineEcriture: (status: number, corps: unknown) => void;
  /** Journal (feature 3) : buts et pénalités en mémoire. */
  buts: MockBut[];
  penalites: MockPenalite[];
  /** Feature 4 : journal d'audit (valider / rouvrir), le plus récent en dernier. */
  audit: MockAudit[];
  /** Saisie du challenge (routes challenge-saisie/*). */
  challenge: MockChallengeSaisie;
};

/** Feature 4 (tdm-validation-resultat-et-impact) : réglage de la validation d'un match. */
export type MockValidation = {
  /** Tirs au but exigés à égalité (match à élimination). */
  aElimination?: boolean;
  /** Impact renvoyé par POST :n/valider. */
  impact?: unknown;
  /** Matchs qui dépendent du résultat : une réouverture est refusée (409) si l'un a commencé. */
  dependants?: number[];
};

export type MockAudit = {
  numMatch: number;
  action: "VALIDER" | "ROUVRIR";
  initiales: string | null;
  motif: string | null;
  score1: number;
  score2: number;
  vainqueurTabEquipeId: number | null;
  createdAt: string;
};

/** Feuille de match (feature 3) : joueur d'id `equipeId * 100 + numéro`. */
const NUMEROS_FEUILLE: [number[], number[]] = [
  [4, 9, 12, 17],
  [5, 7, 11],
];
const joueursFeuille = (equipeId: number, numeros: number[]) =>
  numeros.map((numero) => ({ id: equipeId * 100 + numero, nom: `Joueur${numero}`, prenom: "J", numero, poste: "AVANT" }));

/** Règles du match (GET :n/regles) : 27 min réglementaires, mineure U11 = 1 min. */
export const REGLES_MOCK = {
  tempsReglementaireSecondes: 1620,
  typesPenalite: [
    { code: "mineure", libelle: "Mineure", dureeSecondesDefaut: 60 },
    { code: "majeure", libelle: "Majeure", dureeSecondesDefaut: 300 },
    { code: "meconduite", libelle: "Méconduite", dureeSecondesDefaut: 600 },
  ],
  dureePenaliteMin: 30,
  dureePenaliteMax: 1200,
  dureePenalitePas: 30,
};

/** Feature 4 (tdm-validation-resultat-et-impact) : seul VALIDE est acquis. */
const ACQUIS = new Set(["VALIDE"]);

export const iso = (hhmm: string, jour = "2027-05-22") => `${jour}T${hhmm}:00+02:00`;

function m(
  numMatch: number,
  hhmm: string,
  a: string,
  b: string,
  o: Partial<MockAgendaMatch> = {},
): MockAgendaMatch {
  return {
    type: "match",
    numMatch,
    debut: iso(hhmm),
    jour: "J1",
    surface: "GG",
    competitionType: "5v5",
    pouleCode: "A",
    pouleName: "Poule A",
    phase: "brassage",
    equipe1: { nom: a, connue: true },
    equipe2: { nom: b, connue: true },
    etat: "PLANIFIE",
    resultatAcquis: false,
    score1: null,
    score2: null,
    ...o,
  };
}

/**
 * Agenda 2027 des critères : N°28 09:21 (acquis 3–1), surfaçage 09:48, N°29 10:08,
 * N°30 10:35, surfaçage 11:02, N°31 11:45 (équipe 2 = place non résolue), N°32 12:12,
 * et un 3v3 sur la petite glace intercalé, ignoré par le fil de la grande glace.
 */
export function agenda2027(): MockAgendaItem[] {
  return [
    m(28, "09:21", "Brest", "Tours", { etat: "VALIDE", resultatAcquis: true, score1: 3, score2: 1 }),
    { type: "surfacage", numLigne: 1029, debut: iso("09:48"), jour: "J1", surface: "GG" },
    m(29, "10:08", "Rennes", "Nantes"),
    m(120, "10:20", "Lorient", "Vannes", { surface: "PG", competitionType: "3v3", pouleCode: null, pouleName: null }),
    m(30, "10:35", "Angers", "Cholet"),
    { type: "surfacage", numLigne: 1031, debut: iso("11:02"), jour: "J1", surface: "GG" },
    m(31, "11:45", "Meudon", "1er Poule A", { pouleCode: "B", pouleName: "Poule B", equipe2: { nom: "1er Poule A", connue: false } }),
    m(32, "12:12", "Rouen", "Évry"),
  ];
}

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "tdm@rchc.fr" })}.sig`;
}
export const TOKEN_TDM = fakeJwt("tdm-1");

export async function startMockTdm(
  port: number,
  options: {
    agenda?: MockAgendaItem[];
    etats?: Record<number, string>;
    /** Rôle renvoyé par /inscription/auth/me (défaut TABLE_DE_MARQUE ; null = profil absent, 404). */
    role?: string | null;
    /** Étape de l'édition courante (défaut TOURNOI_DEMARRE). */
    etape?: string;
    /** Feuilles de match avec numéros (feature 3) ; défaut : feuilles vides. */
    feuilles?: boolean;
    /** Temps écoulé (s) par match (défaut 0). Match EN_COURS : le chrono tourne à partir de là. */
    chrono?: Record<number, number>;
    /** Journal initial (feature 3). */
    buts?: Omit<MockBut, "createdAt">[];
    penalites?: Omit<MockPenalite, "createdAt">[];
    /** Feature 4 : validation par match. */
    validation?: Record<number, MockValidation>;
    /**
     * Feuille de match imprimable : numéros des joueurs par match (remplace `feuilles`),
     * et coachs éventuels.
     */
    effectifs?: Record<number, { numeros1: number[]; numeros2: number[]; coachs?: boolean }>;
    /** Validation déjà enregistrée (match VALIDE au démarrage). */
    validationsInitiales?: Record<number, { initiales: string; valideAt: string; vainqueurTabEquipeId: number | null }>;
    /** Saisie du challenge : équipes et gardiens (défaut : Rennes avec 2 gardiens, Brest sans). */
    challenge?: MockChallengeOptions;
  } = {},
): Promise<MockTdm> {
  const role = options.role === undefined ? "TABLE_DE_MARQUE" : options.role;
  const etape = options.etape ?? "TOURNOI_DEMARRE";
  const agenda = options.agenda ?? agenda2027();
  const matchs = agenda.filter((i): i is MockAgendaMatch => i.type === "match");
  for (const [n, etat] of Object.entries(options.etats ?? {})) {
    const mm = matchs.find((x) => x.numMatch === Number(n));
    if (mm) Object.assign(mm, { etat, resultatAcquis: ACQUIS.has(etat) });
  }
  const preps = new Map<number, Prep>();
  const clients = new Set<http.ServerResponse>();
  const appels: MockTdm["appels"] = [];
  const trouver = (n: number) => matchs.find((x) => x.numMatch === n);
  /** Même modèle que le back : temps au dernier geste, et heure de ce geste si le chrono tourne. */
  const chronos = new Map<number, { ecoule: number; depuis: number | null }>();
  const chronoDe = (n: number) => {
    let c = chronos.get(n);
    if (!c) {
      c = { ecoule: options.chrono?.[n] ?? 0, depuis: trouver(n)?.etat === "EN_COURS" ? Date.now() : null };
      chronos.set(n, c);
    }
    return c;
  };
  /** À appeler à chaque changement d'état : démarre le chrono, ou l'arrête en cumulant le temps. */
  const majChrono = (n: number, etat: string) => {
    const c = chronoDe(n);
    if (etat === "EN_COURS") c.depuis ??= Date.now();
    else if (c.depuis !== null) {
      c.ecoule += Math.floor((Date.now() - c.depuis) / 1000);
      c.depuis = null;
    }
  };
  const champsChrono = (n: number) => {
    const { ecoule, depuis } = chronoDe(n);
    return {
      tempsEcouleSecondes: ecoule,
      chronoEnCours: depuis !== null,
      chronoDerniereMajAt: depuis !== null ? new Date(depuis).toISOString() : null,
    };
  };
  const creeLe = "2027-05-22T08:00:00.000Z";
  const buts: MockBut[] = (options.buts ?? []).map((b) => ({ ...b, createdAt: creeLe }));
  const penalites: MockPenalite[] = (options.penalites ?? []).map((p) => ({ ...p, createdAt: creeLe }));
  let prochainId = 1000;
  const validations = new Map<number, { initiales: string; valideAt: string; vainqueurTabEquipeId: number | null }>(
    Object.entries(options.validationsInitiales ?? {}).map(([n, v]) => [Number(n), v]),
  );
  const requetes: string[] = [];
  const audit: MockAudit[] = [];
  const challenge = creerMockChallengeSaisie(options.challenge ?? {}, () => etape === "TOURNOI_DEMARRE");
  let refusProchaineEcriture: { status: number; corps: unknown } | null = null;
  const equipesDe = (n: number) => [n * 10 + 1, n * 10 + 2] as const;
  /** Score toujours recalculé depuis le journal (recomputeScore). */
  const recalculerScore = (n: number) => {
    const mm = trouver(n)!;
    const [e1, e2] = equipesDe(n);
    mm.score1 = buts.filter((b) => b.numMatch === n && b.equipeId === e1).length;
    mm.score2 = buts.filter((b) => b.numMatch === n && b.equipeId === e2).length;
  };
  for (const n of new Set(buts.map((b) => b.numMatch))) recalculerScore(n);

  const prepDe = (n: number): Prep => {
    const mm = trouver(n)!;
    return (
      preps.get(n) ?? {
        numMatch: n,
        equipe1: { connue: mm.equipe1.connue, appeleeAt: null },
        equipe2: { connue: mm.equipe2.connue, appeleeAt: null },
        feuillesVerifiees: false,
        arbitresPresents: false,
        complete: false,
        updatedAt: null,
      }
    );
  };
  const diffuser = (event: unknown) => {
    for (const c of clients) c.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  const liveDe = (n: number) => {
    const mm = trouver(n)!;
    return {
      matchLive: {
        numMatch: n,
        etat: mm.etat,
        ...champsChrono(n),
        score1Cache: mm.score1 ?? 0,
        score2Cache: mm.score2 ?? 0,
        createdAt: "2027-05-22T08:00:00.000Z",
        updatedAt: "2027-05-22T08:00:00.000Z",
      },
      buts: buts.filter((b) => b.numMatch === n),
      penalites: penalites
        .filter((p) => p.numMatch === n)
        .map((p) => ({ ...p, active: chronoDe(n).ecoule - p.tempsJeuDebut < p.dureeSecondes })),
    };
  };
  const emettreMatchLive: MockTdm["emettreMatchLive"] = (n, etat, score1, score2) => {
    const mm = trouver(n)!;
    majChrono(n, etat);
    mm.etat = etat;
    mm.resultatAcquis = ACQUIS.has(etat);
    if (score1 !== undefined) mm.score1 = score1;
    if (score2 !== undefined) mm.score2 = score2;
    diffuser({
      type: "match-live",
      numMatch: n,
      etat,
      ...champsChrono(n),
      score1: mm.score1 ?? 0,
      score2: mm.score2 ?? 0,
      timestamp: Date.now(),
    });
  };
  const lireCorps = (req: http.IncomingMessage) =>
    new Promise<unknown>((resolve) => {
      let data = "";
      req.on("data", (c) => (data += c));
      req.on("end", () => resolve(data ? JSON.parse(data) : undefined));
    });

  const server = http.createServer(async (req, res) => {
    res.shouldKeepAlive = false;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    requetes.push(`${req.method} ${url.pathname}`);
    const repondre = (status: number, corps: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(corps));
    };
    const authentifie = () => !!req.headers.authorization?.startsWith("Bearer ");

    if (url.pathname === "/matches/stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write(":ok\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (url.pathname === "/inscription/auth/me") {
      if (role === null) return repondre(404, { message: "Profil inconnu" });
      return repondre(200, { id: 5, pseudo: "tdm", role });
    }
    // La session attend l'édition courante ; un 404 serait rejoué (fetchWithRetry).
    if (url.pathname === "/inscription/edition/courante") {
      return repondre(200, { id: 1, etape });
    }
    // Route publique lue par la vue lecture seule (visiteur, responsable d'équipe).
    if (url.pathname === "/matches") {
      return repondre(
        200,
        matchs.map((x) => ({
          id: String(x.numMatch),
          date: x.debut,
          teamA: x.equipe1.nom,
          teamB: x.equipe2.nom,
          status: x.resultatAcquis ? "finished" : "planned",
          scoreA: x.score1,
          scoreB: x.score2,
          competitionType: x.competitionType,
          pouleCode: x.pouleCode,
          pouleName: x.pouleName,
        })),
      );
    }
    if (url.pathname === "/table-de-marque/agenda") {
      if (!authentifie()) return repondre(401, { message: "Token manquant" });
      return repondre(200, agenda);
    }
    const classement = /^\/matches\/(\d+)\/classement$/.exec(url.pathname);
    if (classement) {
      return repondre(200, {
        pouleCode: "A",
        pouleName: "Poule A",
        equipes: [
          { id: "1", name: "Brest", rang: 1, joues: 1, victoires: 1, nuls: 0, defaites: 0, points: 3, bp: 3, bc: 1, diff: 2 },
          { id: "2", name: "Tours", rang: 2, joues: 1, victoires: 0, nuls: 0, defaites: 1, points: 0, bp: 1, bc: 3, diff: -2 },
        ],
      });
    }

    const route = /^\/table-de-marque\/matches\/(\d+)\/(live|effectifs|annoncer|preparation)$/.exec(url.pathname);
    const mm = route && trouver(Number(route[1]));
    if (route && mm) {
      const n = mm.numMatch;
      const action = route[2];
      if (action === "live") return repondre(200, liveDe(n));
      if (action === "effectifs") {
        const [e1, e2] = equipesDe(n);
        const special = options.effectifs?.[n];
        const numeros: [number[], number[]] = special
          ? [special.numeros1, special.numeros2]
          : options.feuilles
            ? NUMEROS_FEUILLE
            : [[], []];
        const coachs = (equipeId: number) =>
          special?.coachs ? [{ id: equipeId, nom: `Coach${equipeId}`, prenom: "Alex" }] : [];
        return repondre(200, {
          equipe1: { equipeId: e1, nom: mm.equipe1.nom, joueurs: joueursFeuille(e1, numeros[0]), coachs: coachs(e1) },
          equipe2: { equipeId: e2, nom: mm.equipe2.nom, joueurs: joueursFeuille(e2, numeros[1]), coachs: coachs(e2) },
        });
      }
      if (!authentifie()) return repondre(401, { message: "Token manquant" });

      if (action === "annoncer" && req.method === "POST") {
        appels.push({ methode: "POST", url: url.pathname, corps: undefined, authorization: req.headers.authorization });
        if (mm.etat !== "PLANIFIE") return repondre(400, { message: "Transition impossible" });
        emettreMatchLive(n, "ANNONCE");
        return repondre(201, liveDe(n).matchLive);
      }
      if (action === "preparation" && req.method === "GET") return repondre(200, prepDe(n));
      if (action === "preparation" && req.method === "PATCH") {
        const corps = ((await lireCorps(req)) ?? {}) as Record<string, boolean | undefined>;
        appels.push({ methode: "PATCH", url: url.pathname, corps, authorization: req.headers.authorization });
        // Mêmes règles que MettreAJourPreparationUseCase.
        if (!["PLANIFIE", "ANNONCE"].includes(mm.etat)) return repondre(409, { message: "Préparation figée" });
        const p = prepDe(n);
        const now = new Date().toISOString();
        for (const cote of [1, 2] as const) {
          const demande = corps[`equipe${cote}Appelee`];
          const equipe = p[`equipe${cote}`];
          if (demande === true && !equipe.connue) return repondre(422, { message: "Équipe non résolue" });
          if (demande === true) equipe.appeleeAt ??= now;
          if (demande === false) equipe.appeleeAt = null;
        }
        if (typeof corps.feuillesVerifiees === "boolean") p.feuillesVerifiees = corps.feuillesVerifiees;
        if (typeof corps.arbitresPresents === "boolean") p.arbitresPresents = corps.arbitresPresents;
        p.complete = !!p.equipe1.appeleeAt && !!p.equipe2.appeleeAt && p.feuillesVerifiees && p.arbitresPresents;
        p.updatedAt = now;
        preps.set(n, p);
        diffuser({ type: "match-preparation", ...p, timestamp: Date.now() });
        return repondre(200, p);
      }
    }

    // Chrono : mêmes transitions que MatchLiveEtatService.
    const geste = /^\/table-de-marque\/matches\/(\d+)\/(demarrer|pauser)$/.exec(url.pathname);
    const mGeste = geste && trouver(Number(geste[1]));
    if (geste && mGeste && req.method === "POST") {
      if (!authentifie()) return repondre(401, { message: "Token manquant" });
      appels.push({ methode: "POST", url: url.pathname, corps: undefined, authorization: req.headers.authorization });
      const [depuis, vers] = geste[2] === "demarrer" ? [["ANNONCE", "EN_PAUSE"], "EN_COURS"] : [["EN_COURS"], "EN_PAUSE"];
      if (!depuis.includes(mGeste.etat)) return repondre(400, { message: "Transition impossible" });
      emettreMatchLive(mGeste.numMatch, vers as string);
      return repondre(201, liveDe(mGeste.numMatch).matchLive);
    }

    // Feature 4 : terminer, état de validation, valider, rouvrir (mêmes règles que le back).
    const fin = /^\/table-de-marque\/matches\/(\d+)\/(terminer|validation|valider|rouvrir)$/.exec(url.pathname);
    const mFin = fin && trouver(Number(fin[1]));
    if (fin && mFin) {
      const n = mFin.numMatch;
      const action = fin[2];
      const corps = (req.method === "POST" ? ((await lireCorps(req)) ?? {}) : {}) as Record<string, unknown>;
      if (!authentifie()) return repondre(401, { message: "Token manquant" });
      if (req.method === "POST") appels.push({ methode: "POST", url: url.pathname, corps, authorization: req.headers.authorization });
      const reglage = options.validation?.[n] ?? {};
      const s1 = mFin.score1 ?? 0;
      const s2 = mFin.score2 ?? 0;
      const [e1, e2] = equipesDe(n);

      if (action === "terminer") {
        if (mFin.etat !== "EN_PAUSE") return repondre(400, { message: "Transition impossible" });
        emettreMatchLive(n, "TERMINE");
        return repondre(201, liveDe(n).matchLive);
      }
      if (action === "validation") {
        return repondre(200, {
          numMatch: n,
          etat: mFin.etat,
          validation: validations.get(n) ?? null,
          aElimination: !!reglage.aElimination,
          tabRequis: !!reglage.aElimination && s1 === s2,
          equipes: { equipeId1: e1, equipe1Nom: mFin.equipe1.nom, equipeId2: e2, equipe2Nom: mFin.equipe2.nom },
          blocages: [],
          audit: audit.filter((a) => a.numMatch === n).reverse().slice(0, 5),
        });
      }
      if (action === "valider") {
        if (mFin.etat === "VALIDE") return repondre(409, { message: `Le résultat du match ${n} est déjà validé.` });
        if (mFin.etat !== "TERMINE") return repondre(409, { message: `Le match ${n} doit être terminé avant d'être validé.` });
        const initiales = String(corps.initiales ?? "").trim().toUpperCase();
        if (!/^[A-ZÀ-ÖØ-Þ]{2,4}$/.test(initiales)) return repondre(400, { message: ["Initiales de l'arbitre : 2 à 4 lettres."] });
        const tab = (corps.vainqueurTabEquipeId as number | null | undefined) ?? null;
        if (s1 === s2 && reglage.aElimination) {
          if (tab === null) {
            return repondre(400, { message: `Match à élimination à égalité (${s1}–${s2}) : indique le vainqueur aux tirs au but.` });
          }
          if (tab !== e1 && tab !== e2) {
            return repondre(400, { message: "Le vainqueur aux tirs au but doit être une des deux équipes du match." });
          }
        } else if (tab !== null) {
          return repondre(400, { message: "Tirs au but seulement pour un match à élimination terminé à égalité." });
        }
        const valideAt = new Date().toISOString();
        validations.set(n, { initiales, valideAt, vainqueurTabEquipeId: tab });
        audit.push({ numMatch: n, action: "VALIDER", initiales, motif: null, score1: s1, score2: s2, vainqueurTabEquipeId: tab, createdAt: valideAt });
        emettreMatchLive(n, "VALIDE");
        const impact = (reglage.impact ?? {
          numMatch: n,
          pouleCode: mFin.pouleCode,
          classement: [],
          placesAttribuees: [],
          placesEnAttente: [],
          erreurResolution: null,
        }) as { placesAttribuees?: { numMatch: number }[] };
        diffuser({
          type: "resultat-match",
          numMatch: n,
          action: "VALIDER",
          pouleCode: mFin.pouleCode,
          matchsModifies: [...new Set((impact.placesAttribuees ?? []).map((p) => p.numMatch))],
          timestamp: Date.now(),
        });
        return repondre(201, { matchLive: { ...liveDe(n).matchLive, validation: validations.get(n) }, impact });
      }
      // rouvrir
      const motif = typeof corps.motif === "string" ? corps.motif.trim() : "";
      if (motif.length < 5) return repondre(400, { message: ["Motif obligatoire : 5 caractères au moins."] });
      if (mFin.etat !== "VALIDE") return repondre(409, { message: "Seul un résultat validé peut être rouvert." });
      const bloquants = (reglage.dependants ?? [])
        .map((d) => trouver(d))
        .filter((d): d is MockAgendaMatch => !!d && ["EN_COURS", "EN_PAUSE", "TERMINE", "VALIDE"].includes(d.etat))
        .map((d) => ({ numMatch: d.numMatch, etat: d.etat }));
      if (bloquants.length > 0) {
        const nums = bloquants.map((b) => `N°${b.numMatch}`).join(", ");
        return repondre(409, {
          code: "RESULTAT_UTILISE",
          message: `Le ${nums} a déjà commencé : la correction se fait depuis l'administration, par un organisateur.`,
          matchsBloquants: bloquants,
        });
      }
      const precedente = validations.get(n);
      validations.delete(n);
      audit.push({
        numMatch: n,
        action: "ROUVRIR",
        initiales: null,
        motif,
        score1: s1,
        score2: s2,
        vainqueurTabEquipeId: precedente?.vainqueurTabEquipeId ?? null,
        createdAt: new Date().toISOString(),
      });
      emettreMatchLive(n, "TERMINE");
      diffuser({
        type: "resultat-match",
        numMatch: n,
        action: "ROUVRIR",
        pouleCode: mFin.pouleCode,
        matchsModifies: reglage.dependants ?? [],
        timestamp: Date.now(),
      });
      return repondre(200, { matchLive: liveDe(n).matchLive, placesRetirees: [], placesConservees: [] });
    }

    // Feature 3 : règles du match, et journal (POST / PUT / DELETE buts et pénalités).
    const regles = /^\/table-de-marque\/matches\/(\d+)\/regles$/.exec(url.pathname);
    if (regles && trouver(Number(regles[1]))) {
      if (!authentifie()) return repondre(401, { message: "Token manquant" });
      return repondre(200, { numMatch: Number(regles[1]), ...REGLES_MOCK });
    }
    const evt = /^\/table-de-marque\/matches\/(\d+)\/(buts|penalites)(?:\/(\d+))?$/.exec(url.pathname);
    const mEvt = evt && trouver(Number(evt[1]));
    if (evt && mEvt) {
      const n = mEvt.numMatch;
      const genre = evt[2] as "buts" | "penalites";
      const id = evt[3] ? Number(evt[3]) : null;
      const corps = (req.method === "POST" || req.method === "PUT" ? await lireCorps(req) : undefined) as
        | Record<string, unknown>
        | undefined;
      if (!authentifie()) return repondre(401, { message: "Token manquant" });
      appels.push({ methode: req.method ?? "", url: url.pathname, corps, authorization: req.headers.authorization });
      // Refus forcé une fois (contrôle de saisie du back simulé : 422, 409…).
      if (refusProchaineEcriture) {
        const { status, corps: refus } = refusProchaineEcriture;
        refusProchaineEcriture = null;
        return repondre(status, refus);
      }
      // Même règle que assertSaisieAutorisee : match démarré, résultat non validé.
      if (!["EN_COURS", "EN_PAUSE", "TERMINE"].includes(mEvt.etat)) {
        return repondre(409, { message: `Saisie impossible : le match est en état '${mEvt.etat}'.` });
      }
      const liste = (genre === "buts" ? buts : penalites) as Array<{ id: number; numMatch: number }>;
      const index = id === null ? -1 : liste.findIndex((x) => x.id === id && x.numMatch === n);
      if (id !== null && index < 0) return repondre(404, { message: "Événement introuvable" });

      if (genre === "buts") {
        if (req.method === "DELETE") buts.splice(index, 1);
        else {
          const b: MockBut = {
            id: id ?? prochainId++,
            numMatch: n,
            equipeId: Number(corps!.equipeId),
            buteurId: Number(corps!.buteurId),
            assist1Id: (corps!.assist1Id as number | null | undefined) ?? null,
            assist2Id: (corps!.assist2Id as number | null | undefined) ?? null,
            tempsJeuSecondes: Number(corps!.tempsJeuSecondes),
            createdAt: creeLe,
          };
          if (id === null) buts.push(b);
          else buts[index] = b;
        }
        recalculerScore(n);
        emettreMatchLive(n, mEvt.etat);
        return repondre(req.method === "POST" ? 201 : 200, liveDe(n).matchLive);
      }

      if (req.method === "DELETE") {
        penalites.splice(index, 1);
        emettreMatchLive(n, mEvt.etat);
        return repondre(200, {});
      }
      const code = String(corps!.typePenaliteCode);
      const defaut = REGLES_MOCK.typesPenalite.find((t) => t.code === code)?.dureeSecondesDefaut ?? 0;
      const p: MockPenalite = {
        id: id ?? prochainId++,
        numMatch: n,
        equipeId: Number(corps!.equipeId),
        joueurId: Number(corps!.joueurId),
        typePenaliteCode: code,
        dureeSecondes: (corps!.dureeSecondes as number | undefined) ?? defaut,
        tempsJeuDebut: Number(corps!.tempsJeuDebut),
        createdAt: creeLe,
      };
      if (id === null) penalites.push(p);
      else penalites[index] = p;
      emettreMatchLive(n, mEvt.etat);
      return repondre(req.method === "POST" ? 201 : 200, p);
    }

    if (url.pathname.startsWith("/challenge-saisie/")) {
      if (!authentifie()) return repondre(401, { message: "Unauthorized" });
      const corps = req.method === "PUT" ? await lireCorps(req) : undefined;
      if (challenge.traiter(req.method ?? "", url.pathname, corps, repondre)) return;
    }

    // 404 et non 500 : le front rejoue les 5xx.
    repondre(404, { message: "Not found" });
  });

  await new Promise<void>((resolve) => server.listen(port, resolve));
  return {
    appels,
    requetes,
    buts,
    penalites,
    audit,
    challenge,
    etat: (n) => trouver(n)!.etat,
    emettreMatchLive,
    refuserProchaineEcriture: (status, corps) => {
      refusProchaineEcriture = { status, corps };
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        for (const c of clients) c.end();
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections();
      }),
  };
}
