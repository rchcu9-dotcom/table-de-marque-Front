import { useRef, useState } from "react";
import type { SimulationResult } from "../../api/planning";
import { erreurNbEquipesCible } from "../../utils/messageErreurSimulation";

type Props = {
  onSimuler: (nbEquipesCible: number | undefined) => void;
  onExporter: () => void;
  onConfirmer: (forcerEquipesFictives: boolean) => void;
  simulation: SimulationResult | null;
  isSimulating: boolean;
  isExporting: boolean;
  isConfirming: boolean;
  /** Spec planning-import-export-simulation-json (§5) : boutons masqués si absents. */
  onExporterJson?: () => void;
  onImporter?: (fichier: File) => void;
  isImporting?: boolean;
};

export default function SimulationControls({
  onSimuler,
  onExporter,
  onConfirmer,
  simulation,
  isSimulating,
  isExporting,
  isConfirming,
  onExporterJson,
  onImporter,
  isImporting = false,
}: Props) {
  const champFichier = useRef<HTMLInputElement>(null);
  const [nbEquipesCible, setNbEquipesCible] = useState("");
  // Message affiché après une tentative de « Simuler » ou dès que la saisie change.
  const [toucheNbEquipes, setToucheNbEquipes] = useState(false);

  const erreurNbEquipes = erreurNbEquipesCible(nbEquipesCible);
  const afficherErreurNbEquipes = toucheNbEquipes && erreurNbEquipes != null;

  const nbFictives = simulation?.equipes.filter((e) => e.fictive).length ?? 0;
  const forcerRequis = nbFictives > 0;

  const lancerSimulation = () => {
    setToucheNbEquipes(true);
    if (erreurNbEquipes) return;
    const valeur = nbEquipesCible.trim();
    onSimuler(valeur ? Number(valeur) : undefined);
  };

  return (
    <div className="flex flex-wrap items-start gap-3">
      <label className="text-xs text-slate-400 space-y-1">
        Nb équipes cible (optionnel)
        <input
          type="text"
          inputMode="numeric"
          value={nbEquipesCible}
          onChange={(e) => {
            setNbEquipesCible(e.target.value);
            setToucheNbEquipes(true);
          }}
          placeholder="défaut : nb places max"
          aria-invalid={afficherErreurNbEquipes}
          aria-describedby={afficherErreurNbEquipes ? "nb-equipes-cible-erreur" : undefined}
          className={`block w-40 px-2 py-1 rounded bg-slate-800 border text-slate-100 text-sm ${
            afficherErreurNbEquipes ? "border-red-500" : "border-slate-600"
          }`}
        />
        {afficherErreurNbEquipes && (
          <span id="nb-equipes-cible-erreur" role="alert" className="block text-red-400">
            {erreurNbEquipes}
          </span>
        )}
      </label>

      <button
        type="button"
        onClick={lancerSimulation}
        disabled={isSimulating}
        className="mt-5 px-4 py-2 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
      >
        {isSimulating ? "Simulation en cours…" : "Simuler"}
      </button>

      <button
        type="button"
        onClick={onExporter}
        disabled={!simulation || isExporting}
        className="mt-5 px-4 py-2 rounded bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium disabled:opacity-50"
      >
        Exporter
      </button>

      {onExporterJson && (
        <button
          type="button"
          onClick={onExporterJson}
          disabled={!simulation || isExporting}
          className="mt-5 px-4 py-2 rounded bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Exporter JSON
        </button>
      )}

      {onImporter && (
        <>
          <button
            type="button"
            onClick={() => champFichier.current?.click()}
            disabled={isImporting}
            className="mt-5 px-4 py-2 rounded bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium disabled:opacity-50"
          >
            {isImporting ? "Import en cours…" : "Importer JSON"}
          </button>
          <input
            ref={champFichier}
            type="file"
            accept=".json,application/json"
            aria-label="Fichier JSON de simulation à importer"
            data-testid="import-simulation-fichier"
            className="hidden"
            onChange={(e) => {
              const fichier = e.target.files?.[0];
              // Réinitialisé pour pouvoir réimporter le même fichier.
              e.target.value = "";
              if (fichier) onImporter(fichier);
            }}
          />
        </>
      )}

      <button
        type="button"
        onClick={() => onConfirmer(forcerRequis)}
        disabled={!simulation || isConfirming}
        className="mt-5 px-4 py-2 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium disabled:opacity-50"
        title={
          forcerRequis
            ? `${nbFictives} équipe(s) fictive(s) — la confirmation forcera leur exclusion des matchs confirmés`
            : undefined
        }
      >
        {forcerRequis ? "Confirmer malgré les équipes fictives" : "Confirmer"}
      </button>
    </div>
  );
}
