import { useState } from "react";
import type { UseMutationResult } from "@tanstack/react-query";
import type {
  ActiviteCatalogue,
  ApercuGrille,
  CreneauActivite,
  EditionJour,
  GenererGrillePayload,
  ResultatGrille,
} from "../../../api/parametresSportifs";
import {
  creneauxDuJour,
  creneauxDureeObsolete,
  deduireParametresGrille,
  type GrilleObsolete,
} from "../../../utils/grilleCreneaux";
import GenerateurGrilleForm, { type ValeursInitialesGrille } from "./GenerateurGrilleForm";
import RecalageDureeBandeau from "./RecalageDureeBandeau";

type Cible = { activiteId: number; jourId: number; initiales?: ValeursInitialesGrille };

/**
 * Grilles de créneaux d'activité (spec planning-generation-grille-creneaux-
 * activite) : un tableau jours × activités avec l'action « Générer une grille »
 * par case, et le bandeau de recalage après un changement de durée.
 */
export default function GrillesCreneauxPanel({
  jours,
  activites,
  creneaux,
  nbPlacesMax,
  readOnly,
  apercuMutation,
  genererMutation,
}: {
  jours: EditionJour[];
  activites: ActiviteCatalogue[];
  creneaux: CreneauActivite[];
  nbPlacesMax: number;
  readOnly: boolean;
  apercuMutation: UseMutationResult<ApercuGrille, Error, GenererGrillePayload>;
  genererMutation: UseMutationResult<ResultatGrille, Error, GenererGrillePayload>;
}) {
  const [cible, setCible] = useState<Cible | null>(null);
  const joursTries = [...jours].sort((a, b) => a.numeroJour - b.numeroJour);

  const ouvrir = (c: Cible) => {
    apercuMutation.reset();
    genererMutation.reset();
    setCible(c);
  };

  const regenerer = (o: GrilleObsolete) => {
    const libres = creneauxDuJour(creneaux, o.activite.id, o.jour).filter((c) => c.statut === "LIBRE");
    const deduits = deduireParametresGrille(libres, o.activite);
    ouvrir({
      activiteId: o.activite.id,
      jourId: o.jour.id,
      initiales: { ...(deduits ?? {}), dureeMin: o.activite.dureeParEquipeMin, remplacerLibres: true },
    });
  };

  if (jours.length === 0 || activites.length === 0) {
    return (
      <div className="space-y-1">
        <h3 className="text-slate-200 font-medium text-sm">Grilles de créneaux</h3>
        <p className="text-xs text-slate-500">
          Définissez d'abord les jours de compétition et le catalogue d'activités.
        </p>
      </div>
    );
  }

  const activiteCible = cible ? activites.find((a) => a.id === cible.activiteId) : undefined;
  const jourCible = cible ? jours.find((j) => j.id === cible.jourId) : undefined;

  return (
    <div className="space-y-3">
      <h3 className="text-slate-200 font-medium text-sm">Grilles de créneaux</h3>
      {!readOnly && (
        <RecalageDureeBandeau obsoletes={creneauxDureeObsolete(activites, creneaux, jours)} onRegenerer={regenerer} />
      )}
      <div className="overflow-x-auto">
        <table aria-label="Grilles de créneaux" className="text-xs text-slate-300">
          <thead className="text-slate-500 text-left">
            <tr>
              <th className="py-1 pr-3">Activité</th>
              {joursTries.map((j) => (
                <th key={j.id} className="py-1 pr-3">
                  Jour {j.numeroJour}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activites.map((a) => (
              <tr key={a.id} className="border-t border-slate-800 align-top">
                <th scope="row" className="py-1 pr-3 text-left font-normal">
                  {a.label}
                  <span className="block text-slate-500">
                    {a.dureeParEquipeMin} min · {a.capaciteParallele} place(s)
                  </span>
                </th>
                {joursTries.map((j) => {
                  const duJour = creneauxDuJour(creneaux, a.id, j);
                  const confirmes = duJour.filter((c) => c.statut === "CONFIRME").length;
                  return (
                    <td key={j.id} className="py-1 pr-3">
                      <span className="block">
                        {duJour.length - confirmes} libre(s){confirmes > 0 && `, ${confirmes} confirmé(s)`}
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => ouvrir({ activiteId: a.id, jourId: j.id })}
                          aria-label={`Générer une grille — ${a.label}, jour ${j.numeroJour}`}
                          className="text-blue-400 hover:text-blue-300 underline"
                        >
                          Générer une grille
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!readOnly && cible && activiteCible && jourCible && (
        <GenerateurGrilleForm
          key={`${cible.activiteId}-${cible.jourId}-${JSON.stringify(cible.initiales ?? {})}`}
          activite={activiteCible}
          jour={jourCible}
          nbPlacesMax={nbPlacesMax}
          initiales={cible.initiales}
          apercuMutation={apercuMutation}
          genererMutation={genererMutation}
          onFermer={() => setCible(null)}
        />
      )}
    </div>
  );
}
