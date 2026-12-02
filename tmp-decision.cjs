const fs = require("fs");
const f = "E:/Travail/hockey-tournoi/decisions.json";
const liste = JSON.parse(fs.readFileSync(f, "utf8"));
if (!Array.isArray(liste)) throw new Error("decisions.json n'est pas un tableau");
const spec = "tdm-validation-resultat-et-impact.md";
const base = Date.now();
const entrees = [
  {
    question:
      "La spec demande une seule transaction pour : VALIDE, écriture TA_MATCHS, recalcul du classement et résolution des places. Or le back a trois clients Prisma distincts et PlanningModule importe déjà TableDeMarqueModule. Quel périmètre transactionnel retenir ?",
    decision:
      "Une transaction sur PlanningPrismaService couvre match_live (TERMINE → VALIDE, gardé par updateMany), l'audit et TA_MATCHS (via PlanningMatchWriter, qui accepte un tx). La résolution des places a lieu juste après le commit, de façon synchrone dans la même requête et avant l'émission SSE. Elle est idempotente, et un échec est renvoyé dans impact.erreurResolution sans annuler la validation. La réouverture, elle, est entièrement transactionnelle (dé-résolution comprise). Un nouveau module TableDeMarqueValidationModule importe les deux modules (ADR-007).",
    rationale:
      "Le resolver lit le classement par une autre connexion : il doit voir les données validées. Le faire tourner dans la transaction obligerait à réécrire le classement et le resolver avec un client tx partagé. La résolution ne réécrit jamais une place déjà résolue et peut être rejouée (revalidate).",
  },
  {
    question:
      "Le classement J1/J2 est calculé à la volée (ClassementInterneEquipeRepository) et compte aujourd'hui les matchs EN_COURS, EN_PAUSE et TERMINE. La spec dit que le classement est calculé sur les seuls matchs validés. Faut-il garder le classement « en direct » du site public ?",
    decision:
      "Non. resoudreScore ne compte plus que match_live VALIDE (avec repli sur TA_MATCHS.ETAT='x' quand il n'y a pas de ligne match_live). Le classement public ne bouge donc plus pendant un match, seulement à la validation.",
    rationale:
      "C'est la recommandation de la spec (§3). La complétude d'une poule (joues ≥ n-1) doit signifier « tous les matchs validés » (critère 2). Sinon, une place pourrait être résolue sur un score provisoire, exactement le défaut que la feature corrige.",
  },
  {
    question: "La spec parle de « recalcul de ta_classement pour la poule concernée ». Faut-il écrire dans ta_classement ?",
    decision:
      "Non. Le classement J1/J2 n'est stocké nulle part et reste calculé : il suit la validation sans écriture. ta_classement (source legacy CSV/Sheets) n'est pas touchée. Les carrés J3, servis par le dépôt legacy, ne sont pas couverts par cette feature.",
    rationale:
      "Écrire ta_classement créerait une seconde source de vérité, en concurrence avec le calcul interne qui sert déjà le site. Les carrés J3 se jouent le dernier jour et n'alimentent pas les places de l'agenda des poules.",
  },
  {
    question:
      "Ajouter VALIDE à l'ENUM match_live.etat demande un ALTER TABLE … MODIFY, que la liste blanche additive (ADR-002) refuse. Fallait-il plutôt dériver VALIDE (TERMINE + valide_at non nul) pour rester purement additif ?",
    decision:
      "VALIDE est un vrai état (conforme à la spec §3). La liste blanche reçoit un seul motif exact : la liste existante suivie de 'VALIDE' en dernière position, avec le même NOT NULL DEFAULT 'PLANIFIE'. Tout autre MODIFY reste refusé. ADR-002 est amendé et renvoie à ADR-007.",
    rationale:
      "Ajouter une valeur en fin d'ENUM ne réécrit aucune donnée et l'instruction est rejouable. Un état dérivé obligerait chaque lecteur de match_live.etat (classement, agenda, SSE) à connaître une règle cachée. Conséquence : la migration doit passer avant le back, et un retour arrière du code est impossible dès qu'un match a été validé.",
  },
  {
    question:
      "Qu'est-ce qu'un « match à élimination », pour lequel le vainqueur aux tirs au but est exigé en cas d'égalité ? Les carrés J3 sont en phase « finales » mais se jouent en round-robin.",
    decision:
      "Un match est à élimination si au moins une place a num_match_source égal à ce match (son vainqueur ou son perdant est attendu ailleurs), ou si sa ligne d'agenda est en phase « finales » sans poule (la finale elle-même). Un carré J3 avec poule admet l'égalité. Les tirs au but sont refusés (400) hors de ce cas.",
    rationale:
      "La dépendance d'une place est le seul critère sans ambiguïté : sans vainqueur, la place ne peut pas être résolue. La finale n'alimente aucune place mais doit avoir un vainqueur.",
  },
  {
    question:
      "Réouverture : quelles places défaire, et que faire d'une place résolue manuellement par l'organisateur ? Le statut ANNONCE d'un match dépendant bloque-t-il ? La correction depuis l'admin (organisateur) fait-elle partie de la feature ?",
    decision:
      "Sont dépendantes les places dont num_match_source vaut ce match et, pour un match de poule, toutes les places de rang de sa poule. Le 409 est renvoyé si l'un de leurs matchs est EN_COURS, EN_PAUSE, TERMINE ou VALIDE ; ANNONCE ne bloque pas. Seules les places résolues automatiquement sont défaites ; une résolution manuelle est conservée. La correction forcée depuis l'admin est hors périmètre : l'organisateur dispose déjà de la résolution manuelle des places, et un ticket est à créer pour une réouverture forcée.",
    rationale:
      "C'est la lettre de la spec (« EN_COURS ou au-delà »). Une résolution manuelle exprime un choix explicite de l'organisateur et ne doit pas être défaite automatiquement. La correction forcée touche des matchs déjà joués, ce qui demande des règles que la spec ne donne pas.",
  },
  {
    question: "Décision §3 de la spec : le site public affiche-t-il le score d'un match TERMINE non validé ?",
    decision:
      "Oui, avec la mention « Terminé · provisoire » sur le tableau de score du match (ScoreBoard, alimenté par /live et SSE). Les listes publiques (/matches, classement) ne prennent le résultat qu'à la validation (TA_MATCHS écrit à VALIDE), au plus tard après la durée du cache SWR (CACHE_TTL_MS), qui n'expose aucune invalidation.",
    rationale:
      "C'est la recommandation de la spec. Le public voit le score sans délai, sans que le classement ni les places dépendent d'un résultat non validé.",
  },
  {
    question:
      "Après « Valider », la spec veut un onglet « Impact » puis une bascule automatique sur le match suivant. Or VALIDE vaut « acquis » et fait basculer l'écran aussitôt. Comment concilier les deux ?",
    decision:
      "Sur le poste qui valide, EcranOperateur garde le mode « En direct » sur l'onglet Impact, jusqu'au clic sur « Passer au match suivant » ou pendant 30 s au plus, puis il bascule. Les autres postes basculent dès l'événement SSE VALIDE, sans écran d'impact. L'impact n'est pas persisté : il vient de la réponse de POST valider.",
    rationale:
      "L'impact sert à l'opérateur qui vient de valider. Le persister ajouterait une table et une route pour un affichage de quelques secondes.",
  },
];
const now = new Date();
entrees.forEach((e, i) =>
  liste.push({
    id: base + i,
    question: e.question,
    decision: e.decision,
    rationale: e.rationale,
    specFile: spec,
    agentType: "arch",
    status: "open",
    createdAt: new Date(now.getTime() + i).toISOString(),
    resolvedAt: null,
    lionelResponse: null,
    resultingBacklogIntentionId: null,
  }),
);
fs.writeFileSync(f, JSON.stringify(liste, null, 2));
console.log("entrées :", liste.length, "ids :", base, "à", base + entrees.length - 1);
