import type { PresentationArticle } from "../api/presentation";
import type { JourStructure, StructureTournoi } from "../api/tournoi";
import type { ContentLang } from "./presentationContent";
import { normaliserRecherche } from "./recherche";
import {
  libelleJourStructure,
  resolveTokens,
  type PresentationTokens,
} from "./presentationTokens";

/**
 * Contrôle de cohérence entre le texte de présentation et la formule du tournoi
 * (spec ux-infos-coherence-avec-formule R2 / R2 bis / CA2, Arch D4). Fonction pure,
 * non bloquante : elle signale, l'organisateur décide.
 *
 * Volontairement prudente (décision journalisée) : on préfère manquer un cas que
 * produire de fausses alertes qui feraient ignorer le bandeau.
 */

export type TypeIncoherence =
  | "JOUR_INEXISTANT"
  | "ACTIVITE_HORS_JOUR"
  | "HEURES"
  | "COMPETITION_3V3"
  | "NB_MATCHS";

/** Champs texte d'un article contrôlés, en français puis en anglais. */
export const CHAMPS_TEXTE = [
  "surtitre",
  "titre",
  "titreAccroche",
  "descriptionCourte",
  "description",
  "faits",
  "surtitreEn",
  "titreEn",
  "titreAccrocheEn",
  "descriptionCourteEn",
  "descriptionEn",
  "faitsEn",
] as const satisfies readonly (keyof PresentationArticle)[];

export type ChampTexte = (typeof CHAMPS_TEXTE)[number];

export type Incoherence = {
  type: TypeIncoherence;
  articleId: number;
  /** « Challenge / Présentation » : groupe et titre de l'article. */
  articleTitre: string;
  champ: ChampTexte;
  langue: ContentLang;
  /** Phrase fautive, tronquée. */
  extrait: string;
  /** « 21:00 ≠ 21:35 (fin du samedi) » */
  message: string;
};

const LONGUEUR_EXTRAIT = 160;

/**
 * Forme composée (NFC) et apostrophe droite (« jusqu’à » → « jusqu'à ») : casse
 * conservée, car « J2 » ne se lit qu'en majuscule.
 */
function texteCompose(texte: string): string {
  return texte.normalize("NFC").replace(/’/g, "'");
}

/**
 * Minuscules sans accents, via l'implémentation unique de utils/recherche.ts. Sur un
 * texte composé, chaque caractère accentué devient une seule lettre : les index restent
 * alignés sur texteCompose() (les mentions de jour et les plages sont repérées sur l'un
 * ou l'autre).
 */
function normaliser(texte: string): string {
  return normaliserRecherche(texteCompose(texte));
}

