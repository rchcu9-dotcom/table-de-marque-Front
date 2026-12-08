import type {
  ElementPlanning,
  ViolationGravite,
  ViolationPlanning,
  ViolationType,
} from "../api/planning";

/**
 * Violations du planning structurées (spec planning-violations-3, S13) :
 * fonctions pures de regroupement et d'indexation ; les composants ne font
 * qu'afficher.
 */

/**
 * Clé d'un élément du planning (S5), identique au back
 * (`back/src/planning/application/services/violations-libelles.ts`) : relie
 * une violation aux barres du Gantt. Un match a la même clé sur ses lignes
 * d'équipe et sur sa ligne de glace.
 */
export function cleElement(e: ElementPlanning): string {
  switch (e.kind) {
    case "match":
      return `m:${e.numMatch}`;
    case "activite":
      return `a:${e.creneauId}:${e.equipeRef}`;
    case "surfacage":
      return `s:${e.jour}:${e.patinoire}:${new Date(e.debut).toISOString()}`;
  }
}

/** Ordre d'affichage des groupes (S12) : bloquants d'abord. */
export const ORDRE_TYPES: ViolationType[] = [
  "CHEVAUCHEMENT",
  "PATINOIRE",
  "DEPENDANCE",
  "EQUIPES_FICTIVES",
  "DELAI",
  "HORS_HORAIRES",
  "CONFLIT_POSSIBLE",
];

export const LIBELLE_TYPE: Record<ViolationType, string> = {
  CHEVAUCHEMENT: "Chevauchements",
  PATINOIRE: "Patinoires",
  DEPENDANCE: "Dépendances",
  EQUIPES_FICTIVES: "Équipes fictives",
  DELAI: "Délais insuffisants",
  HORS_HORAIRES: "Hors horaires",
  CONFLIT_POSSIBLE: "Conflits possibles selon classement",
};

export type GroupeViolations = {
  type: ViolationType;
  gravite: ViolationGravite;
  violations: ViolationPlanning[];
};

/** Un groupe par type présent, dans `ORDRE_TYPES` ; ordre du back à l'intérieur. */
export function grouperViolations(
  violations: ViolationPlanning[],
): GroupeViolations[] {
  return ORDRE_TYPES.flatMap((type) => {
    const duType = violations.filter((v) => v.type === type);
    return duType.length > 0
      ? [{ type, gravite: duType[0].gravite, violations: duType }]
      : [];
  });
}

export function compterParGravite(violations: ViolationPlanning[]): {
  bloquantes: number;
  avertissements: number;
} {
  const bloquantes = violations.filter((v) => v.gravite === "bloquante").length;
  return { bloquantes, avertissements: violations.length - bloquantes };
}

/** Index clé d'élément → violations qui le concernent (marqueurs du Gantt). */
export function violationsParCle(
  violations: ViolationPlanning[],
): Map<string, ViolationPlanning[]> {
  const index = new Map<string, ViolationPlanning[]>();
  for (const v of violations) {
    for (const cle of new Set(v.elements.map(cleElement))) {
      if (!index.has(cle)) index.set(cle, []);
      index.get(cle)!.push(v);
    }
  }
  return index;
}
