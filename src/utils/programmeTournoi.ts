import type { StructureTournoi } from "../api/tournoi";
import type { ContentLang } from "./presentationContent";
import { dateCourteJour, libelleJourStructure } from "./presentationTokens";
import { PROGRAMME_TOURNOI_LABELS } from "./programmeTournoiLabels";

/**
 * Bloc « Programme » non éditable, construit depuis GET /tournoi/structure
 * (spec ux-infos-coherence-avec-formule R1 / CA1, Arch D3). Fonction pure.
 */

export type LigneProgramme = { cle: string; libelle: string; valeur: string };

export type ProgrammeTournoi = {
  /** « Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00 » */
  jours: string;
  /** Compétitions, phases, activités, matchs par équipe (dans cet ordre). */
  lignes: LigneProgramme[];
};

export function construireProgramme(
  s: StructureTournoi | null | undefined,
  lang: ContentLang,
): ProgrammeTournoi | null {
  if (!s || s.jours.length === 0) return null;
  const labels = PROGRAMME_TOURNOI_LABELS[lang];
  const joursTries = [...s.jours].sort((a, b) => a.numero - b.numero);

  const jours = joursTries
    .map((j) =>
      [
        libelleJourStructure(j, lang),
        dateCourteJour(j, lang),
        `${j.heureDebut}–${j.heureFin}`,
      ]
        .filter(Boolean)
        .join(" "),
    )
    .join(" · ");

  if (!s.planningPublie) return { jours, lignes: [] };

  // Code jour → « samedi » / « Saturday » (dans le corps d'une ligne).
  const nomJour = new Map(
    joursTries.map((j) => {
      const libelle = libelleJourStructure(j, lang);
      return [j.code, lang === "fr" ? libelle.toLowerCase() : libelle];
    }),
  );
  const listeJours = (codes: string[]) =>
    codes.map((c) => nomJour.get(c) ?? c).join(labels.separateurListe);

  const lignes: LigneProgramme[] = [];

  for (const c of s.competitions) {
    const joursCompetition = listeJours(c.jours);
    lignes.push({
      cle: `competition-${c.type}`,
      libelle: c.type,
      valeur: [
        labels.dureeMatchs(c.dureeMatchMin, c.dureeMatchFinaleMin),
        joursCompetition,
      ]
        .filter(Boolean)
        .join(" — "),
    });
  }

  const phases = [...s.phases].sort((a, b) => a.ordre - b.ordre);
  if (phases.length > 0) {
    lignes.push({
      cle: "phases",
      libelle: labels.phases,
      valeur: phases
        .map((p) =>
          p.jours.length > 0
            ? `${p.nom}${labels.deuxPoints}${listeJours(p.jours)}`
            : p.nom,
        )
        .join(" · "),
    });
  }

  if (s.activites.length > 0) {
    lignes.push({
      cle: "activites",
      libelle: labels.activites,
      valeur: s.activites
        .map((a) =>
          a.jours.length > 0
            ? `${a.label}${labels.deuxPoints}${listeJours(a.jours)}`
            : a.label,
        )
        .join(" · "),
    });
  }

  if (s.matchsParEquipe) {
    lignes.push({
      cle: "matchs-par-equipe",
      libelle: labels.matchsParEquipe,
      valeur: labels.matchsGarantis(
        s.matchsParEquipe.min,
        s.matchsParEquipe.max,
      ),
    });
  }

  return { jours, lignes };
}
