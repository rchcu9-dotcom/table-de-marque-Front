import { useEffect, useState } from "react";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import {
  usePlanningSimulationState,
  useSimulerPlanning,
  useConfirmerPlanning,
  useExporterSimulation,
  useExporterSimulationJson,
  useImporterSimulation,
} from "../hooks/usePlanningSimulation";
import SimulationControls from "../components/planning/SimulationControls";
import PlanningScoreHeader from "../components/planning/PlanningScoreHeader";
import PlanningViolationsBanner from "../components/planning/PlanningViolationsBanner";
import PlanningGanttChart from "../components/planning/PlanningGanttChart";
import PlanningAjustementPanel from "../components/planning/PlanningAjustementPanel";
import PlanningSuggestionsCorrection from "../components/planning/PlanningSuggestionsCorrection";
import { useAjustementSimulation } from "../hooks/useAjustementSimulation";
import type { ViolationPlanning } from "../api/planning";
import {
  cibleParDefaut,
  ciblesDeViolation,
  cleCible,
  debutDeCible,
  type CibleAjustement,
} from "../utils/ajustementPlanning";
import Spinner from "../components/ds/Spinner";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { ACCUEIL_CRUMB, ADMIN_CRUMB } from "../components/navigation/breadcrumbItems";
import DiagnosticSaisonBandeau from "../components/admin/nouvelle-saison/DiagnosticSaisonBandeau";
import { estRefusSaison } from "../api/saisonTa";
import { messageErreurSaison } from "../components/admin/nouvelle-saison/messages";
import { messageErreurSimulation } from "../utils/messageErreurSimulation";

function telecharger(contenu: string, nomFichier: string, type: string) {
  const blob = new Blob([contenu], { type });
  const lienUrl = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = lienUrl;
  lien.download = nomFichier;
  lien.click();
  URL.revokeObjectURL(lienUrl);
}

function ErreurSimulationAlerte({
  erreur,
  simulationPrecedente,
}: {
  erreur: unknown;
  simulationPrecedente: boolean;
}) {
  const { titre, detail, conseil } = messageErreurSimulation(erreur);
  return (
    <div
      role="alert"
      data-testid="simulation-erreur"
      className="text-red-300 text-sm px-3 py-2 rounded bg-red-900/30 border border-red-700 space-y-1"
    >
      <p className="font-semibold text-red-200">{titre}</p>
      <p className="whitespace-pre-line">{detail}</p>
      {conseil && <p className="text-red-300/80">{conseil}</p>}
      {simulationPrecedente && (
        <p className="text-slate-400 text-xs">
          Le planning affiché ci-dessous est celui de la simulation précédente.
        </p>
      )}
    </div>
  );
}