function texteBrut(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

function phrases(texte: string): string[] {
  return texte
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function extrait(phrase: string): string {
  return phrase.length > LONGUEUR_EXTRAIT
    ? `${phrase.slice(0, LONGUEUR_EXTRAIT - 1)}…`
    : phrase;
}

function echapper(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------- jours

type MentionJour = { index: number; numero: number };

const ORDINAUX: [RegExp, number][] = [
  [/\b(?:premier|1er|1re|first|1st) jour\b|\bfirst day\b/g, 1],
  [
    /\b(?:deuxieme|second|seconde|2e|2eme) jour\b|\bsecond day\b|\b2nd day\b/g,
    2,
  ],
  [/\b(?:troisieme|3e|3eme) jour\b|\bthird day\b|\b3rd day\b/g, 3],
];

/**
 * « Jour 2 », « J2 », « J 2 », « Day 2 » : numéros explicites. Un nombre suivi d'une
 * heure (« the second day 8:00 », « jour 9h ») est une heure, pas un numéro de jour.
 */
function numerosExplicites(texte: string): MentionJour[] {
  const out: MentionJour[] = [];
  for (const m of texte.matchAll(
    /\b(?:[Jj]our|[Dd]ay)\s+(\d{1,2})\b(?!\s*[:h]\d)|\bJ ?(\d{1,2})\b(?!\s*[:h]\d)/g,
  )) {
    out.push({ index: m.index ?? 0, numero: Number(m[1] ?? m[2]) });
  }
  return out;
}

/** Toutes les mentions de jour d'une phrase : explicites, noms de jour, ordinaux. */
function mentionsJours(
  texte: string,
  norm: string,
  jours: JourStructure[],
): MentionJour[] {
  const out = numerosExplicites(texte);
  for (const jour of jours) {
    const noms = new Set(
      (["fr", "en"] as const)
        .map((l) => normaliser(libelleJourStructure(jour, l)))
        .filter(Boolean),
    );
    for (const nom of noms) {
      for (const m of norm.matchAll(
        new RegExp(`\\b${echapper(nom)}\\b`, "g"),
      )) {
        out.push({ index: m.index ?? 0, numero: jour.numero });
      }
    }
  }
  for (const [re, numero] of ORDINAUX) {
    for (const m of norm.matchAll(re))
      out.push({ index: m.index ?? 0, numero });
  }
  return out.sort((a, b) => a.index - b.index);
}

function nomJour(jour: JourStructure): string {
  return libelleJourStructure(jour, "fr").toLowerCase();
}

// ---------------------------------------------------------------- heures

const PLAGE =
  /\b(\d{1,2})\s*[:h]\s*(\d{2})?\s*(?:a|-|–|—|to|until|till)\s*(\d{1,2})\s*[:h]\s*(\d{2})?\b/g;

/** Caractères entre le début de la mention du jour et le début de la plage. */
const DISTANCE_JOUR_PLAGE = 40;

function hhmm(h: string, m: string | undefined): string {
  return `${h.padStart(2, "0")}:${m ?? "00"}`;
}

// ---------------------------------------------------------------- contrôle

type Contexte = {
  structure: StructureTournoi;
  joursParNumero: Map<number, JourStructure>;
};

type Constat = { type: TypeIncoherence; message: string };

function controlerPhrase(original: string, ctx: Contexte): Constat[] {
  const { structure, joursParNumero } = ctx;
  const texte = texteCompose(original);
  const norm = normaliser(original);
  const constats: Constat[] = [];
  const nbJours = structure.jours.length;

  // 1. Jour N inexistant (toujours actif).
  if (nbJours > 0) {
    for (const m of numerosExplicites(texte)) {
      if (m.numero > nbJours) {
        constats.push({
          type: "JOUR_INEXISTANT",
          message: `Jour ${m.numero} annoncé, le tournoi compte ${nbJours} jour${nbJours > 1 ? "s" : ""}`,
        });
      }
    }
  }

  const mentions = mentionsJours(texte, norm, structure.jours).filter((m) =>
    joursParNumero.has(m.numero),
  );

  // 2. Plages horaires d'un jour (toujours actif : les jours sont publics). Seule une plage
  // qui suit de près la mention du jour (« du samedi 29 mai 2027 de 9:00 à 21:00 ») est
  // comparée : « samedi, challenge de 8:10 à 12:00 » ne décrit pas les bornes du jour.
  if (mentions.length > 0) {
    for (const p of norm.matchAll(PLAGE)) {
      const pos = p.index ?? 0;
      const precedente = [...mentions].reverse().find((m) => m.index < pos);
      if (!precedente || pos - precedente.index > DISTANCE_JOUR_PLAGE) continue;
      const jour = joursParNumero.get(precedente.numero)!;
      const debut = hhmm(p[1], p[2]);
      const fin = hhmm(p[3], p[4]);
      if (debut !== jour.heureDebut) {
        constats.push({
          type: "HEURES",
          message: `${debut} ≠ ${jour.heureDebut} (début du ${nomJour(jour)})`,
        });
      }
      if (fin !== jour.heureFin) {
        constats.push({
          type: "HEURES",
          message: `${fin} ≠ ${jour.heureFin} (fin du ${nomJour(jour)})`,
        });
      }
    }
  }

  if (!structure.planningPublie) return constats;

  // 3. Activité annoncée un jour où elle n'est pas planifiée.
  if (mentions.length > 0) {
    for (const activite of structure.activites) {
      const label = normaliser(activite.label).trim();
      if (!label || !new RegExp(`\\b${echapper(label)}\\b`).test(norm))
        continue;
      // R2 bis : les finales individuelles du challenge se jouent le dimanche, hors créneau planifié.
      if (label.includes("challenge") && /\bfinal/.test(norm)) continue;
      const signales = new Set<number>();
      for (const m of mentions) {
        const jour = joursParNumero.get(m.numero)!;
        if (activite.jours.includes(jour.code) || signales.has(m.numero))
          continue;
        signales.add(m.numero);
        const prevus = activite.jours
          .map((c) => structure.jours.find((j) => j.code === c))
          .filter((j): j is JourStructure => j != null)
          .map(nomJour);
        constats.push({
          type: "ACTIVITE_HORS_JOUR",
          message: `${activite.label} annoncé le ${nomJour(jour)}, planifié ${
            prevus.length > 0 ? `le ${prevus.join(" et le ")}` : "aucun jour"
          }`,
        });
      }
    }
  }

  // 4. 3v3 sans compétition 3v3.
  if (
    /\b3\s*(?:v|vs|x|contre|on|against)\s*3\b/.test(norm) &&
    !structure.competitions.some((c) => c.type === "3v3")
  ) {
    constats.push({
      type: "COMPETITION_3V3",
      message: "3v3 annoncé, aucune compétition 3v3 planifiée",
    });
  }

  // 5. Nombre de matchs annoncé hors [min, max].
  const garantis = structure.matchsParEquipe;
  if (
    garantis &&
    /\b(?:minimum|maximum|au moins|jusqu'?a|garanti|at least|up to|guaranteed)/.test(
      norm,
    )
  ) {
    for (const m of norm.matchAll(
      /\b(\d{1,2})\s+(?:matchs?|matches|games?)\b/g,
    )) {
      const n = Number(m[1]);
      if (n < garantis.min || n > garantis.max) {
        const attendu =
          garantis.min === garantis.max
            ? `${garantis.min}`
            : `${garantis.min} à ${garantis.max}`;
        constats.push({
          type: "NB_MATCHS",
          message: `${n} matchs annoncés, la formule en garantit ${attendu}`,
        });
      }
    }
  }

  return constats;
}

function titreArticle(a: PresentationArticle): string {
  const titre =
    a.titre.trim() ||
    a.titreEn.trim() ||
    a.surtitre.trim() ||
    `Article ${a.id}`;
  return a.groupe.trim() ? `${a.groupe} / ${titre}` : titre;
}

/**
 * Incohérences de tous les articles. `tokens` par langue : un texte à jetons
 * ({{jour1.heureFin}}) est résolu avant contrôle, il ne déclenche donc pas d'alerte.
 */
export function controlerCoherence(
  articles: PresentationArticle[],
  structure: StructureTournoi,
  tokens: Record<ContentLang, PresentationTokens>,
): Incoherence[] {
  const ctx: Contexte = {
    structure,
    joursParNumero: new Map(structure.jours.map((j) => [j.numero, j])),
  };
  const vus = new Set<string>();
  const out: Incoherence[] = [];
  for (const article of [...articles].sort(
    (a, b) => a.groupeOrdre - b.groupeOrdre || a.ordre - b.ordre,
  )) {
    for (const champ of CHAMPS_TEXTE) {
      const valeur = article[champ];
      if (typeof valeur !== "string" || !valeur.trim()) continue;
      const langue: ContentLang = champ.endsWith("En") ? "en" : "fr";
      const texte = texteBrut(resolveTokens(valeur, tokens[langue]));
      for (const phrase of phrases(texte)) {
        for (const c of controlerPhrase(phrase, ctx)) {
          const cle = `${article.id}|${champ}|${c.type}|${c.message}`;
          if (vus.has(cle)) continue;
          vus.add(cle);
          out.push({
            ...c,
            articleId: article.id,
            articleTitre: titreArticle(article),
            champ,
            langue,
            extrait: extrait(phrase),
          });
        }
      }
    }
  }
  return out;
}
