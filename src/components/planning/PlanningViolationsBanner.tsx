import { useState } from "react";
import type { ViolationPlanning, ViolationType } from "../../api/planning";
import {
  LIBELLE_TYPE,
  compterParGravite,
  grouperViolations,
} from "../../utils/violationsPlanning";
import { ciblesDeViolation } from "../../utils/ajustementPlanning";

type Props = {
  violations: string[];
  /**
   * Violations structurées (spec planning-violations-3, S12). Absentes d'un
   * back plus ancien : affichage texte d'avant la feature.
   */
  details?: ViolationPlanning[];
  selectionId?: string | null;
  onSelect?: (id: string | null) => void;
  /**
   * Spec planning-violations-4 (J13) : bouton « Corriger » sur chaque violation
   * qui porte sur un match ou une activité.
   */
  onCorriger?: (v: ViolationPlanning) => void;
};

const COULEURS = {
  bloquante: {
    ligne: "text-red-300 hover:bg-red-900/40",
    selection: "bg-red-800/60 text-red-100 ring-1 ring-red-400",
    titre: "text-red-400",
  },
  avertissement: {
    ligne: "text-amber-300 hover:bg-amber-900/40",
    selection: "bg-amber-800/60 text-amber-100 ring-1 ring-amber-400",
    titre: "text-amber-400",
  },
} as const;

function pluriel(n: number, singulier: string): string {
  return `${n} ${singulier}${n > 1 ? "s" : ""}`;
}

export default function PlanningViolationsBanner({
  violations,
  details,
  selectionId = null,
  onSelect,
  onCorriger,
}: Props) {
  const [replies, setReplies] = useState<Set<ViolationType>>(new Set());

  if (violations.length === 0) {
    return (
      <div className="text-emerald-400 text-xs px-3 py-2 rounded bg-emerald-900/30 border border-emerald-700">
        Aucune violation de contrainte.
      </div>
    );
  }

  if (!details) {
    // Repli : back sans violations structurées (rendu d'avant la feature).
    return (
      <div className="px-3 py-2 rounded bg-red-900/30 border border-red-700 space-y-1">
        <p className="text-red-400 text-xs font-medium">
          {violations.length} violation(s)
        </p>
        <ul className="text-red-300 text-xs list-disc list-inside space-y-0.5">
          {violations.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      </div>
    );
  }

  const { bloquantes, avertissements } = compterParGravite(details);
  const basculer = (type: ViolationType) =>
    setReplies((prec) => {
      const suivant = new Set(prec);
      if (suivant.has(type)) suivant.delete(type);
      else suivant.add(type);
      return suivant;
    });

  return (
    <div
      className={`px-3 py-2 rounded border space-y-2 ${
        bloquantes > 0
          ? "bg-red-900/30 border-red-700"
          : "bg-amber-900/20 border-amber-700"
      }`}
    >
      <p
        className={`text-xs font-medium ${bloquantes > 0 ? "text-red-400" : "text-amber-400"}`}
      >
        {details.length} violation(s) : {pluriel(bloquantes, "bloquante")},{" "}
        {pluriel(avertissements, "avertissement")}
      </p>
      {grouperViolations(details).map((groupe) => {
        const ouvert = !replies.has(groupe.type);
        const couleurs = COULEURS[groupe.gravite];
        const idListe = `violations-${groupe.type}`;
        return (
          <section key={groupe.type} data-type={groupe.type}>
            <button
              type="button"
              aria-expanded={ouvert}
              aria-controls={idListe}
              onClick={() => basculer(groupe.type)}
              className={`text-xs font-semibold ${couleurs.titre}`}
            >
              {ouvert ? "▾" : "▸"} {LIBELLE_TYPE[groupe.type]} (
              {groupe.violations.length})
            </button>
            {ouvert && (
              <ul id={idListe} className="mt-1 space-y-0.5">
                {groupe.violations.map((v) => {
                  const selectionnee = v.id === selectionId;
                  return (
                    <li key={v.id} className="flex items-start gap-1">
                      <button
                        type="button"
                        aria-label={v.message}
                        aria-pressed={selectionnee}
                        data-violation-id={v.id}
                        data-gravite={v.gravite}
                        onClick={() => onSelect?.(selectionnee ? null : v.id)}
                        className={`flex-1 text-left text-xs px-2 py-0.5 rounded ${
                          selectionnee ? couleurs.selection : couleurs.ligne
                        }`}
                      >
                        {v.message}
                      </button>
                      {onCorriger && ciblesDeViolation(v).length > 0 && (
                        // Bouton frère de la ligne, jamais imbriqué (J13).
                        <button
                          type="button"
                          aria-label={`Corriger : ${v.message}`}
                          onClick={() => onCorriger(v)}
                          className="shrink-0 text-xs px-2 py-0.5 rounded border border-slate-600 text-slate-200 hover:bg-slate-700"
                        >
                          Corriger
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
