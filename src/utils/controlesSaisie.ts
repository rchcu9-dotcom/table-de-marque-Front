import type {
  EffectifsMatch,
  EquipeEffectifs,
  MatchBut,
  MatchPenaliteActive,
  ReglesMatch,
} from "../api/tableDeMarque";
import { dureeValide, formatMmSs } from "./saisie";

/**
 * Contrôles de saisie de la table de marque (docs/specs/tdm-saisie-ergonomique-et-controles.md §2.5).
 * Fonctions pures, sans React. Les contrôles BLOQUANTS sont aussi appliqués par le back
 * (ControleSaisieService, 422) ; les ALERTES ne sont calculées qu'ici.
 */

export type NiveauControle = "bloquant" | "alerte";
export type CibleControle = { type: "but" | "penalite"; id: number } | null;

export type CodeControle =
  | "APRES_TEMPS_REGLEMENTAIRE"
  | "EQUIPE_HORS_MATCH"
  | "JOUEUR_HORS_FEUILLE"
  | "PASSEUR_EGAL_BUTEUR"
  | "PASSEURS_IDENTIQUES"
  | "DUREE_PENALITE_INVALIDE"
  | "DOUBLON_PROBABLE"
  | "JOUEUR_DEJA_PENALISE"
  | "TROP_DE_PENALISES"
  | "FIN_AVANT_90_POURCENT";

export type Controle = {
  code: CodeControle;
  niveau: NiveauControle;
  message: string;
  cible: CibleControle;
};

export type SaisieBut = {
  equipeId: number;
  buteurId: number;
  assist1Id?: number | null;
  assist2Id?: number | null;
  tempsJeuSecondes: number;
};

export type SaisiePenalite = {
  equipeId: number;
  joueurId: number;
  typePenaliteCode: string;
  dureeSecondes: number;
  tempsJeuDebut: number;
};

export type ContexteControle = {
  regles: Pick<ReglesMatch, "tempsReglementaireSecondes">;
  effectifs: EffectifsMatch;
  buts: MatchBut[];
  penalites: MatchPenaliteActive[];
  etat: string;
  tempsEcouleSecondes: number;
};

/** Écart (s) en deçà duquel deux buts d'une même équipe sont un doublon probable. */
export const ECART_DOUBLON_SECONDES = 10;
/** Nombre de joueurs d'une même équipe pénalisés en même temps au-delà duquel on alerte. */
export const MAX_PENALISES_SIMULTANES = 2;
/** Part du temps réglementaire sous laquelle « Terminer » déclenche une alerte. */
export const SEUIL_FIN_DE_MATCH = 0.9;

function equipeDe(ctx: ContexteControle, equipeId: number): EquipeEffectifs | null {
  const { equipe1, equipe2 } = ctx.effectifs;
  if (equipeId > 0 && equipe1.equipeId === equipeId) return equipe1;
  if (equipeId > 0 && equipe2.equipeId === equipeId) return equipe2;
  return null;
}

/** « n°7 Martin » ou « joueur #123 » s'il n'est pas sur la feuille. */
export function libelleJoueur(ctx: ContexteControle, equipeId: number, joueurId: number): string {
  const j = equipeDe(ctx, equipeId)?.joueurs.find((x) => x.id === joueurId);
  return j ? `n°${j.numero} ${j.nom}` : `joueur #${joueurId}`;
}

function nomEquipe(ctx: ContexteControle, equipeId: number): string {
  return equipeDe(ctx, equipeId)?.nom ?? `équipe #${equipeId}`;
}

function bloquant(code: CodeControle, message: string, cible: CibleControle): Controle {
  return { code, niveau: "bloquant", message, cible };
}

function alerte(code: CodeControle, message: string, cible: CibleControle): Controle {
  return { code, niveau: "alerte", message, cible };
}

function controleTemps(temps: number, ctx: ContexteControle, cible: CibleControle): Controle[] {
  const max = ctx.regles.tempsReglementaireSecondes;
  return temps > max
    ? [
        bloquant(
          "APRES_TEMPS_REGLEMENTAIRE",
          `Événement à ${formatMmSs(temps)}, après la fin du temps réglementaire (${formatMmSs(max)}).`,
          cible,
        ),
      ]
    : [];
}

