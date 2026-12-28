import http from "node:http";
import type { SimulationResult, SuggestionCorrection } from "../../src/api/planning";

type Match = {
  id: string;
  date: string;
  teamA: string;
  teamB: string;
  status: "planned" | "ongoing" | "finished";
  scoreA: number | null;
  scoreB: number | null;
};

type ServerHandle = {
  close: () => Promise<void>;
  port: number;
};

export type MockBackOptions = {
  /**
   * Planning publié au départ (spec cloture-2) : `affichagePlanningPublic` de
   * GET /inscription/edition/courante (anonyme compris). Par défaut : false.
   * POST publier-planning / depublier-planning le font évoluer.
   */
  planningPublie?: boolean;
  /**
   * Lignes 2 à 5 de la check-list de clôture (GET /inscription/editions/1/cloture).
   * Par défaut : faites, sauf avec `saison`, où les lignes 3 à 5 suivent la bascule simulée.
   */
  cloture?: Partial<Record<"FORMULE_POULES" | "SAISON_ARCHIVEE" | "EQUIPES_JOUEURS_SITE" | "PLANNING_CONFIRME", boolean>>;
  /**
   * Etape de l'édition renvoyée par GET /inscription/edition/courante.
   * `undefined`/`null` reproduit le comportement "aucune édition connue"
   * (404), que le front interprète comme etape=null (cf. fetchEditionCourante).
   */
  editionEtape?: string | null;
  /**
   * Corps renvoyé par GET /equipes (spec accueil-equipes-selon-formule), une ligne
   * par équipe et par poule comme le vrai back. Sans cette option : 404.
   */
  teams?: unknown[];
  /**
   * Challenge (spec challenge-joueurs-sans-saisie-affiches-comme-resultats) :
   * `equipes[id]` = corps de GET /challenge/equipes/:id (404 si absent) ; `all` = corps de
   * GET /challenge/all (défaut : vide) ; `vitesse` = corps de GET /challenge/vitesse/j2
   * (défaut : aucun slot) ; `gardien` = corps de GET /challenge/gardien/j2 ; `mitraillette` =
   * corps de GET /challenge/gardien/mitraillette. j1/momentum et classement-global
   * renvoient des réponses vides. Sans cette option : 404 sur /challenge/*.
   */
  challenge?: { equipes?: Record<string, unknown>; all?: unknown; vitesse?: unknown; gardien?: unknown; mitraillette?: unknown };
  /** Corps renvoyé par GET /presentation. Par défaut : tableau vide. */
  presentationGroupes?: unknown[];
  /**
   * Champs de l'édition renvoyée en anonyme par GET /inscription/edition/courante
   * (nom, année, dates…), fusionnés avec `{ id: 1, etape }`. Sans cette option, un
   * visiteur anonyme ne reçoit que `{ id, etape }`. En mode organisateur ou responsable,
   * ils complètent ou remplacent ceux de l'édition complète.
   */
  edition?: Record<string, unknown>;
  /**
   * Simule un organisateur authentifié : GET /inscription/auth/me renvoie le rôle
   * ORGANISATEUR, GET /inscription/edition/courante renvoie une édition complète,
   * GET /inscription/edition/en-preparation renvoie 404 (aucun cycle annuel) et les
   * POST ouvrir-inscriptions / cloturer-inscriptions / demarrer-tournoi font évoluer `etape` selon la même
   * table de transitions que le backend (409 sinon).
   */
  organisateur?: boolean;
  /**
   * Candidatures renvoyées par GET /inscription/candidatures (organisateur) et
   * dossiers associés (GET/PATCH /inscription/dossier/candidature/:id/...).
   * PATCH candidatures/:id/valider-dossier fait passer DOSSIER_EN_COURS →
   * DOSSIER_COMPLET, comme le backend.
   */
  candidatures?: MockCandidature[];
  dossiers?: Record<number, MockDossier>;
  /**
   * Simule un responsable d'équipe authentifié : GET /inscription/auth/me renvoie le
   * rôle RESPONSABLE_EQUIPE, GET /inscription/edition/courante une édition complète,
   * et les routes equipes / candidatures tiennent un état en mémoire (création
   * d'équipe, dépôt de candidature). Toute autre route /inscription/* répond 404.
   */
  responsable?: boolean;
  /** Référentiel renvoyé par GET /inscription/equipes (modes responsable et organisateur). */
  equipes?: MockEquipeRef[];
  /**
   * Tirage des poules (mode organisateur, édition 1) : graphe de GET /format-graphe/1,
   * candidates de GET /format-graphe/1/equipes-candidates et proposition renvoyée par
   * POST /format-graphe/1/affectations/proposition. PUT /format-graphe/1/affectations
   * et PUT /format-graphe/1/places/:id/equipe mettent le graphe à jour (409 si la
   * formule est figée, comme le backend).
   */
  tirage?: MockTirage;
  /**
   * Garde-fou de saison et assistant « Préparer la nouvelle saison » (édition 1,
   * spec planning-confirmation-garde-fou-changement-saison) : état en mémoire qui
   * suit le cycle DUMP_OK → PURGEE → EQUIPES_SYNCHRONISEES → TERMINEE, avec les
   * mêmes refus 409 structurés que le backend. Au départ, TA_MATCHS contient la
   * saison 2026 (78 matchs hors plage) : POST /planning/1/confirmer répond 409.
   */
  saison?: boolean;
  /**
   * Simulation de planning (spec planning-violations-3, S14) : champs fusionnés
   * dans la réponse de POST /planning/1/simuler (violations, violationsDetail,
   * matchs…). Sans `saison`, la route est servie seule ; sans cette option, le
   * comportement est inchangé.
   */
  simulation?: Partial<SimulationResult>;
  /**
   * Ajustements depuis l'écran (spec planning-violations-4, J15) :
   * PATCH /planning/1/simulation/:id/(matchs/:num|activites/:creneauId/:ref)
   * mémorise la simulation courante comme précédente et renvoie la courante
   * fusionnée avec `apres` (le mock ne revérifie pas) ;
   * POST …/annuler-ajustement restaure la précédente, ou répond 409. Un id
   * inconnu répond 404. Appels journalisés dans `patches` et `posts`.
   */
  ajustement?: { apres: Partial<SimulationResult> };
  /**
   * Suggestions de correction (spec planning-violations-5, K14) :
   * GET /planning/1/simulation/:id/violations/:violationId/suggestions renvoie
   * la liste associée à l'id décodé, `[]` pour un id absent. « Appliquer » passe
   * par les PATCH de l'option `ajustement`. Appels journalisés dans `gets`.
   */
  suggestions?: Record<string, SuggestionCorrection[]>;
  /**
   * Replacement des activités d'une équipe (spec planning-violations-5, K14) :
   * POST /planning/1/simulation/:id/equipes/:ref/replacer-activites?jour=N.
   * Appliqué : mémorise la simulation courante comme précédente (même
   * `annuler-ajustement` que la feature 4) et renvoie la courante fusionnée
   * avec `apres`. Non appliqué : simulation inchangée. Journalisé dans `posts`.
   */
  replacement?:
    | { applique: true; apres: Partial<SimulationResult>; message: string }
    | { applique: false; message: string };
  /**
   * Grille de créneaux d'activité (spec planning-generation-grille-creneaux-activite,
   * édition 1) : jours, catalogue et créneaux servis par les GET /parametres-sportifs/1/*,
   * et routes POST …/creneaux-activite/grille(/apercu) avec le même calcul que le
   * backend (G1), les avertissements G5, le mode « remplacer » (LIBRE seulement)
   * et le verrou de formule figée (409).
   */
  grille?: MockGrille;
  /**
   * Page Tournoi 5v5 pilotée par la formule (spec tournoi-5v5-selon-formule-sportive) :
   * GET /tournoi/structure renvoie `structure`, GET /tournoi/classements-groupes
   * `classementsGroupes` (défaut []), GET /tournoi/creneaux-activite `creneauxActivite`
   * (défaut [], filtre `equipeId` appliqué ; spec ux-accueil-blocs-selon-formule). GET /matches,
   * /matches/momentum et /matches/:id servent `matches` (filtres `competition` et
   * `teamId` appliqués comme le back). Sans cette option : comportement inchangé.
   */
  tournoi5v5?: {
    structure: unknown;
    matches: Match[];
    classementsGroupes?: unknown[];
    creneauxActivite?: Array<{ equipeId: number | null } & Record<string, unknown>>;
  };
};

