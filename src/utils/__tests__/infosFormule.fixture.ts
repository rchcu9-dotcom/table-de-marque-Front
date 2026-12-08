import type { PresentationArticle } from "../../api/presentation";
import type { StructureTournoi } from "../../api/tournoi";

/**
 * Structure publique de l'édition 2027 telle que décrite par la spec
 * ux-infos-coherence-avec-formule (§1, CA1) : samedi 29 mai 09:00–21:35,
 * dimanche 30 mai 08:00–17:00, challenge le samedi seulement, 6 à 7 matchs.
 */
export function structure2027(
  partial: Partial<StructureTournoi> = {},
): StructureTournoi {
  return {
    editionId: 27,
    planningPublie: true,
    challenge: true,
    jours: [
      {
        code: "J2",
        numero: 2,
        date: "2027-05-30",
        libelle: "Dimanche",
        heureDebut: "08:00",
        heureFin: "17:00",
        typeJournee: "5V5",
      },
      {
        code: "J1",
        numero: 1,
        date: "2027-05-29",
        libelle: "Samedi",
        heureDebut: "09:00",
        heureFin: "21:35",
        typeJournee: "5V5",
      },
    ],
    competitions: [
      {
        type: "5v5",
        dureeMatchMin: 13,
        dureeMatchFinaleMin: 15,
        jours: ["J1", "J2"],
      },
    ],
    activites: [
      { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
      { id: 2, label: "Repas", dureeParEquipeMin: 30, jours: ["J1", "J2"] },
    ],
    phases: [
      { id: 2, nom: "Phases finales", ordre: 2, jours: ["J2"], groupes: [] },
      { id: 1, nom: "Brassage", ordre: 1, jours: ["J1"], groupes: [] },
    ],
    matchsParEquipe: { min: 6, max: 7 },
    ...partial,
  };
}

/** Structure avant publication du planning : seuls les jours sont exposés. */
export function structureNonPubliee(): StructureTournoi {
  return structure2027({
    planningPublie: false,
    challenge: false,
    competitions: [],
    activites: [],
    phases: [],
    matchsParEquipe: null,
  });
}

let prochainId = 100;

export function article(
  partial: Partial<PresentationArticle> = {},
): PresentationArticle {
  const id = partial.id ?? prochainId++;
  return {
    id,
    groupe: "Présentation",
    groupeEn: "Presentation",
    surtitre: "",
    surtitreEn: "",
    titre: "Informations",
    titreEn: "Information",
    description: "",
    descriptionEn: "",
    faits: "",
    faitsEn: "",
    titreAccroche: "",
    titreAccrocheEn: "",
    descriptionCourte: "",
    descriptionCourteEn: "",
    imageUrl: null,
    lienUrl: null,
    lieu: null,
    mapsQuery: null,
    ordre: 1,
    groupeOrdre: 1,
    groupeDureeMs: 0,
    ...partial,
  } as PresentationArticle;
}

/** Phrase du texte éditorial 2027 relevée par la spec (§1, CA2). */
export const TEXTE_DATES_2027 =
  "<p>Le tournoi se déroulera du Samedi 29 mai 2027 de 9:00 à 21:00 et du Dimanche 30 mai 2027 de 8:00 à 17:00.</p>";

/** Texte challenge corrigé en base de test (R2 bis) : finales individuelles le dimanche. */
export const TEXTE_FINALES_DIMANCHE =
  "Dimanche, les finales individuelles du challenge (vitesse et gardiens) se jouent sur la petite glace pendant les surfaçages de la grande glace ; le troisième surfaçage du dimanche a lieu vers 14:40.";
