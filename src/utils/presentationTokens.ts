import type { Edition } from "../api/types/inscription.types";
import type { PresentationStaticInfo } from "../config/presentationStaticInfo";
import type { JourStructure, StructureTournoi } from "../api/tournoi";
import type { ContentLang } from "./presentationContent";

export type PresentationTokens = Record<string, string>;

const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
});

function formatDates(edition: Edition | null): string {
  if (!edition) return "";
  try {
    const debut = DATE_FORMAT.format(new Date(edition.dateDebut));
    const fin = DATE_FORMAT.format(new Date(edition.dateFinDebut));
    return debut === fin ? debut : `${debut} - ${fin}`;
  } catch {
    return "";
  }
}

/**
 * Assemble les tokens {{...}} de la maquette à partir de l'édition en cours
 * (déjà publique via GET /inscription/edition/courante) et d'une config
 * statique front pour les valeurs sans champ backend (voir decisions.json).
 */
export function buildPresentationTokens(
  edition: Edition | null,
  staticInfo: PresentationStaticInfo,
): PresentationTokens {
  return {
    ville: staticInfo.ville,
    lieu: staticInfo.lieu,
    clubNom: staticInfo.clubNom,
    fraisCaution: staticInfo.fraisCaution,
    formatMatch: staticInfo.formatMatch,
    nomTournoi: edition?.nom ?? "",
    dates: formatDates(edition),
    nbEquipesMax: edition ? String(edition.nbPlacesMax) : "",
    fraisInscription: edition ? `${edition.fraisInscription} €` : "",
    prixRepas: edition ? `${edition.prixRepas} €` : "",
    anneeAge: edition?.anneesAge?.length ? edition.anneesAge.join(" / ") : "",
  };
}

/** Date calendaire YYYY-MM-DD lue à midi UTC : jamais décalée d'un jour par le fuseau. */
function dateCalendaire(iso: string): Date | null {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const LOCALE: Record<ContentLang, string> = { fr: "fr-FR", en: "en-GB" };

/** « Samedi » / « Saturday » : libellé du back en français, calculé depuis la date en anglais. */
export function libelleJourStructure(
  jour: JourStructure,
  lang: ContentLang,
): string {
  if (lang === "fr" && jour.libelle) return jour.libelle;
  const d = dateCalendaire(jour.date);
  if (!d) return jour.libelle;
  const nom = new Intl.DateTimeFormat(LOCALE[lang], {
    weekday: "long",
    timeZone: "UTC",
  }).format(d);
  return nom.charAt(0).toUpperCase() + nom.slice(1);
}

/** « 29 mai » / « 29 May ». */
export function dateCourteJour(jour: JourStructure, lang: ContentLang): string {
  const d = dateCalendaire(jour.date);
  if (!d) return "";
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(d);
}

/**
 * Jetons tirés de GET /tournoi/structure (spec ux-infos-coherence-avec-formule R3, Arch D2) :
 * jourN.libelle, jourN.date, jourN.heureDebut, jourN.heureFin, nbJours, nbMatchsMin,
 * nbMatchsMax, dureeMatch5v5. Valeur vide quand la donnée manque : resolveTokens laisse
 * alors le jeton brut, ce qui le signale à l'organisateur.
 */
export function buildStructureTokens(
  structure: StructureTournoi | null | undefined,
  lang: ContentLang,
): PresentationTokens {
  if (!structure) return {};
  const matchs = structure.matchsParEquipe ?? null;
  const duree5v5 = structure.competitions.find(
    (c) => c.type === "5v5",
  )?.dureeMatchMin;
  const tokens: PresentationTokens = {
    nbJours: structure.jours.length > 0 ? String(structure.jours.length) : "",
    nbMatchsMin: matchs ? String(matchs.min) : "",
    nbMatchsMax: matchs ? String(matchs.max) : "",
    dureeMatch5v5: duree5v5 != null ? String(duree5v5) : "",
  };
  [...structure.jours]
    .sort((a, b) => a.numero - b.numero)
    .forEach((jour) => {
      const cle = `jour${jour.numero}`;
      const libelle = libelleJourStructure(jour, lang);
      const date = dateCourteJour(jour, lang);
      tokens[`${cle}.libelle`] = libelle;
      // « samedi 29 mai » (minuscule en français, dans le corps d'une phrase) / « Saturday 29 May ».
      tokens[`${cle}.date`] = [
        lang === "fr" ? libelle.toLowerCase() : libelle,
        date,
      ]
        .filter(Boolean)
        .join(" ");
      tokens[`${cle}.heureDebut`] = jour.heureDebut;
      tokens[`${cle}.heureFin`] = jour.heureFin;
    });
  return tokens;
}

// Le point est admis pour les jetons de la structure ({{jour1.date}}, Arch D2).
const TOKEN_REGEX = /\{\{\s*([\w.]+)\s*\}\}/g;

/** Ne jette jamais : un token inconnu ou une valeur vide reste affiché tel quel plutôt que de casser le rendu. */
export function resolveTokens(
  text: string,
  tokens: PresentationTokens,
): string {
  return text.replace(TOKEN_REGEX, (full, key: string) =>
    Object.prototype.hasOwnProperty.call(tokens, key) && tokens[key]
      ? tokens[key]
      : full,
  );
}
