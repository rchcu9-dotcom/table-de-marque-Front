import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  simulerPlanning,
  confirmerPlanning,
  exporterSimulation,
  exporterSimulationJson,
  importerSimulation,
  type SimulationResult,
} from '../api/planning';

export function planningSimulationQueryKey(editionId: number) {
  return ['planning-simulation', editionId] as const;
}

/**
 * Résultat de la dernière simulation, tenu en cache TanStack Query côté client
 * (jamais persisté côté serveur au-delà de la requête HTTP, cf. D14 —
 * relancer une simulation remplace simplement la précédente).
 */
export function usePlanningSimulationState(editionId: number) {
  return useQuery({
    queryKey: planningSimulationQueryKey(editionId),
    queryFn: () => Promise.resolve(null as SimulationResult | null),
    enabled: false,
    staleTime: Infinity,
  });
}

export function useSimulerPlanning(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nbEquipesCible?: number) =>
      simulerPlanning(editionId, nbEquipesCible, token),
    onSuccess: (result) => {
      queryClient.setQueryData(planningSimulationQueryKey(editionId), result);
    },
  });
}

// Ajustement d'un match ou d'une activité, et annulation : voir
// `useAjustementSimulation` (spec planning-violations-4, J11).

export function useConfirmerPlanning(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (forcerEquipesFictives: boolean) =>
      confirmerPlanning(editionId, forcerEquipesFictives, token),
    onSuccess: () => {
      queryClient.setQueryData(planningSimulationQueryKey(editionId), null);
    },
  });
}

export function useExporterSimulation(editionId: number, token: string) {
  return useMutation({
    mutationFn: (simulationId: string) =>
      exporterSimulation(editionId, simulationId, token),
  });
}

export function useExporterSimulationJson(editionId: number, token: string) {
  return useMutation({
    mutationFn: (simulationId: string) =>
      exporterSimulationJson(editionId, simulationId, token),
  });
}

/** FileReader plutôt que `File.text()` : disponible partout, jsdom compris. */
function lireTexte(fichier: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result ?? ''));
    lecteur.onerror = () => reject(new FichierIllisibleError(fichier.name));
    lecteur.readAsText(fichier);
  });
}

/** Erreur de lecture locale du fichier (JSON illisible) : aucun appel réseau. */
export class FichierIllisibleError extends Error {
  constructor(nomFichier: string) {
    super(`Le fichier « ${nomFichier} » n'est pas un JSON valide.`);
    this.name = 'FichierIllisibleError';
  }
}

/**
 * Import d'un fichier JSON (spec planning-import-export-simulation-json, §5) :
 * lu dans le navigateur, envoyé au back, la réponse remplace la simulation.
 */
export function useImporterSimulation(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (fichier: File) => {
      const texte = await lireTexte(fichier);
      let contenu: unknown;
      try {
        contenu = JSON.parse(texte);
      } catch {
        throw new FichierIllisibleError(fichier.name);
      }
      return importerSimulation(editionId, contenu, token);
    },
    onSuccess: (result) => {
      queryClient.setQueryData(planningSimulationQueryKey(editionId), result);
    },
  });
}