export type MockGrille = {
  jours: Array<{ id: number; editionId: number; numeroJour: number; date: string; heureDebut: string; heureFin: string; typeJournee: string }>;
  activites: Array<{ id: number; editionId: number; label: string; dureeParEquipeMin: number; capaciteParallele: number }>;
  creneaux: Array<{
    id: number;
    editionId: number;
    activiteId: number;
    date: string;
    heureDebut: string;
    dureeMin: number;
    equipeId: number | null;
    equipeLabel: string | null;
    statut: "LIBRE" | "CONFIRME";
  }>;
};

export type MockTirage = {
  graphe: MockGraphe;
  candidates: Array<{ equipeRefId: number; nom: string; [cle: string]: unknown }>;
  proposition?: unknown;
  /**
   * Jours de l'édition servis par GET /parametres-sportifs/1/jours (si l'option
   * `grille` est absente), pour le panneau « Jours des phases » du constructeur
   * (spec planning-phase-sur-plusieurs-jours). Les routes POST, PATCH et DELETE
   * /format-graphe/1/phases/:id/jours… tiennent `graphe.phases[].joursIds` et
   * `jours` à jour (409 si la formule est figée).
   */
  jours?: Array<{ id: number; editionId: number; numeroJour: number; date: string; heureDebut: string; heureFin: string; typeJournee: string }>;
};

type MockPhaseJour = { editionJourId: number; nbTours: number | null };
type MockPhase = { id: number; joursIds?: number[]; jours?: MockPhaseJour[]; [cle: string]: unknown };

type MockPlace = {
  id: number;
  origine: string;
  equipeRefId?: number | null;
  equipeLibelle?: string | null;
  equipeNom?: string | null;
  [cle: string]: unknown;
};
type MockGraphe = { groupes: Array<{ places: MockPlace[]; [cle: string]: unknown }>; [cle: string]: unknown };

export type MockEquipeRef = {
  id: number;
  nom: string;
  nomComplet?: string | null;
  logoUrl?: string | null;
  /** Par défaut : true. */
  active?: boolean;
  /** Inscriptions qui référencent l'équipe (route organisateur) ; au-dessus de zéro, nom court verrouillé. */
  nbCandidatures?: number;
};

export type MockCandidature = {
  id: number;
  equipeNom: string;
  statut: string;
  utilisateurEmail: string;
  utilisateurDisplayName?: string | null;
  createdAt: string;
  /** Nom complet du club, en lecture, dans la liste de l'organisateur. */
  equipeNomComplet?: string | null;
};

export type MockJoueur = {
  id: number;
  nom: string;
  prenom: string;
  numero: number;
  poste: string;
  anneeNaissance: number | null;
};

export type MockDossier = {
  joueurs: MockJoueur[];
  coachs: Array<{ id: number; nom: string; prenom: string; presenceRepas: boolean }>;
  droitsImageAcceptes: boolean;
};

export type MockBackHandle = ServerHandle & {
  /** Étape courante de l'édition simulée (mutable via les endpoints POST). */
  getEtape: () => string | null;
  /** Journal des appels POST reçus (méthode + chemin + en-tête Authorization). */
  posts: Array<{ url: string; authorization: string | undefined }>;
  /** Journal des appels PATCH reçus (chemin + corps JSON). */
  patches: Array<{ url: string; body: unknown }>;
  /** Journal des GET de suggestions de correction (chemin complet). */
  gets: Array<{ url: string }>;
  /** Journal des appels PUT reçus (chemin + corps JSON + statut renvoyé). */
  puts: Array<{ url: string; body: unknown; status: number }>;
  getCandidatures: () => MockCandidature[];
  /** Corps JSON des POST du mode responsable, dans l'ordre (chemin + corps + statut renvoyé). */
  postBodies: Array<{ url: string; body: unknown; status: number }>;
  getEquipes: () => MockEquipeRef[];
  /** Drapeau affichagePlanningPublic de l'édition simulée (spec cloture-2). */
  getPlanningPublie: () => boolean;
  /** Statut de la bascule de saison simulée (null : aucune). */
  getStatutBascule: () => string | null;
  /** Créneaux d'activité de l'option `grille` (état courant). */
  getCreneaux: () => MockGrille["creneaux"];
};

function lireCorps(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data ? JSON.parse(data) : undefined));
  });
}

// Miroir de back/src/inscription/domain/edition-transitions.ts.
const TRANSITIONS: Record<string, string[]> = {
  CREEE: ["INSCRIPTIONS_OUVERTES"],
  CREATION_NOUVEAU_TOURNOI: ["INSCRIPTIONS_OUVERTES"],
  INSCRIPTIONS_OUVERTES: ["CLOTUREE", "CREEE", "CREATION_NOUVEAU_TOURNOI"],
  CLOTUREE: ["INSCRIPTIONS_OUVERTES", "TOURNOI_DEMARRE"],
  TOURNOI_DEMARRE: [],
};

// Miroir de back/src/inscription/domain/edition-regles.ts.
const ETAPES_PARAMETRES_INSCRIPTION_MODIFIABLES = ["CREEE", "CREATION_NOUVEAU_TOURNOI"];
const ETAPES_FORMULE_SPORTIVE_MODIFIABLE = ["CREEE", "CREATION_NOUVEAU_TOURNOI", "INSCRIPTIONS_OUVERTES", "CLOTUREE"];
const MESSAGE_INSCRIPTION_FIGEE =
  "Les paramètres d'inscription ne sont plus modifiables une fois les inscriptions ouvertes. Revenez en Préparation depuis l'accueil admin pour les changer.";
const MESSAGE_FORMULE_FIGEE =
  "La formule sportive n'est plus modifiable une fois le planning publié ou le tournoi lancé.";
const MESSAGE_PLANNING_PUBLIE = "Dépubliez d'abord le planning.";
const MESSAGE_PLANNING_NON_PUBLIE = "Publiez d'abord le planning.";
const MESSAGE_RETOUR_AVEC_CANDIDATURES =
  "Des équipes ont déjà candidaté sur ces paramètres : ils ne peuvent plus être modifiés.";

