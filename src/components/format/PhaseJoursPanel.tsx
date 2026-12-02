import { useState } from 'react';
import type { FormatGraphe, FormatPhase } from '../../api/formatGraphe';
import type { EditionJour } from '../../api/parametresSportifs';
import { libelleJour, NB_TOURS_MAX, resumeToursPhase } from '../../utils/toursPhase';

/**
 * Jours de chaque phase et tours de poule joués chaque jour (spec
 * planning-phase-sur-plusieurs-jours, P11). Panneau séparé du canevas : il
 * gère lui-même la lecture seule (champs désactivés) au lieu du gel CSS.
 * Aucune répartition automatique n'est calculée ici : elle est faite à la
 * simulation.
 */

type Props = {
  graphe: FormatGraphe;
  jours: EditionJour[];
  readOnly: boolean;
  onAssocier: (phaseId: number, editionJourId: number) => void;
  onDissocier: (phaseId: number, editionJourId: number) => void;
  onModifierTours: (
    phaseId: number,
    editionJourId: number,
    nbTours: number | null,
  ) => void;
};

export default function PhaseJoursPanel({
  graphe,
  jours,
  readOnly,
  onAssocier,
  onDissocier,
  onModifierTours,
}: Props) {
  const phases = [...graphe.phases].sort((a, b) => a.ordre - b.ordre);
  const joursTries = [...jours].sort((a, b) => a.numeroJour - b.numeroJour);

  if (phases.length === 0) return null;

  return (
    <section
      aria-label="Jours des phases"
      className="bg-slate-900 border border-slate-700 rounded-lg p-4 space-y-4"
    >
      <h2 className="text-slate-100 text-sm font-semibold">Jours des phases</h2>
      {joursTries.length === 0 ? (
        <p className="text-sm text-slate-400">
          Aucun jour de compétition défini pour cette édition (paramètres sportifs).
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {phases.map((phase) => (
            <PhaseJours
              key={phase.id}
              phase={phase}
              graphe={graphe}
              jours={joursTries}
              desactive={readOnly}
              readOnly={readOnly}
              onAssocier={onAssocier}
              onDissocier={onDissocier}
              onModifierTours={onModifierTours}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PhaseJours({
  phase,
  graphe,
  jours,
  desactive,
  readOnly,
  onAssocier,
  onDissocier,
  onModifierTours,
}: {
  phase: FormatPhase;
  graphe: FormatGraphe;
  jours: EditionJour[];
  desactive: boolean;
  readOnly: boolean;
  onAssocier: Props['onAssocier'];
  onDissocier: Props['onDissocier'];
  onModifierTours: Props['onModifierTours'];
}) {
  const resume = resumeToursPhase(graphe, phase.id);
  const avecPoules = resume.poules.length > 0;
  const nbToursParJour = new Map(
    (phase.jours ?? []).map((j) => [j.editionJourId, j.nbTours]),
  );
  const estAssocie = (jourId: number) => phase.joursIds.includes(jourId);
  const nbAssocies = jours.filter((j) => estAssocie(j.id)).length;

  return (
    <section
      aria-label={`Jours de la phase ${phase.nom}`}
      className="border border-slate-700 rounded-lg p-3 space-y-2"
    >
      <h3 className="text-slate-200 text-sm font-semibold">{phase.nom}</h3>
      <ul className="space-y-1">
        {jours.map((jour) => {
          const associe = estAssocie(jour.id);
          const libelle = libelleJour(jour);
          return (
            <li key={jour.id} className="flex items-center gap-3 text-sm">
              <label className="flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={associe}
                  disabled={desactive}
                  onChange={(e) =>
                    e.target.checked
                      ? onAssocier(phase.id, jour.id)
                      : onDissocier(phase.id, jour.id)
                  }
                />
                {libelle}
              </label>
              {avecPoules && associe && (
                <ChampTours
                  key={`${jour.id}-${nbToursParJour.get(jour.id) ?? 'auto'}`}
                  label={`Tours le J${jour.numeroJour}`}
                  valeur={nbToursParJour.get(jour.id) ?? null}
                  desactive={desactive}
                  onValider={(nb) => onModifierTours(phase.id, jour.id, nb)}
                />
              )}
            </li>
          );
        })}
      </ul>

      {avecPoules && (
        <div className="text-xs text-slate-400 space-y-1">
          <p>
            {resume.poules
              .map((p) => `${p.nom} : ${p.nbEquipes} équipes → ${p.nbTours} tours`)
              .join(' ; ')}
          </p>
          {nbAssocies > 0 &&
            (resume.totalSaisi === null ? (
              <p>
                {resume.totalTours} tours, réparti automatiquement à la simulation.
              </p>
            ) : (
              <p>
                Tours saisis : {resume.totalSaisi} / {resume.totalTours}
              </p>
            ))}
          {!resume.coherent && (
            <p role="status" className="text-amber-400">
              {`Somme des tours saisis (${resume.totalSaisi}) différente du nombre de tours de la phase (${resume.totalTours}) : la simulation sera refusée.`}
            </p>
          )}
          {!readOnly && nbAssocies > 0 && (
            <p className="text-slate-500">Champ vide : répartition automatique.</p>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Nombre de tours d'un jour : validé à la sortie du champ ou sur Entrée.
 * Vide = automatique (null). Une valeur hors bornes est ignorée.
 */
function ChampTours({
  label,
  valeur,
  desactive,
  onValider,
}: {
  label: string;
  valeur: number | null;
  desactive: boolean;
  onValider: (nbTours: number | null) => void;
}) {
  // Brouillon local ; le parent remonte le champ (key) quand la valeur enregistrée change.
  const [brouillon, setBrouillon] = useState(valeur == null ? '' : String(valeur));

  function valider() {
    const texte = brouillon.trim();
    const nb = texte === '' ? null : Number(texte);
    if (nb !== null && (!Number.isInteger(nb) || nb < 0 || nb > NB_TOURS_MAX)) {
      setBrouillon(valeur == null ? '' : String(valeur));
      return;
    }
    if (nb !== valeur) onValider(nb);
  }

  return (
    <label className="flex items-center gap-2 text-slate-400">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={NB_TOURS_MAX}
        step={1}
        aria-label={label}
        value={brouillon}
        disabled={desactive}
        placeholder="auto"
        onChange={(e) => setBrouillon(e.target.value)}
        onBlur={valider}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="w-16 bg-slate-800 border border-slate-600 rounded px-2 py-0.5 text-slate-100 disabled:opacity-60"
      />
    </label>
  );
}