function controleJoueurs(
  ctx: ContexteControle,
  equipeId: number,
  joueurs: Array<[number | null | undefined, string]>,
  cible: CibleControle,
): Controle[] {
  const equipe = equipeDe(ctx, equipeId);
  if (!equipe) return [bloquant("EQUIPE_HORS_MATCH", "Cette équipe ne joue pas ce match.", cible)];
  const ids = new Set(equipe.joueurs.map((j) => j.id));
  return joueurs
    .filter(([id]) => id != null && !ids.has(id))
    .map(([, role]) =>
      bloquant("JOUEUR_HORS_FEUILLE", `${role} n'est pas sur la feuille de match de ${equipe.nom}.`, cible),
    );
}

/** Contrôles bloquants d'un but (mêmes règles que le back). */
export function blocagesBut(but: SaisieBut, ctx: ContexteControle, cible: CibleControle = null): Controle[] {
  const res = [...controleTemps(but.tempsJeuSecondes, ctx, cible)];
  if (
    (but.assist1Id != null && but.assist1Id === but.buteurId) ||
    (but.assist2Id != null && but.assist2Id === but.buteurId)
  ) {
    res.push(bloquant("PASSEUR_EGAL_BUTEUR", "Le passeur ne peut pas être le buteur.", cible));
  }
  if (but.assist1Id != null && but.assist1Id === but.assist2Id) {
    res.push(bloquant("PASSEURS_IDENTIQUES", "Les deux passeurs doivent être différents.", cible));
  }
  res.push(
    ...controleJoueurs(
      ctx,
      but.equipeId,
      [
        [but.buteurId, "Le buteur"],
        [but.assist1Id, "Le 1er passeur"],
        [but.assist2Id, "Le 2e passeur"],
      ],
      cible,
    ),
  );
  return res;
}

/** Contrôles bloquants d'une pénalité (mêmes règles que le back). */
export function blocagesPenalite(
  p: SaisiePenalite,
  ctx: ContexteControle,
  cible: CibleControle = null,
): Controle[] {
  const res = [...controleTemps(p.tempsJeuDebut, ctx, cible)];
  if (!dureeValide(p.dureeSecondes)) {
    res.push(
      bloquant(
        "DUREE_PENALITE_INVALIDE",
        "Durée de pénalité invalide : de 0,5 à 20 min, par pas de 0,5 min.",
        cible,
      ),
    );
  }
  res.push(...controleJoueurs(ctx, p.equipeId, [[p.joueurId, "Le joueur pénalisé"]], cible));
  return res;
}

/** Buts de la même équipe à ≤ 10 s du but donné (hors lui-même). */
function butsProches(but: SaisieBut, buts: MatchBut[], exclureId?: number): MatchBut[] {
  return buts.filter(
    (b) =>
      b.id !== exclureId &&
      b.equipeId === but.equipeId &&
      Math.abs(b.tempsJeuSecondes - but.tempsJeuSecondes) <= ECART_DOUBLON_SECONDES,
  );
}

function alerteDoublon(ctx: ContexteControle, but: SaisieBut, autre: MatchBut, cible: CibleControle): Controle {
  return alerte(
    "DOUBLON_PROBABLE",
    `Doublon probable : deux buts de ${nomEquipe(ctx, but.equipeId)} à ${formatMmSs(but.tempsJeuSecondes)} et ${formatMmSs(autre.tempsJeuSecondes)}.`,
    cible,
  );
}

/** Pénalités du même joueur commencées avant `p` (ordre : temps, puis id). */
function penalitesAnterieures(p: SaisiePenalite & { id?: number }, penalites: MatchPenaliteActive[]) {
  return penalites.filter(
    (x) =>
      x.id !== p.id &&
      x.joueurId === p.joueurId &&
      x.equipeId === p.equipeId &&
      (x.tempsJeuDebut < p.tempsJeuDebut ||
        (x.tempsJeuDebut === p.tempsJeuDebut && p.id !== undefined && x.id < p.id)),
  );
}

/** Joueurs distincts de l'équipe pénalisés à l'instant `t` (la pénalité `p` comprise). */
function penalisesSimultanes(p: SaisiePenalite & { id?: number }, penalites: MatchPenaliteActive[]): number {
  const t = p.tempsJeuDebut;
  const joueurs = new Set<number>([p.joueurId]);
  for (const x of penalites) {
    if (x.id === p.id || x.equipeId !== p.equipeId) continue;
    if (t >= x.tempsJeuDebut && t - x.tempsJeuDebut < x.dureeSecondes) joueurs.add(x.joueurId);
  }
  return joueurs.size;
}