// Miroir de back/src/inscription/domain/equipe-referentiel-noms.ts.
const MESSAGE_NOM_SANS_EMOJI = "Le nom ne doit pas contenir d'emoji";
const MESSAGE_NOM_OBLIGATOIRE = "Le nom est obligatoire";
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u;
const normaliserEspaces = (valeur: string) => valeur.replace(/\s+/g, " ").trim();
function normaliserNomComplet(nom: string, nomComplet: string | null | undefined): string | null {
  const valeur = normaliserEspaces(nomComplet ?? "");
  if (!valeur || valeur.toLowerCase() === nom.toLowerCase()) return null;
  return valeur;
}
// Miroir de back/src/inscription/application/equipe/create-equipe-referentiel.usecase.ts.
const MESSAGE_EQUIPE_EXISTE = "Cette équipe existe déjà";
const MESSAGE_NOM_COURT_VERROUILLE =
  "Le nom court ne peut plus être modifié : une candidature fait référence à cette équipe";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export async function startMockBack(
  port = 4000,
  options: MockBackOptions = {},
): Promise<MockBackHandle> {
  let editionEtape = options.editionEtape ?? null;
  let planningPublie = options.planningPublie ?? false;
  // Miroir de formuleSportiveModifiable(etape, affichagePlanningPublic) (G3).
  const formuleModifiableCourante = () => formuleModifiable();
  const formuleModifiable = () =>
    !!editionEtape &&
    ETAPES_FORMULE_SPORTIVE_MODIFIABLE.includes(editionEtape) &&
    !(editionEtape === "CLOTUREE" && planningPublie);
  const posts: MockBackHandle["posts"] = [];
  const patches: MockBackHandle["patches"] = [];
  const gets: MockBackHandle["gets"] = [];
  const puts: MockBackHandle["puts"] = [];
  let parametresSportifs: Record<string, unknown> = {
    editionId: 1,
    dureeSurfacageMin: 20,
    dureeMatchPouleMin: 27,
    dureeMatchFinalMin: 33,
    dureeInterMatchMin: null,
    delaiMinActivite: null,
    nbPatinoires: 2,
    nbPoules: 4,
    nbEquipesParPoule: 4,
    nbEquipesQualifieesParPoule: null,
    formatPhaseFinale: null,
    reglesTieBreak: null,
    nbPlacesMax: 16,
    surfacageTousLesNMatchs: null,
    surfacageAvantFinale: false,
    delaiClotureClassementMin: null,
  };
  const candidatures = (options.candidatures ?? []).map((c) => ({ ...c }));
  const postBodies: MockBackHandle["postBodies"] = [];
  const equipes: MockEquipeRef[] = (options.equipes ?? []).map((e) => ({ ...e }));
  let maCandidature: Record<string, unknown> | null = null;
  const tirage = options.tirage ? structuredClone(options.tirage) : null;
  const grille = options.grille ? structuredClone(options.grille) : null;
  const saisonEtat: { bascule: any; matchs2026: number; matchs2027: number; taEquipes: number } = {
    bascule: null,
    matchs2026: 78,
    matchs2027: 0,
    taEquipes: 16,
  };
  /** Simulation servie en dernier, et celle d'avant le dernier ajustement (J15). */
  let simulationCourante: SimulationResult | null = null;
  let simulationPrecedente: SimulationResult | null = null;
  /**
   * Réponse de POST /planning/1/simuler, avec `options.simulation` fusionné
   * (S14). Devient la simulation courante ; l'état annulable est effacé.
   */
  let nbSimulations = 0;
  const simulationMock = (): SimulationResult => {
    nbSimulations += 1;
    const brute = simulationMockBrute();
    // Comme le back (randomUUID), chaque simulation a un nouvel id ; la
    // première garde l'id fourni, pour que les specs puissent le viser.
    simulationCourante = nbSimulations === 1 ? brute : { ...brute, id: `${brute.id}-${nbSimulations}` };
    simulationPrecedente = null;
    return simulationCourante;
  };
  const simulationMockBrute = (): SimulationResult => {
    const synchronisees = saisonEtat.taEquipes === 12;
    return {
      id: "sim-2027",
      editionId: 1,
      generatedAt: "2026-11-22T10:07:00.000Z",
      score: { penalty: 0, slack: 0 },
      violations: [],
      equipes: Array.from({ length: 12 }, (_, i) => ({
        ref: synchronisees ? `real:${i + 1}` : `ref:${i + 1}`,
        nom: `Équipe 2027 n°${i + 1}`,
        fictive: false,
        equipeId: synchronisees ? i + 1 : null,
      })),
      matches: [],
      activites: [],
      mode: { parametresParDefautUtilises: [], effectifComplete: true, nbNonSynchronisees: synchronisees ? 0 : 12 },
      surfacages: [],
      ...structuredClone(options.simulation ?? {}),
    };
  };
  /** Réponse de GET /inscription/editions/1/cloture (miroir de evaluerCloture, spec cloture-2). */
  const etatCloture = () => {
    const rang = ["DUMP_OK", "PURGEE", "EQUIPES_SYNCHRONISEES", "TERMINEE"].indexOf(
      saisonEtat.bascule?.statut ?? "",
    );
    const parDefaut = (seuil: number) => (options.saison ? rang >= seuil : true);
    const faites = {
      FORMULE_POULES: options.cloture?.FORMULE_POULES ?? true,
      SAISON_ARCHIVEE: options.cloture?.SAISON_ARCHIVEE ?? parDefaut(1),
      EQUIPES_JOUEURS_SITE: options.cloture?.EQUIPES_JOUEURS_SITE ?? parDefaut(2),
      PLANNING_CONFIRME: options.cloture?.PLANNING_CONFIRME ?? parDefaut(3),
    };
    const libelles: Record<string, string> = {
      FORMULE_POULES: "Formule sportive et poules",
      SAISON_ARCHIVEE: "Saison précédente archivée",
      EQUIPES_JOUEURS_SITE: "Équipes et joueurs du site",
      PLANNING_CONFIRME: "Planning confirmé",
    };
    const manquantes = Object.entries(faites)
      .filter(([, fait]) => !fait)
      .map(([cle]) => cle);
    const cloturee = editionEtape === "CLOTUREE";
    const publiable = cloturee && manquantes.length === 0;
    const statuts = candidatures.map((c) => c.statut);
    const retenues = statuts.filter((st) => ["VALIDEE", "DOSSIER_EN_COURS", "DOSSIER_COMPLET"].includes(st)).length;
    const ligne = (cle: string, fait: boolean, details: Record<string, unknown> = {}, motifBlocage: string | null = null) => ({
      cle,
      fait,
      avertissement: false,
      details,
      motifBlocage,
    });
    return {
      editionId: 1,
      etape: editionEtape,
      affichagePlanningPublic: planningPublie,
      publiable,
      manquantes,
      lignes: [
        ligne("EQUIPES_INSCRITES", true, {
          retenues,
          nbPlacesMax: 16,
          dossiersComplets: statuts.filter((st) => st === "DOSSIER_COMPLET").length,
          paiementsAttendus: statuts.filter((st) => st === "PAIEMENT_ATTENDU").length,
        }),
        ligne("FORMULE_POULES", faites.FORMULE_POULES, {
          parametresSportifsRemplis: true,
          avecGraphe: true,
          places: 12,
          affectees: 12,
          fictives: 0,
        }),
        ligne("SAISON_ARCHIVEE", faites.SAISON_ARCHIVEE),
        ligne("EQUIPES_JOUEURS_SITE", faites.EQUIPES_JOUEURS_SITE, {
          nbEquipes: 12,
          nbJoueurs: 180,
          synchroLe: "2026-11-22T10:05:00.000Z",
        }),
        ligne("PLANNING_CONFIRME", faites.PLANNING_CONFIRME, {
          nbMatchs: 30,
          confirmeLe: "2026-11-22T10:08:00.000Z",
          forcageEquipesFictives: false,
          du: "2027-05-15",
          au: "2027-05-17",
        }),
        ligne(
          "PLANNING_PUBLIE",
          planningPublie,
          {},
          planningPublie || publiable
            ? null
            : !cloturee
              ? "Les inscriptions ne sont pas clôturées."
              : `À faire d'abord : ${manquantes.map((k) => libelles[k]).join(", ")}.`,
        ),
      ],
    };
  };
  const nomCandidate = (id: number) => tirage?.candidates.find((c) => c.equipeRefId === id)?.nom ?? null;
  const placesGraphe = () => tirage?.graphe.groupes.flatMap((g) => g.places) ?? [];
  function affecterPlace(place: MockPlace, corps: { equipeRefId?: number | null; equipeLibelle?: string | null }) {
    place.equipeRefId = corps.equipeRefId ?? null;
    place.equipeLibelle = corps.equipeRefId != null ? null : (corps.equipeLibelle?.trim() || null);
    place.equipeNom = place.equipeRefId != null ? nomCandidate(place.equipeRefId) : place.equipeLibelle;
  }
  function candidatesAJour() {
    const placeParRef = new Map(
      placesGraphe()
        .filter((p) => p.equipeRefId != null)
        .map((p) => [p.equipeRefId as number, p.id]),
    );
    return (tirage?.candidates ?? []).map((c) => ({
      ...c,
      placeId: placeParRef.get(c.equipeRefId) ?? null,
      retenue: Boolean(c.retenue) || placeParRef.has(c.equipeRefId),
    }));
  }
  const dossiers = structuredClone(options.dossiers ?? {});
  const presentationGroupes = options.presentationGroupes ?? [];
  const matches: Match[] = [
    {
      id: "1",
      date: new Date().toISOString(),
      teamA: "Mock A",
      teamB: "Mock B",
      status: "ongoing",
      scoreA: 0,
      scoreB: 0,
    },
  ];

  const server = http.createServer(async (req, res) => {
    // Pas de keep-alive : chaque test relance un faux back sur le même port, et un
    // client (undici, Node 20) réutiliserait sinon un socket du serveur précédent.
    res.shouldKeepAlive = false;
    // CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (options.teams && req.url === "/equipes" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json");
      res.writeHead(200);
      res.end(JSON.stringify(options.teams));
      return;
    }

    if (options.challenge && req.url?.startsWith("/challenge/") && req.method === "GET") {
      const chemin = req.url.split("?")[0];
      const json = (status: number, body: unknown) => {
        res.setHeader("Content-Type", "application/json");
        res.writeHead(status);
        res.end(JSON.stringify(body));
      };
      const equipe = /^\/challenge\/equipes\/([^/]+)$/.exec(chemin);
      if (equipe) {
        const corps = options.challenge.equipes?.[decodeURIComponent(equipe[1]).toLowerCase()];
        return corps ? json(200, corps) : json(404, { message: "Not found" });
      }
      if (chemin === "/challenge/all") return json(200, options.challenge.all ?? { jour1: [], jour3: [], autres: [] });
      if (chemin === "/challenge/j1/momentum" || chemin === "/challenge/classement-global") return json(200, []);
      if (chemin === "/challenge/vitesse/j2") return json(200, options.challenge.vitesse ?? { slots: {} });
      if (chemin === "/challenge/gardien/j2") return json(200, options.challenge.gardien ?? { slots: {} });
      if (chemin === "/challenge/gardien/mitraillette") {
        return json(
          200,
          options.challenge.mitraillette ?? { disponible: false, penaliteButS: null, scheduledAt: null, passes: 0, total: 0, classement: [] },
        );
      }
      return json(404, { message: "Not found" });
    }

    if (options.tournoi5v5 && req.method === "GET" && req.url) {
      const t5 = options.tournoi5v5;
      const url = new URL(req.url, "http://mock");
      const json = (status: number, body: unknown) => {
        res.setHeader("Content-Type", "application/json");
        res.writeHead(status);
        res.end(JSON.stringify(body));
      };
      const filtrer = () => {
        const competition = url.searchParams.get("competition");
        const teamId = url.searchParams.get("teamId")?.trim().toLowerCase();
        return t5.matches.filter(
          (m) =>
            (!competition || (m.competitionType ?? "5v5") === competition) &&
            (!teamId || m.teamA.toLowerCase() === teamId || m.teamB.toLowerCase() === teamId),
        );
      };
      if (url.pathname === "/tournoi/structure") return json(200, t5.structure);
      if (url.pathname === "/tournoi/classements-groupes") return json(200, t5.classementsGroupes ?? []);
      if (url.pathname === "/tournoi/creneaux-activite") {
        const equipeId = url.searchParams.get("equipeId");
        const creneaux = t5.creneauxActivite ?? [];
        return json(200, equipeId ? creneaux.filter((c) => String(c.equipeId) === equipeId) : creneaux);
      }
      if (url.pathname === "/matches" || url.pathname === "/matches/momentum") return json(200, filtrer());
      const unMatch = /^\/matches\/([^/]+)$/.exec(url.pathname);
      if (unMatch && unMatch[1] !== "stream") {
        const m = t5.matches.find((x) => x.id === decodeURIComponent(unMatch[1]));
        return m ? json(200, m) : json(404, { message: "Not found" });
      }
    }

    if (req.url === "/matches" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json");
      res.writeHead(200);
      res.end(JSON.stringify(matches));
      return;
    }

    if (req.url === "/matches/stream" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        Connection: "keep-alive",
        "Cache-Control": "no-cache",
      });

      const send = (data: unknown) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      // Avec `tournoi5v5`, le flux sert les mêmes matchs que GET /matches, sans le
      // match « Mock A – Mock B » en cours qui fausserait l'état du tournoi
      // (spec ux-accueil-blocs-selon-formule : bandeau et blocs dépendent de l'état réel).
      const t5 = options.tournoi5v5;
      setTimeout(() => {
        send({
          type: "matches",
          matches: t5 ? t5.matches : matches,
          diff: { changed: true, added: t5 ? t5.matches.map((m) => m.id) : ["1"], updated: [], removed: [] },
          timestamp: Date.now(),
        });
      }, 50);

      // but après 1s
      if (!t5) setTimeout(() => {
        matches[0] = { ...matches[0], scoreA: 1, scoreB: 0 };
        send({
          type: "matches",
          matches,
          diff: { changed: true, added: [], updated: ["1"], removed: [] },
          timestamp: Date.now(),
        });
      }, 1000);

      // keep-alive ping
      const ping = setInterval(() => send({ type: "ping", timestamp: Date.now() }), 25000);

      req.on("close", () => {
        clearInterval(ping);
      });
      return;
    }

    if (req.url === "/inscription/edition/courante" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json");
      if (!editionEtape) {
        res.writeHead(404);
        res.end(JSON.stringify({ message: "Not found" }));
        return;
      }
      res.writeHead(200);
      res.end(
        JSON.stringify(
          options.organisateur || options.responsable
            ? {
                id: 1,
                nom: "RCHC U11 2026",
                categorie: "U11",
                annee: 2026,
                etape: editionEtape,
                dateDebut: "2026-05-23T00:00:00.000Z",
                dateFinDebut: "2026-05-24T23:59:59.000Z",
                fraisInscription: 120,
                prixRepas: 12,
                nbPlacesMax: 16,
                hasImageRib: false,
                affichagePlanningPublic: false,
                anneesAge: [2015, 2016],
                ...options.edition,
                affichagePlanningPublic: planningPublie,
              }
            : { id: 1, ...options.edition, etape: editionEtape, affichagePlanningPublic: planningPublie },
        ),
      );
      return;
    }

    if (options.responsable && req.url?.startsWith("/inscription/")) {
      res.setHeader("Content-Type", "application/json");
      const repondre = (status: number, corps: unknown) => {
        res.writeHead(status);
        res.end(JSON.stringify(corps));
      };

      if (req.url === "/inscription/auth/me" && req.method === "GET") {
        repondre(200, { id: 2, pseudo: "resp", role: "RESPONSABLE_EQUIPE" });
        return;
      }

      // Route publique : liste blanche du contrôleur, sans information de candidature.
      if (req.url === "/inscription/equipes" && req.method === "GET") {
        repondre(
          200,
          equipes
            .filter((e) => e.active !== false)
            .map((e) => ({
              id: e.id,
              nom: e.nom,
              nomComplet: e.nomComplet ?? null,
              logoUrl: e.logoUrl ?? null,
              active: true,
            })),
        );
        return;
      }

      if (req.url === "/inscription/equipes" && req.method === "POST") {
        const url = req.url;
        const body = ((await lireCorps(req)) ?? {}) as { nom?: unknown; nomComplet?: unknown };
        const refuser = (status: number, message: string) => {
          postBodies.push({ url, body, status });
          repondre(status, { message });
        };
        const nom = normaliserEspaces(typeof body.nom === "string" ? body.nom : "");
        const nomCompletBrut = typeof body.nomComplet === "string" ? body.nomComplet : null;
        if (!nom) return refuser(400, MESSAGE_NOM_OBLIGATOIRE);
        if (EMOJI.test(nom) || EMOJI.test(nomCompletBrut ?? "")) {
          return refuser(400, MESSAGE_NOM_SANS_EMOJI);
        }
        // L'index unique compare sans tenir compte de la casse (collation de la base).
        if (equipes.some((e) => e.nom.toLowerCase() === nom.toLowerCase())) {
          return refuser(409, MESSAGE_EQUIPE_EXISTE);
        }
        const equipe = {
          id: Math.max(0, ...equipes.map((e) => e.id)) + 1,
          nom,
          nomComplet: normaliserNomComplet(nom, nomCompletBrut),
          logoUrl: null,
          active: true,
        };
        equipes.push(equipe);
        postBodies.push({ url, body, status: 201 });
        repondre(201, equipe);
        return;
      }

      if (req.url === "/inscription/candidatures/ma-candidature" && req.method === "GET") {
        if (maCandidature) repondre(200, maCandidature);
        else repondre(404, { message: "Not found" });
        return;
      }

      if (req.url === "/inscription/candidatures" && req.method === "POST") {
        const url = req.url;
        const body = ((await lireCorps(req)) ?? {}) as { equipeRefId?: unknown };
        const equipe = equipes.find((e) => e.id === body.equipeRefId && e.active !== false);
        if (!equipe) {
          postBodies.push({ url, body, status: 404 });
          repondre(404, { message: "Équipe non trouvée" });
          return;
        }
        // Le back recopie le nom COURT dans l'inscription, jamais le nom complet.
        const candidature = {
          id: 1,
          equipeNom: equipe.nom,
          statut: "CANDIDATE",
          createdAt: "2026-04-01T10:00:00.000Z",
        };
        maCandidature = {
          ...candidature,
          equipeLogoUrl: equipe.logoUrl ?? null,
          nbJoueurs: 0,
          fraisInscriptionPaye: false,
          repasPaiementRecu: false,
        };
        postBodies.push({ url, body, status: 201 });
        repondre(201, candidature);
        return;
      }

      // 404 et non 500 : le front rejoue les 5xx.
      repondre(404, { message: "Not found" });
      return;
    }

    if (options.organisateur) {
      res.setHeader("Content-Type", "application/json");

      if (req.url === "/inscription/auth/me" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify({ id: 1, pseudo: "orga", role: "ORGANISATEUR" }));
        return;
      }

      if (req.url === "/inscription/equipes" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify(equipes));
        return;
      }

      // Écran de gestion des équipes : mêmes règles que le back
      // (UpdateEquipeReferentielUseCase), état tenu en mémoire.
      const equipeVue = (e: MockEquipeRef) => ({
        id: e.id,
        nom: e.nom,
        nomComplet: e.nomComplet ?? null,
        logoUrl: e.logoUrl ?? null,
        active: e.active !== false,
        nbCandidatures: e.nbCandidatures ?? 0,
      });

      if (req.url === "/inscription/equipes/toutes" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify(equipes.map(equipeVue)));
        return;
      }

      const routeEquipe = /^\/inscription\/equipes\/(\d+)(\/activer|\/desactiver)?$/.exec(
        req.url ?? "",
      );
      if (routeEquipe && req.method === "PATCH") {
        const repondreEquipe = (status: number, corps: unknown) => {
          res.writeHead(status);
          res.end(JSON.stringify(corps));
        };
        const equipe = equipes.find((e) => e.id === Number(routeEquipe[1]));
        if (!equipe) return repondreEquipe(404, { message: "Équipe référentiel introuvable" });

        if (routeEquipe[2]) {
          equipe.active = routeEquipe[2] === "/activer";
          return repondreEquipe(200, equipeVue(equipe));
        }

        const body = ((await lireCorps(req)) ?? {}) as { nom?: unknown; nomComplet?: unknown };
        const nom = typeof body.nom === "string" ? normaliserEspaces(body.nom) : equipe.nom;
        const nomCompletBrut =
          body.nomComplet === undefined
            ? (equipe.nomComplet ?? null)
            : typeof body.nomComplet === "string"
              ? body.nomComplet
              : null;
        if (!nom) return repondreEquipe(400, { message: MESSAGE_NOM_OBLIGATOIRE });
        if (EMOJI.test(nom) || EMOJI.test(nomCompletBrut ?? "")) {
          return repondreEquipe(400, { message: MESSAGE_NOM_SANS_EMOJI });
        }
        if (nom !== equipe.nom) {
          if ((equipe.nbCandidatures ?? 0) > 0) {
            return repondreEquipe(409, { message: MESSAGE_NOM_COURT_VERROUILLE });
          }
          if (equipes.some((e) => e.id !== equipe.id && e.nom.toLowerCase() === nom.toLowerCase())) {
            return repondreEquipe(409, { message: MESSAGE_EQUIPE_EXISTE });
          }
        }
        equipe.nom = nom;
        equipe.nomComplet = normaliserNomComplet(nom, nomCompletBrut);
        return repondreEquipe(200, equipeVue(equipe));
      }

      if (req.url === "/inscription/candidatures" && req.method === "GET") {
        res.writeHead(200);
        res.end(
          JSON.stringify(
            candidatures.map((c) => ({
              equipeLogoUrl: null,
              utilisateurDisplayName: null,
              commentaireOrganisateur: null,
              fraisInscriptionPaye: true,
              repasPaiementRecu: false,
              ...c,
            })),
          ),
        );
        return;
      }

      const dossierGet = req.url?.match(/^\/inscription\/dossier\/candidature\/(\d+)$/);
      if (dossierGet && req.method === "GET") {
        const id = Number(dossierGet[1]);
        const c = candidatures.find((x) => x.id === id);
        const d = dossiers[id];
        res.writeHead(c ? 200 : 404);
        res.end(
          JSON.stringify({
            dossier: d
              ? { id, inscriptionId: id, droitsImageAcceptes: d.droitsImageAcceptes, droitsImageHorodatage: null }
              : null,
            joueurs: (d?.joueurs ?? []).map((j) => ({ dossierId: id, licenceFFH: null, particularitesAlim: null, ...j })),
            coachs: (d?.coachs ?? []).map((co) => ({ dossierId: id, ...co })),
            statutInscription: c?.statut,
          }),
        );
        return;
      }

      const joueurPatch = req.url?.match(/^\/inscription\/dossier\/candidature\/(\d+)\/joueurs\/(\d+)$/);
      if (joueurPatch && req.method === "PATCH") {
        const body = (await lireCorps(req)) as Partial<MockJoueur>;
        patches.push({ url: req.url!, body });
        const joueur = dossiers[Number(joueurPatch[1])]?.joueurs.find((j) => j.id === Number(joueurPatch[2]));
        if (!joueur) {
          res.writeHead(404);
          res.end(JSON.stringify({ message: "Joueur non trouvé" }));
          return;
        }
        Object.assign(joueur, body);
        res.writeHead(200);
        res.end(JSON.stringify(joueur));
        return;
      }

      const statutTriage = req.url?.match(/^\/inscription\/candidatures\/(\d+)\/statut-triage$/);
      if (statutTriage && req.method === "PATCH") {
        const body = (await lireCorps(req)) as { statut: string };
        patches.push({ url: req.url!, body });
        const c = candidatures.find((x) => x.id === Number(statutTriage[1]));
        if (!c) {
          res.writeHead(404);
          res.end(JSON.stringify({ message: "Candidature non trouvée" }));
          return;
        }
        c.statut = body.statut;
        res.writeHead(200);
        res.end(JSON.stringify({ id: c.id, statut: c.statut }));
        return;
      }

      const validerDossier = req.url?.match(/^\/inscription\/candidatures\/(\d+)\/valider-dossier$/);
      if (validerDossier && req.method === "PATCH") {
        patches.push({ url: req.url!, body: undefined });
        const c = candidatures.find((x) => x.id === Number(validerDossier[1]));
        if (!c || c.statut !== "DOSSIER_EN_COURS") {
          res.writeHead(400);
          res.end(JSON.stringify({ message: "Seul un dossier en cours peut être validé" }));
          return;
        }
        c.statut = "DOSSIER_COMPLET";
        res.writeHead(200);
        res.end(JSON.stringify({ id: c.id, statut: c.statut }));
        return;
      }

      // ─── Simulation mockée sans garde-fou de saison (S14) ───────────────────
      if (
        options.simulation &&
        !options.saison &&
        req.url?.split("?")[0] === "/planning/1/simuler" &&
        req.method === "POST"
      ) {
        res.writeHead(201);
        res.end(JSON.stringify(simulationMock()));
        return;
      }

      // ─── Suggestions de correction et replacement (planning-violations-5, K14) ──
      if (
        (options.suggestions || options.replacement) &&
        req.url?.startsWith("/planning/1/simulation/")
      ) {
        const chemin = req.url.split("?")[0];
        const repondre = (status: number, body: unknown) => {
          res.writeHead(status);
          res.end(JSON.stringify(body));
        };
        const introuvable = () =>
          repondre(404, {
            statusCode: 404,
            message: "Simulation introuvable ou remplacée par une simulation plus récente",
          });

        const suggestions = chemin.match(
          /^\/planning\/1\/simulation\/([^/]+)\/violations\/([^/]+)\/suggestions$/,
        );
        if (options.suggestions && suggestions && req.method === "GET") {
          gets.push({ url: req.url });
          if (!simulationCourante || simulationCourante.id !== decodeURIComponent(suggestions[1])) {
            return introuvable();
          }
          return repondre(200, options.suggestions[decodeURIComponent(suggestions[2])] ?? []);
        }

        const replacer = chemin.match(
          /^\/planning\/1\/simulation\/([^/]+)\/equipes\/([^/]+)\/replacer-activites$/,
        );
        if (options.replacement && replacer && req.method === "POST") {
          posts.push({ url: req.url, authorization: req.headers.authorization });
          if (!simulationCourante || simulationCourante.id !== decodeURIComponent(replacer[1])) {
            return introuvable();
          }
          const r = options.replacement;
          if (!r.applique) {
            return repondre(200, { applique: false, message: r.message, simulation: simulationCourante });
          }
          simulationPrecedente = simulationCourante;
          simulationCourante = { ...simulationCourante, ...structuredClone(r.apres) };
          return repondre(200, { applique: true, message: r.message, simulation: simulationCourante });
        }
      }

      // ─── Ajustements depuis l'écran et annulation (planning-violations-4, J15) ──
      // L'annulation sert aussi au replacement (feature 5, K14).
      if (
        (options.ajustement || options.replacement) &&
        req.url?.startsWith("/planning/1/simulation/")
      ) {
        const chemin = req.url.split("?")[0];
        const repondre = (status: number, body: unknown) => {
          res.writeHead(status);
          res.end(JSON.stringify(body));
        };
        const patch = chemin.match(/^\/planning\/1\/simulation\/([^/]+)\/(?:matchs\/\d+|activites\/\d+\/[^/]+)$/);
        if (options.ajustement && patch && req.method === "PATCH") {
          patches.push({ url: req.url, body: await lireCorps(req) });
          if (!simulationCourante || simulationCourante.id !== decodeURIComponent(patch[1])) {
            return repondre(404, { statusCode: 404, message: "Simulation introuvable ou remplacée par une simulation plus récente" });
          }
          simulationPrecedente = simulationCourante;
          simulationCourante = { ...simulationCourante, ...structuredClone(options.ajustement.apres) };
          return repondre(200, simulationCourante);
        }
        const annuler = chemin.match(/^\/planning\/1\/simulation\/([^/]+)\/annuler-ajustement$/);
        if (annuler && req.method === "POST") {
          posts.push({ url: chemin, authorization: req.headers.authorization });
          if (!simulationCourante || simulationCourante.id !== decodeURIComponent(annuler[1])) {
            return repondre(404, { statusCode: 404, message: "Simulation introuvable ou remplacée par une simulation plus récente" });
          }
          if (!simulationPrecedente) {
            return repondre(409, { statusCode: 409, message: "Aucun ajustement à annuler" });
          }
          simulationCourante = simulationPrecedente;
          simulationPrecedente = null;
          return repondre(200, simulationCourante);
        }
      }

      // ─── Garde-fou de saison / bascule TA_* (édition 1) ─────────────────────
      if (options.saison && req.url?.startsWith("/planning/1/")) {
        const repondreSaison = (status: number, body: unknown) => {
          res.writeHead(status);
          res.end(JSON.stringify(body));
        };
        const refus = (code: string, message: string, details: Record<string, unknown> = {}) =>
          repondreSaison(409, { statusCode: 409, code, message, details, lienAssistant: "/admin/nouvelle-saison" });
        const url = req.url.split("?")[0];
        const proprietaire = saisonEtat.bascule && saisonEtat.bascule.statut !== "DUMP_OK" ? 1 : null;
        const horsPlage = saisonEtat.matchs2026;
        const refusCourant =
          saisonEtat.bascule?.statut === "PURGEE"
            ? null
            : horsPlage > 0
              ? {
                  code: "SAISON_TA_MATCHS_HORS_SAISON",
                  message: `TA_MATCHS contient ${horsPlage} match(s) d'une autre saison (du 2026-05-23 08:00:00 au 2026-05-25 17:00:00). Confirmer maintenant mélangerait les deux saisons sur le site : lancez d'abord « Préparer la nouvelle saison ».`,
                  details: { nbMatchsHorsSaison: horsPlage },
                }
              : null;
        const etat = () => ({
          editionId: 1,
          plage: { debut: "2027-05-14 00:00:00", finExclue: "2027-05-17 00:00:00" },
          editionProprietaireId: saisonEtat.bascule?.statut === "TERMINEE" ? 1 : proprietaire,
          statsMatchs: { total: saisonEtat.matchs2026 + saisonEtat.matchs2027, horsPlage, premiere: null, derniere: null },
          confirmationAutorisee: !refusCourant && saisonEtat.bascule?.statut !== "PURGEE",
          refus: refusCourant,
          etapeEdition: editionEtape,
          editionActiveId: 1,
          basculeEnCours:
            saisonEtat.bascule && !["TERMINEE", "ABANDONNEE"].includes(saisonEtat.bascule.statut) ? saisonEtat.bascule : null,
          basculePossible: editionEtape === "CLOTUREE" || !!saisonEtat.bascule,
          basculeImpossibleRaison:
            editionEtape === "CLOTUREE" ? null : `La bascule de saison se fait à l'étape CLOTUREE ; étape actuelle : ${editionEtape}.`,
          compteurs: {
            TA_MATCHS: saisonEtat.matchs2026 + saisonEtat.matchs2027,
            ta_equipes: saisonEtat.taEquipes,
            ta_classement: saisonEtat.matchs2026 ? 16 : 0,
            ta_joueurs: saisonEtat.matchs2026 ? 240 : 0,
            ta_configuration: 1,
            planning_match_slots: saisonEtat.matchs2026 ? 20 : 0,
            match_live: 0,
            match_but: 0,
            match_penalite: 0,
            match_preparation: 0,
            match_evenements: 0,
          },
        });
        const basculeUrl = url.match(/^\/planning\/1\/saison\/bascules\/(\d+)\/([a-z-]+)$/);
        if (url === "/planning/1/saison/etat" && req.method === "GET") return repondreSaison(200, etat());
        if (url === "/planning/1/saison/bascules" && req.method === "GET") {
          return repondreSaison(200, saisonEtat.bascule ? [saisonEtat.bascule] : []);
        }
        if (url === "/planning/1/saison/bascules" && req.method === "POST") {
          posts.push({ url, authorization: req.headers.authorization });
          if (editionEtape !== "CLOTUREE" && !saisonEtat.bascule) {
            return refus("BASCULE_ETAPE_INVALIDE", "La bascule de saison se fait quand les inscriptions sont clôturées.");
          }
          saisonEtat.bascule = {
            id: 1,
            editionId: 1,
            editionSortanteId: null,
            statut: "DUMP_OK",
            auteurEmail: "orga@rchc.fr",
            dump: { nomFichier: "dump-ta-2026-bascule.json", tailleOctets: 204800, sha256: "ab".repeat(32) },
            volumesPurges: null,
            volumesEquipes: null,
            nbSlotsResolus: null,
            nbMatchsCrees: null,
            confirmationId: null,
            dumpAt: "2026-11-22T10:00:00.000Z",
            purgeAt: null,
            synchroAt: null,
            termineeAt: null,
            abandonneeAt: null,
          };
          return repondreSaison(201, saisonEtat.bascule);
        }
        if (basculeUrl && saisonEtat.bascule) {
          const [, , action] = basculeUrl;
          const b = saisonEtat.bascule;
          if (action === "dump" && req.method === "GET") {
            res.writeHead(200, {
              "Content-Type": "application/json; charset=utf-8",
              "Content-Disposition": `attachment; filename="${b.dump.nomFichier}"`,
              "Access-Control-Expose-Headers": "Content-Disposition",
              "Cache-Control": "private, no-store",
            });
            res.end(JSON.stringify({ formatVersion: 1, payload: { TA_MATCHS: [], ta_equipes: [], ta_classement: [], ta_joueurs: [], ta_configuration: [] } }));
            return;
          }
          const body = req.method === "POST" ? ((await lireCorps(req)) as Record<string, unknown> | undefined) : undefined;
          postBodies.push({ url, body, status: 201 });
          if (action === "purge") {
            if (body?.confirmation !== "PURGER") return repondreSaison(400, { message: ["Saisissez « PURGER » pour confirmer la purge"] });
            if (b.statut !== "DUMP_OK") return refus("BASCULE_ETAPE_HORS_ORDRE", "Étape impossible.");
            b.statut = "PURGEE";
            b.purgeAt = "2026-11-22T10:05:00.000Z";
            b.volumesPurges = { TA_MATCHS: saisonEtat.matchs2026, ta_classement: 16, ta_joueurs: 240, planning_match_slots: 20 };
            saisonEtat.matchs2026 = 0;
            return repondreSaison(201, b);
          }
          if (action === "synchroniser-equipes") {
            if (!["PURGEE", "EQUIPES_SYNCHRONISEES"].includes(b.statut)) return refus("BASCULE_ETAPE_HORS_ORDRE", "Étape impossible.");
            b.statut = "EQUIPES_SYNCHRONISEES";
            b.synchroAt = "2026-11-22T10:06:00.000Z";
            b.volumesEquipes = {
              creees: 6,
              liees: 6,
              misesAJour: 0,
              supprimees: 10,
              equipes: Array.from({ length: 12 }, (_, i) => ({
                cle: `ref:${i + 1}`,
                taEquipeId: i + 1,
                nom: `Équipe 2027 n°${i + 1}`,
                action: i < 6 ? "LIEE" : "CREEE",
              })),
              // Joueurs des dossiers (spec cloture-1, J9).
              joueurs: { crees: 180, misAJour: 0, supprimes: 0, conservesAvecPerformances: 0, postesInconnus: 0, total: 180 },
            };
            b.nbSlotsResolus = 0;
            saisonEtat.taEquipes = 12;
            return repondreSaison(201, b);
          }
          if (action === "abandonner") {
            if (b.statut !== "DUMP_OK") return refus("BASCULE_ETAPE_HORS_ORDRE", "Abandon impossible après la purge.");
            b.statut = "ABANDONNEE";
            b.abandonneeAt = "2026-11-22T10:01:00.000Z";
            return repondreSaison(201, b);
          }
        }
        if (url === "/planning/1/simuler" && req.method === "POST") {
          return repondreSaison(201, simulationMock());
        }
        if (url === "/planning/1/confirmer" && req.method === "POST") {
          posts.push({ url, authorization: req.headers.authorization });
          if (editionEtape === "CLOTUREE" && planningPublie) {
            return refus("PLANNING_PUBLIE", MESSAGE_PLANNING_PUBLIE);
          }
          if (refusCourant) return refus(refusCourant.code, refusCourant.message, refusCourant.details);
          if (saisonEtat.bascule?.statut === "PURGEE") {
            return refus("BASCULE_EQUIPES_NON_SYNCHRONISEES", "Synchronisez les équipes avant de confirmer le planning.");
          }
          saisonEtat.matchs2027 = 30;
          if (saisonEtat.bascule?.statut === "EQUIPES_SYNCHRONISEES") {
            saisonEtat.bascule.statut = "TERMINEE";
            saisonEtat.bascule.termineeAt = "2026-11-22T10:08:00.000Z";
            saisonEtat.bascule.nbMatchsCrees = 30;
          }
          return repondreSaison(201, { nbMatchsCrees: 30, nbActivitesCrees: 36 });
        }
      }

      if (tirage?.jours && !grille && req.url === "/parametres-sportifs/1/jours" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify(tirage.jours));
        return;
      }

      // ─── Tirage des poules (format-graphe, édition 1) ───────────────────────
      if (tirage && req.url?.startsWith("/format-graphe/1")) {
        const formuleModifiable = formuleModifiableCourante();
        if (req.url === "/format-graphe/1" && req.method === "GET") {
          res.writeHead(200);
          res.end(JSON.stringify(tirage.graphe));
          return;
        }
        if (req.url === "/format-graphe/1/equipes-candidates" && req.method === "GET") {
          res.writeHead(200);
          res.end(JSON.stringify(candidatesAJour()));
          return;
        }
        if (req.url === "/format-graphe/1/affectations/proposition" && req.method === "POST") {
          const body = await lireCorps(req);
          postBodies.push({ url: req.url, body, status: 201 });
          res.writeHead(201);
          res.end(JSON.stringify(tirage.proposition ?? { graine: 1, affectations: [], repartitionRegionale: {}, tetesDeSerie: [], nonPlacees: [], avertissements: [] }));
          return;
        }
        if (req.url === "/format-graphe/1/affectations" && req.method === "PUT") {
          const body = (await lireCorps(req)) as {
            affectations: Array<{ placeId: number; equipeRefId?: number; equipeLibelle?: string }>;
          };
          if (!formuleModifiable) {
            puts.push({ url: req.url, body, status: 409 });
            res.writeHead(409);
            res.end(JSON.stringify({ message: MESSAGE_FORMULE_FIGEE }));
            return;
          }
          const refs = body.affectations.map((a) => a.equipeRefId).filter((r) => r != null);
          if (new Set(refs).size !== refs.length) {
            puts.push({ url: req.url, body, status: 409 });
            res.writeHead(409);
            res.end(JSON.stringify({ message: "Une équipe est déjà placée dans une autre poule de l'édition" }));
            return;
          }
          puts.push({ url: req.url, body, status: 200 });
          for (const p of placesGraphe()) if (p.origine === "ALIAS") affecterPlace(p, {});
          for (const a of body.affectations) {
            const p = placesGraphe().find((x) => x.id === a.placeId);
            if (p) affecterPlace(p, a);
          }
          res.writeHead(200);
          res.end(JSON.stringify(tirage.graphe));
          return;
        }
        // Jours d'une phase et tours par jour (spec planning-phase-sur-plusieurs-jours, P10).
        const phaseJours = req.url.match(/^\/format-graphe\/1\/phases\/(\d+)\/jours(?:\/(\d+))?$/);
        if (phaseJours && ["POST", "PATCH", "DELETE"].includes(req.method ?? "")) {
          const body = req.method === "DELETE" ? undefined : ((await lireCorps(req)) as { editionJourId?: number; nbTours?: number | null });
          const phases = (tirage.graphe.phases ?? []) as MockPhase[];
          const phase = phases.find((p) => p.id === Number(phaseJours[1]));
          const jourId = phaseJours[2] ? Number(phaseJours[2]) : body?.editionJourId;
          const journaliser = (status: number) => {
            if (req.method === "PATCH") patches.push({ url: req.url!, body });
            else if (req.method === "POST") postBodies.push({ url: req.url!, body, status });
          };
          if (!formuleModifiable) {
            journaliser(409);
            res.writeHead(409);
            res.end(JSON.stringify({ message: MESSAGE_FORMULE_FIGEE }));
            return;
          }
          if (!phase || jourId == null || (req.method === "POST") === !!phaseJours[2]) {
            journaliser(404);
            res.writeHead(404);
            res.end(JSON.stringify({ message: "Not found" }));
            return;
          }
          phase.joursIds ??= [];
          phase.jours ??= phase.joursIds.map((id) => ({ editionJourId: id, nbTours: null }));
          const existante = phase.jours.find((j) => j.editionJourId === jourId);
          if (req.method === "POST") {
            if (existante) {
              if (body?.nbTours !== undefined) existante.nbTours = body.nbTours;
            } else {
              phase.jours.push({ editionJourId: jourId, nbTours: body?.nbTours ?? null });
              phase.joursIds.push(jourId);
            }
          } else if (req.method === "PATCH") {
            if (!existante) {
              journaliser(404);
              res.writeHead(404);
              res.end(JSON.stringify({ message: `Le jour ${jourId} n'est pas associé à la phase ${phase.id}` }));
              return;
            }
            existante.nbTours = body?.nbTours ?? null;
          } else {
            phase.jours = phase.jours.filter((j) => j.editionJourId !== jourId);
            phase.joursIds = phase.joursIds.filter((id) => id !== jourId);
          }
          journaliser(req.method === "POST" ? 201 : 200);
          res.writeHead(req.method === "POST" ? 201 : 200);
          res.end();
          return;
        }
        const unitaire = req.url.match(/^\/format-graphe\/1\/places\/(\d+)\/equipe$/);
        if (unitaire && req.method === "PUT") {
          const body = (await lireCorps(req)) as { equipeRefId?: number; equipeLibelle?: string };
          const status = formuleModifiable ? 200 : 409;
          puts.push({ url: req.url, body, status });
          const p = placesGraphe().find((x) => x.id === Number(unitaire[1]));
          if (status === 409 || !p) {
            res.writeHead(status === 409 ? 409 : 404);
            res.end(JSON.stringify({ message: status === 409 ? MESSAGE_FORMULE_FIGEE : "Place introuvable" }));
            return;
          }
          affecterPlace(p, body);
          res.writeHead(200);
          res.end(JSON.stringify(p));
          return;
        }
      }

      if (req.url === "/inscription/edition/en-preparation" && req.method === "GET") {
        res.writeHead(404);
        res.end(JSON.stringify({ message: "Not found" }));
        return;
      }

      if (req.url === "/parametres-sportifs/1" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify(parametresSportifs));
        return;
      }

      // Formule sportive modifiable jusqu'au lancement du tournoi (409 ensuite).
      if (req.url === "/parametres-sportifs/1" && req.method === "PUT") {
        const body = (await lireCorps(req)) as Record<string, unknown>;
        if (!formuleModifiable()) {
          puts.push({ url: req.url, body, status: 409 });
          res.writeHead(409);
          res.end(JSON.stringify({ message: MESSAGE_FORMULE_FIGEE }));
          return;
        }
        puts.push({ url: req.url, body, status: 200 });
        parametresSportifs = { ...parametresSportifs, ...body };
        res.writeHead(200);
        res.end(JSON.stringify(parametresSportifs));
        return;
      }

      // ─── Grille de créneaux d'activité (édition 1) ──────────────────────────
      if (grille && req.url?.startsWith("/parametres-sportifs/1/")) {
        const repondreGrille = (status: number, body: unknown) => {
          res.writeHead(status);
          res.end(JSON.stringify(body));
        };
        if (req.method === "GET" && req.url === "/parametres-sportifs/1/jours") return repondreGrille(200, grille.jours);
        if (req.method === "GET" && req.url === "/parametres-sportifs/1/activites-catalogue") {
          return repondreGrille(200, grille.activites);
        }
        if (req.method === "GET" && req.url === "/parametres-sportifs/1/creneaux-activite") {
          return repondreGrille(200, grille.creneaux);
        }
        const routeGrille = req.url.match(/^\/parametres-sportifs\/1\/creneaux-activite\/grille(\/apercu)?$/);
        if (routeGrille && req.method === "POST") {
          const body = (await lireCorps(req)) as {
            activiteId: number;
            jourId: number;
            heureDebut?: string;
            nbCreneaux?: number;
            plages?: Array<{ debut: string; nbCreneaux: number }>;
            capacite?: number;
            decalageMin?: number;
            dureeMin?: number;
            remplacerLibres?: boolean;
          };
          const ecriture = !routeGrille[1];
          if (ecriture && !formuleModifiable()) {
            postBodies.push({ url: req.url, body, status: 409 });
            return repondreGrille(409, { message: MESSAGE_FORMULE_FIGEE });
          }
          const activite = grille.activites.find((a) => a.id === body.activiteId);
          const jour = grille.jours.find((j) => j.id === body.jourId);
          if (!activite || !jour) return repondreGrille(404, { message: "Activité ou jour introuvable" });
          const capacite = body.capacite ?? activite.capaciteParallele;
          const decalageMin = body.decalageMin ?? 0;
          const dureeMin = body.dureeMin ?? activite.dureeParEquipeMin;
          const plages = body.plages?.length
            ? body.plages
            : [{ debut: body.heureDebut ?? jour.heureDebut, nbCreneaux: body.nbCreneaux ?? 16 }];
          const remplacer = body.remplacerLibres ?? false;
          const date = jour.date.slice(0, 10);
          const duJour = grille.creneaux.filter((c) => c.activiteId === activite.id && c.date.slice(0, 10) === date);
          const libres = duJour.filter((c) => c.statut === "LIBRE");
          const conserves = remplacer ? duJour.filter((c) => c.statut !== "LIBRE") : duJour;
          const MIN = 60_000;
          let index = 0;
          const creneaux = plages.flatMap((pl, iPlage) =>
            Array.from({ length: pl.nbCreneaux }, (_, i) => {
              const groupe = Math.floor(i / capacite);
              const place = i % capacite;
              const d = new Date(pl.debut).getTime() + (groupe * dureeMin + place * decalageMin) * MIN;
              const f = d + dureeMin * MIN;
              return {
                index: index++,
                plage: iPlage,
                groupe,
                place,
                debut: new Date(d).toISOString(),
                fin: new Date(f).toISOString(),
                horsJournee: d < new Date(jour.heureDebut).getTime() || f > new Date(jour.heureFin).getTime(),
                chevauche: conserves
                  .filter((c) => {
                    const cd = new Date(c.heureDebut).getTime();
                    return d < cd + c.dureeMin * MIN && cd < f;
                  })
                  .map((c) => c.id),
              };
            }),
          );
          const apercu = {
            activiteId: activite.id,
            jourId: jour.id,
            date,
            parametres: { capacite, decalageMin, dureeMin, plages },
            creneaux,
            nbHorsJournee: creneaux.filter((c) => c.horsJournee).length,
            nbChevauchements: creneaux.filter((c) => c.chevauche.length > 0).length,
            nbLibresRemplaces: remplacer ? libres.length : 0,
            nbConfirmesConserves: duJour.length - libres.length,
          };
          if (!ecriture) return repondreGrille(200, apercu);
          postBodies.push({ url: req.url, body, status: 201 });
          const supprimes = remplacer ? libres.length : 0;
          if (remplacer) {
            const ids = new Set(libres.map((c) => c.id));
            grille.creneaux = grille.creneaux.filter((c) => !ids.has(c.id));
          }
          let prochainId = Math.max(0, ...grille.creneaux.map((c) => c.id), ...libres.map((c) => c.id)) + 1;
          const crees = creneaux.map((c) => ({
            id: prochainId++,
            editionId: 1,
            activiteId: activite.id,
            date: `${date}T00:00:00.000Z`,
            heureDebut: c.debut,
            dureeMin,
            equipeId: null,
            equipeLabel: null,
            statut: "LIBRE" as const,
          }));
          grille.creneaux.push(...crees);
          return repondreGrille(201, { ...apercu, supprimes, crees });
        }
      }

      if (
        req.method === "GET" &&
        /^\/parametres-sportifs\/1\/(jours|activites-catalogue|creneaux-activite)$/.test(req.url ?? "")
      ) {
        res.writeHead(200);
        res.end(JSON.stringify([]));
        return;
      }

      // Paramètres d'inscription figés dès l'ouverture des inscriptions (409 ensuite).
      if (req.url === "/inscription/editions/1" && req.method === "PATCH") {
        const body = await lireCorps(req);
        patches.push({ url: req.url, body });
        if (!editionEtape || !ETAPES_PARAMETRES_INSCRIPTION_MODIFIABLES.includes(editionEtape)) {
          res.writeHead(409);
          res.end(JSON.stringify({ message: MESSAGE_INSCRIPTION_FIGEE }));
          return;
        }
        res.writeHead(200);
        res.end(JSON.stringify({ id: 1, etape: editionEtape, ...(body as object) }));
        return;
      }

      // ─── Check-list de clôture et publication du planning (spec cloture-2) ──
      if (req.url === "/inscription/editions/1/cloture" && req.method === "GET") {
        res.writeHead(200);
        res.end(JSON.stringify(etatCloture()));
        return;
      }
      if (req.url === "/inscription/editions/1/publier-planning" && req.method === "POST") {
        posts.push({ url: req.url, authorization: req.headers.authorization });
        const etat = etatCloture();
        if (!planningPublie && !etat.publiable) {
          res.writeHead(409);
          res.end(
            JSON.stringify({
              statusCode: 409,
              code: "PUBLICATION_IMPOSSIBLE",
              message: "Publication impossible : la check-list « Inscriptions clôturées » n'est pas terminée.",
              details: { manquantes: etat.manquantes, etape: editionEtape },
            }),
          );
          return;
        }
        planningPublie = true;
        res.writeHead(201);
        res.end(JSON.stringify(etatCloture()));
        return;
      }
      if (req.url === "/inscription/editions/1/depublier-planning" && req.method === "POST") {
        posts.push({ url: req.url, authorization: req.headers.authorization });
        if (editionEtape !== "CLOTUREE") {
          res.writeHead(409);
          res.end(
            JSON.stringify({
              statusCode: 409,
              code: "DEPUBLICATION_IMPOSSIBLE",
              message: "Le planning ne peut être dépublié qu'à l'étape « Inscriptions clôturées ».",
            }),
          );
          return;
        }
        planningPublie = false;
        res.writeHead(201);
        res.end(JSON.stringify(etatCloture()));
        return;
      }

      if (req.url === "/inscription/editions/1/revenir-en-preparation" && req.method === "POST") {
        posts.push({ url: req.url, authorization: req.headers.authorization });
        if (editionEtape !== "INSCRIPTIONS_OUVERTES") {
          res.writeHead(409);
          res.end(JSON.stringify({ message: `Transition d'étape interdite : ${editionEtape} → Préparation` }));
          return;
        }
        if (candidatures.length > 0) {
          res.writeHead(409);
          res.end(JSON.stringify({ message: MESSAGE_RETOUR_AVEC_CANDIDATURES }));
          return;
        }
        // Aucune édition antérieure simulée : retour à CREEE.
        editionEtape = "CREEE";
        res.writeHead(201);
        res.end(JSON.stringify({ id: 1, etape: editionEtape }));
        return;
      }

      const transition = req.url?.match(
        /^\/inscription\/editions\/1\/(ouvrir-inscriptions|cloturer-inscriptions|demarrer-tournoi)$/,
      );
      if (transition && req.method === "POST") {
        posts.push({ url: req.url!, authorization: req.headers.authorization });
        const cible =
          transition[1] === "ouvrir-inscriptions"
            ? "INSCRIPTIONS_OUVERTES"
            : transition[1] === "cloturer-inscriptions"
              ? "CLOTUREE"
              : "TOURNOI_DEMARRE";
        if (!editionEtape || !TRANSITIONS[editionEtape]?.includes(cible)) {
          res.writeHead(409);
          res.end(
            JSON.stringify({
              message: `Transition d'étape interdite : ${editionEtape} → ${cible}`,
            }),
          );
          return;
        }
        // G1 / G2 (spec cloture-2) : lancer exige un planning publié, rouvrir un planning dépublié.
        if (editionEtape === "CLOTUREE" && cible === "TOURNOI_DEMARRE" && !planningPublie) {
          res.writeHead(409);
          res.end(JSON.stringify({ statusCode: 409, code: "PLANNING_NON_PUBLIE", message: MESSAGE_PLANNING_NON_PUBLIE }));
          return;
        }
        if (editionEtape === "CLOTUREE" && cible === "INSCRIPTIONS_OUVERTES" && planningPublie) {
          res.writeHead(409);
          res.end(JSON.stringify({ message: MESSAGE_PLANNING_PUBLIE }));
          return;
        }
        editionEtape = cible;
        res.writeHead(201);
        res.end(JSON.stringify({ id: 1, etape: editionEtape }));
        return;
      }
    }

    if (req.url === "/presentation" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json");
      res.writeHead(200);
      res.end(JSON.stringify(presentationGroupes));
      return;
    }

    // Images de chapitre de test (relais Drive du back) : PNG 1×1.
    if (req.url?.startsWith("/presentation/image/test-") && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(PNG_1X1);
      return;
    }

    res.writeHead(404);
    res.end("not found");
  });

  await new Promise<void>((resolve) => server.listen(port, resolve));

  return {
    port,
    getEtape: () => editionEtape,
    getPlanningPublie: () => planningPublie,
    posts,
    patches,
    gets,
    puts,
    getCandidatures: () => candidatures,
    postBodies,
    getEquipes: () => equipes,
    getStatutBascule: () => saisonEtat.bascule?.statut ?? null,
    getCreneaux: () => grille?.creneaux ?? [],
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        // Les connexions keep-alive du navigateur bloqueraient sinon la fermeture (et
        // donc le hook afterEach) jusqu'au timeout.
        server.closeAllConnections();
      }),
  };
}