export default function PlanningSimulationPage() {
  const { role, token, edition, isLoading: sessionLoading } = useInscriptionSession();
  const editionId = edition?.id ?? 0;

  const { data: simulation } = usePlanningSimulationState(editionId);
  const simuler = useSimulerPlanning(editionId, token ?? "");
  const confirmer = useConfirmerPlanning(editionId, token ?? "");
  const exporter = useExporterSimulation(editionId, token ?? "");
  const exporterJson = useExporterSimulationJson(editionId, token ?? "");
  const importer = useImporterSimulation(editionId, token ?? "");

  // Violation sélectionnée (spec planning-violations-3, S9). La sélection
  // effective est dérivée : une simulation relancée ou ajustée qui ne contient
  // plus cette violation l'annule sans effet de bord.
  const [selectionId, setSelectionId] = useState<string | null>(null);
  const selection =
    selectionId == null
      ? null
      : (simulation?.violationsDetail?.find((v) => v.id === selectionId) ?? null);
  const selectionActive = selection != null;

  // Ajustement depuis l'écran (spec planning-violations-4, J12) : élément
  // ouvert dans le panneau, refermé de lui-même s'il n'existe plus.
  const ajustements = useAjustementSimulation(editionId, token ?? "");
  const [ajustement, setAjustement] = useState<{
    cibles: CibleAjustement[];
    cible: CibleAjustement;
    /** Violation d'origine, posée par « Corriger » seulement (feature 5, K13). */
    violationId?: string;
  } | null>(null);
  const ajustementOuvert =
    ajustement && simulation && debutDeCible(simulation, ajustement.cible) != null
      ? ajustement
      : null;
  // Violation détaillée dans le panneau, dérivée : une fois corrigée, elle
  // disparaît (et ses suggestions avec elle) ; le panneau reste ouvert.
  const violationDuPanneau =
    ajustementOuvert?.violationId != null
      ? (simulation?.violationsDetail?.find((v) => v.id === ajustementOuvert.violationId) ??
        null)
      : null;
  const ouvrirAjustement = (cibles: CibleAjustement[], violationId?: string) => {
    const cible = cibleParDefaut(cibles);
    if (cible) setAjustement({ cibles, cible, violationId });
  };
  const corriger = (v: ViolationPlanning) => {
    setSelectionId(v.id);
    ouvrirAjustement(ciblesDeViolation(v), v.id);
  };

  // Échap annule la sélection ; écouteur posé seulement quand elle existe.
  useEffect(() => {
    if (!selectionActive) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectionId(null);
    };
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [selectionActive]);

  if (sessionLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (role !== "ORGANISATEUR") {
    return (
      <div className="max-w-lg mx-auto px-4 py-8 text-slate-400 text-sm text-center">
        Réservé à l'organisateur.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      <Breadcrumbs items={[ACCUEIL_CRUMB, ADMIN_CRUMB, { label: "Simulation de planning" }]} />
      <h1 className="text-slate-100 text-xl font-bold">
        Génération du planning
      </h1>

      <DiagnosticSaisonBandeau
        editionId={edition?.id}
        token={token}
        refus={estRefusSaison(confirmer.error) ? confirmer.error.refus : null}
      />

      <SimulationControls
        simulation={simulation ?? null}
        isSimulating={simuler.isPending}
        isExporting={exporter.isPending || exporterJson.isPending}
        isConfirming={confirmer.isPending}
        onSimuler={(nbEquipesCible) => simuler.mutate(nbEquipesCible)}
        onExporter={() => {
          if (!simulation) return;
          exporter.mutate(simulation.id, {
            onSuccess: (html) =>
              telecharger(html, `planning-simulation-${simulation.id}.html`, "text/html"),
          });
        }}
        onExporterJson={() => {
          if (!simulation) return;
          exporterJson.mutate(simulation.id, {
            onSuccess: (json) =>
              telecharger(
                json,
                `planning-simulation-${simulation.id}.json`,
                "application/json",
              ),
          });
        }}
        onImporter={(fichier) => importer.mutate(fichier)}
        isImporting={importer.isPending}
        onConfirmer={(forcerEquipesFictives) =>
          confirmer.mutate(forcerEquipesFictives)
        }
      />

      {simuler.isPending && (
        <div
          role="status"
          className="flex items-center gap-2 text-slate-300 text-sm px-3 py-2 rounded bg-slate-800/60 border border-slate-600"
        >
          <Spinner />
          Simulation du planning en cours…
        </div>
      )}

      {importer.isSuccess && importer.data.id === simulation?.id && (
        <div
          role="status"
          data-testid="import-simulation-succes"
          className="text-emerald-400 text-sm px-3 py-2 rounded bg-emerald-900/30 border border-emerald-700"
        >
          Simulation importée : {importer.data.violations.length} violation(s).
        </div>
      )}

      {importer.isError && (
        <div
          role="alert"
          data-testid="import-simulation-erreur"
          className="text-red-300 text-sm px-3 py-2 rounded bg-red-900/30 border border-red-700 whitespace-pre-line"
        >
          <p className="font-semibold text-red-200">Import refusé</p>
          {importer.error instanceof Error ? importer.error.message : String(importer.error)}
        </div>
      )}

      {simuler.isError && (
        <ErreurSimulationAlerte
          erreur={simuler.error}
          simulationPrecedente={simulation != null}
        />
      )}

      {simulation?.mode.nbEquipesCibleIgnore && !simuler.isPending && (
        <div
          role="status"
          data-testid="nb-equipes-cible-ignore"
          className="text-amber-300 text-sm px-3 py-2 rounded bg-amber-900/30 border border-amber-700"
        >
          Nb équipes cible ({simulation.mode.nbEquipesCibleIgnore.demande}) non appliqué : le
          format de compétition fixe l'effectif à{" "}
          {simulation.mode.nbEquipesCibleIgnore.nbPlacesFormat} équipes (places de la Phase 1).
          Pour simuler un autre effectif, modifiez le format de compétition.
        </div>
      )}

      {confirmer.error && !estRefusSaison(confirmer.error) && (
        <div role="alert" className="text-red-400 text-sm px-3 py-2 rounded bg-red-900/30 border border-red-700">
          {messageErreurSaison(confirmer.error)}
        </div>
      )}

      {confirmer.isSuccess && (
        <div className="text-emerald-400 text-sm px-3 py-2 rounded bg-emerald-900/30 border border-emerald-700">
          Planning confirmé : {confirmer.data.nbMatchsCrees} match(s),{" "}
          {confirmer.data.nbActivitesCrees} activité(s) créée(s).
        </div>
      )}

      {simulation && (
        <>
          <PlanningScoreHeader simulation={simulation} />
          <PlanningViolationsBanner
            violations={simulation.violations}
            details={simulation.violationsDetail}
            selectionId={selection?.id ?? null}
            onSelect={setSelectionId}
            onCorriger={corriger}
          />

          {ajustements.evolution(simulation.id) && (
            <div
              role="status"
              data-testid="evolution-violations"
              className="text-slate-200 text-sm px-3 py-2 rounded bg-slate-800/60 border border-slate-600"
            >
              {ajustements.evolution(simulation.id)}
            </div>
          )}
          {ajustements.erreur(simulation.id) && (
            <div
              role="alert"
              data-testid="ajustement-erreur"
              className="text-red-300 text-sm px-3 py-2 rounded bg-red-900/30 border border-red-700"
            >
              {ajustements.erreur(simulation.id)}
            </div>
          )}
          {ajustements.peutAnnuler(simulation.id) && (
            <button
              type="button"
              disabled={ajustements.enCours}
              onClick={() => ajustements.annuler(simulation)}
              className="px-3 py-1 rounded text-sm border border-slate-600 text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              Annuler le dernier ajustement
            </button>
          )}
          {ajustementOuvert && (
            <PlanningAjustementPanel
              key={`${cleCible(ajustementOuvert.cible)}|${debutDeCible(simulation, ajustementOuvert.cible)}`}
              simulation={simulation}
              cibles={ajustementOuvert.cibles}
              cible={ajustementOuvert.cible}
              onChoisirCible={(cible) => setAjustement({ ...ajustementOuvert, cible })}
              onAppliquer={(cible, debutIso) => ajustements.appliquer(simulation, cible, debutIso)}
              onFermer={() => setAjustement(null)}
              enCours={ajustements.enCours}
            >
              {violationDuPanneau && (
                <PlanningSuggestionsCorrection
                  simulation={simulation}
                  violation={violationDuPanneau}
                  editionId={editionId}
                  token={token ?? ""}
                  enCours={ajustements.enCours}
                  onAppliquer={(s) => ajustements.appliquer(simulation, s.cible, s.nouvelleHeure)}
                  onReplacer={(equipeRef, jour) =>
                    ajustements.replacer(simulation, equipeRef, jour)
                  }
                />
              )}
            </PlanningAjustementPanel>
          )}

          <PlanningGanttChart
            simulation={simulation}
            selection={selection}
            onAjuster={(cible) => ouvrirAjustement([cible])}
          />
        </>
      )}

      {!simulation && !simuler.isPending && !simuler.isError && (
        <p className="text-slate-400 text-sm">
          Aucune simulation générée — cliquer sur « Simuler » pour lancer une
          première passe.
        </p>
      )}
    </div>
  );
}