function alertesPenalite(
  p: SaisiePenalite & { id?: number },
  ctx: ContexteControle,
  autres: MatchPenaliteActive[],
  cible: CibleControle,
): Controle[] {
  const res: Controle[] = [];
  if (penalitesAnterieures(p, autres).length > 0) {
    res.push(
      alerte(
        "JOUEUR_DEJA_PENALISE",
        `${libelleJoueur(ctx, p.equipeId, p.joueurId)} (${nomEquipe(ctx, p.equipeId)}) a déjà été pénalisé dans ce match.`,
        cible,
      ),
    );
  }
  const n = penalisesSimultanes(p, autres);
  if (n > MAX_PENALISES_SIMULTANES) {
    res.push(
      alerte(
        "TROP_DE_PENALISES",
        `${n} joueurs de ${nomEquipe(ctx, p.equipeId)} pénalisés en même temps à ${formatMmSs(p.tempsJeuDebut)}.`,
        cible,
      ),
    );
  }
  return res;
}

/** Alerte « chrono arrêté avant 90 % du temps réglementaire » (null sinon). */
export function controleFinDeMatch(
  tempsEcouleSecondes: number,
  regles: Pick<ReglesMatch, "tempsReglementaireSecondes">,
): Controle | null {
  const max = regles.tempsReglementaireSecondes;
  if (max <= 0 || tempsEcouleSecondes >= SEUIL_FIN_DE_MATCH * max) return null;
  const pct = Math.floor((tempsEcouleSecondes / max) * 100);
  return alerte(
    "FIN_AVANT_90_POURCENT",
    `Chrono arrêté à ${formatMmSs(tempsEcouleSecondes)} sur ${formatMmSs(max)} (${pct} %), avant 90 % du temps réglementaire.`,
    null,
  );
}

const ORDRE_NIVEAU: Record<NiveauControle, number> = { bloquant: 0, alerte: 1 };

/** Contrôles du journal entier (onglet « Contrôles »), bloquants d'abord. */
export function controlerJournal(ctx: ContexteControle): Controle[] {
  const res: Controle[] = [];

  const buts = [...ctx.buts].sort((a, b) => a.tempsJeuSecondes - b.tempsJeuSecondes || a.id - b.id);
  for (const b of buts) {
    const cible: CibleControle = { type: "but", id: b.id };
    res.push(...blocagesBut(b, ctx, cible));
    const proche = butsProches(b, buts, b.id)[0];
    if (proche) res.push(alerteDoublon(ctx, b, proche, cible));
  }

  for (const p of ctx.penalites) {
    const cible: CibleControle = { type: "penalite", id: p.id };
    res.push(...blocagesPenalite(p, ctx, cible));
    res.push(...alertesPenalite(p, ctx, ctx.penalites, cible));
  }

  if (ctx.etat === "TERMINE") {
    const fin = controleFinDeMatch(ctx.tempsEcouleSecondes, ctx.regles);
    if (fin) res.push(fin);
  }

  return res.sort((a, b) => ORDRE_NIVEAU[a.niveau] - ORDRE_NIVEAU[b.niveau]);
}

/** Avant envoi d'un but (ajout, ou correction de `idCorrige`) : blocages et alertes qu'il déclencherait. */
export function validerBut(saisie: SaisieBut, ctx: ContexteControle, idCorrige?: number): Controle[] {
  const res = blocagesBut(saisie, ctx);
  const proche = butsProches(saisie, ctx.buts, idCorrige)[0];
  if (proche) res.push(alerteDoublon(ctx, saisie, proche, { type: "but", id: proche.id }));
  return res;
}

/** Avant envoi d'une pénalité (ajout, ou correction de `idCorrige`) : blocages et alertes. */
export function validerPenalite(saisie: SaisiePenalite, ctx: ContexteControle, idCorrige?: number): Controle[] {
  const autres = ctx.penalites.filter((p) => p.id !== idCorrige);
  return [...blocagesPenalite(saisie, ctx), ...alertesPenalite(saisie, ctx, autres, null)];
}

/** Pastille de l'onglet : rouge s'il y a un blocage, orange s'il n'y a que des alertes, verte sinon. */
export function niveauGlobal(controles: Controle[]): "rouge" | "orange" | "vert" {
  if (controles.some((c) => c.niveau === "bloquant")) return "rouge";
  if (controles.length > 0) return "orange";
  return "vert";
}
