import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  annulerSaisie,
  appelerEquipe,
  enregistrerResultatChamp,
  fetchClassementProvisoire,
  fetchFil,
  fetchParametresChallenge,
  marquerPresenceChamp,
  terminerPassage,
  updateParametresChallenge,
  fetchFinalesVitesse,
  rouvrirCourseFinale,
  validerCourseFinale,
  enregistrerMitraillette,
  fetchMitraillette,
  marquerPresenceMitraillette,
  type ArriveePayload,
  type DisciplineFinale,
  type FinalesVitesse,
  type Mitraillette,
  type RefCourse,
  type AtelierSaisieChamp,
  type FilChallenge,
  type ParametresChallenge,
  type ResultatChampPayload,
  enregistrerTempsAtelier,
  fetchEquipesChallenge,
  fetchPassageEquipe,
  marquerPresence,
  type AtelierSaisieGardien,
  type FicheGardien,
  type PassageEquipe,
  type SourceTemps,
} from '../api/challengeSaisie';
import { gardiensPassageComplet } from '../components/tableDeMarque/challenge/gardiens/statutFicheGardien';

export const challengeSaisieQueryKeys = {
  equipes: () => ['challenge-saisie', 'equipes'] as const,
  passage: (taEquipeId: number) => ['challenge-saisie', 'passage', taEquipeId] as const,
  fil: () => ['challenge-saisie', 'fil'] as const,
  classement: (atelier: AtelierSaisieChamp) => ['challenge-saisie', 'classement', atelier] as const,
  parametres: (editionId: number) => ['challenge-saisie', 'parametres', editionId] as const,
  finalesVitesse: (discipline: DisciplineFinale = 'vitesse_joueurs') =>
    ['challenge-saisie', 'finales', discipline] as const,
  mitraillette: () => ['challenge-saisie', 'mitraillette'] as const,
};

export function useEquipesChallenge(token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.equipes(),
    queryFn: () => fetchEquipesChallenge(token!),
    enabled: !!token,
    staleTime: 60_000,
  });
}

export function usePassageEquipe(taEquipeId: number | null, token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.passage(taEquipeId ?? 0),
    queryFn: () => fetchPassageEquipe(taEquipeId!, token!),
    enabled: taEquipeId !== null && !!token,
    staleTime: 10_000,
  });
}

/** Remplace la fiche dans le passage en cache, puis relit le passage. */
function useMajFiche(taEquipeId: number) {
  const queryClient = useQueryClient();
  return (fiche: FicheGardien) => {
    const key = challengeSaisieQueryKeys.passage(taEquipeId);
    queryClient.setQueryData<PassageEquipe>(key, (prev) => {
      if (!prev) return prev;
      const gardiens = prev.gardiens.map((g) => (g.taJoueurId === fiche.taJoueurId ? fiche : g));
      const joueursPasses = (prev.joueurs ?? []).every((j) => j.passe);
      return { ...prev, gardiens, terminable: joueursPasses && gardiensPassageComplet(gardiens) };
    });
    // Deux enregistrements simultanés peuvent revenir dans le désordre : le back fait foi.
    void queryClient.invalidateQueries({ queryKey: key });
  };
}

export function useEnregistrerTempsGardien(taEquipeId: number, token: string) {
  const majFiche = useMajFiche(taEquipeId);
  return useMutation({
    mutationFn: (v: {
      taJoueurId: number;
      atelier: AtelierSaisieGardien;
      tempsMs: number;
      source: SourceTemps;
    }) =>
      enregistrerTempsAtelier(
        v.taJoueurId,
        v.atelier,
        { tempsMs: v.tempsMs, source: v.source },
        token,
      ),
    onSuccess: majFiche,
  });
}

export function useMarquerPresenceGardien(taEquipeId: number, token: string) {
  const majFiche = useMajFiche(taEquipeId);
  return useMutation({
    mutationFn: (v: { taJoueurId: number; absent: boolean; atelier?: AtelierSaisieGardien }) =>
      marquerPresence(v.taJoueurId, { absent: v.absent, atelier: v.atelier }, token),
    onSuccess: majFiche,
  });
}

// ===== Feature 1 : ateliers joueurs J1 =====

export function useFilChallenge(token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.fil(),
    queryFn: () => fetchFil(token!),
    enabled: !!token,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

function useMajFil() {
  const queryClient = useQueryClient();
  return (fil: FilChallenge) => {
    queryClient.setQueryData(challengeSaisieQueryKeys.fil(), fil);
    void queryClient.invalidateQueries({ queryKey: ['challenge-saisie', 'passage'] });
  };
}

export function useAppelerEquipe(token: string) {
  const majFil = useMajFil();
  return useMutation({
    mutationFn: (taEquipeId: number) => appelerEquipe(taEquipeId, token),
    onSuccess: majFil,
  });
}

export function useTerminerPassage(token: string) {
  const majFil = useMajFil();
  return useMutation({
    mutationFn: (taEquipeId: number) => terminerPassage(taEquipeId, token),
    onSuccess: majFil,
  });
}

/** La réponse du back (passage relu) remplace le cache : avancement automatique. */
function useMajPassage() {
  const queryClient = useQueryClient();
  return (passage: PassageEquipe) => {
    queryClient.setQueryData(challengeSaisieQueryKeys.passage(passage.equipe.taEquipeId), passage);
    void queryClient.invalidateQueries({ queryKey: ['challenge-saisie', 'classement'] });
    void queryClient.invalidateQueries({ queryKey: challengeSaisieQueryKeys.fil() });
  };
}

export function useEnregistrerResultatChamp(token: string) {
  const majPassage = useMajPassage();
  return useMutation({
    mutationFn: (v: { taJoueurId: number; atelier: AtelierSaisieChamp; payload: ResultatChampPayload }) =>
      enregistrerResultatChamp(v.taJoueurId, v.atelier, v.payload, token),
    onSuccess: (r) => majPassage(r.passage),
  });
}

export function useMarquerPresenceChamp(token: string) {
  const majPassage = useMajPassage();
  return useMutation({
    mutationFn: (v: { taJoueurId: number; atelier: AtelierSaisieChamp; absent: boolean }) =>
      marquerPresenceChamp(v.taJoueurId, v.atelier, v.absent, token),
    onSuccess: (r) => majPassage(r.passage),
  });
}

export function useAnnulerSaisie(token: string) {
  const queryClient = useQueryClient();
  const majPassage = useMajPassage();
  return useMutation({
    mutationFn: (saisieId: number) => annulerSaisie(saisieId, token),
    onSuccess: (r) => {
      majPassage(r.passage);
      // Le passage renvoyé ne décrit que les ateliers du J1.
      void queryClient.invalidateQueries({ queryKey: challengeSaisieQueryKeys.mitraillette() });
    },
  });
}

export function useClassementProvisoire(atelier: AtelierSaisieChamp, token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.classement(atelier),
    queryFn: () => fetchClassementProvisoire(atelier, token!),
    enabled: !!token,
    staleTime: 10_000,
  });
}

export function useParametresChallenge(editionId: number | null, token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.parametres(editionId ?? 0),
    queryFn: () => fetchParametresChallenge(editionId!, token!),
    enabled: editionId !== null && !!token,
    staleTime: 60_000,
  });
}

export function useUpdateParametresChallenge(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (p: Partial<Pick<ParametresChallenge, 'penalitePorteS' | 'penaliteButS'>>) =>
      updateParametresChallenge(editionId, p, token),
    onSuccess: (p) => {
      queryClient.setQueryData(challengeSaisieQueryKeys.parametres(editionId), p);
      // Le résultat retenu de la glisse dépend de la pénalité : tout relire.
      void queryClient.invalidateQueries({ queryKey: ['challenge-saisie', 'passage'] });
      void queryClient.invalidateQueries({ queryKey: ['challenge-saisie', 'classement'] });
      void queryClient.invalidateQueries({ queryKey: challengeSaisieQueryKeys.mitraillette() });
    },
  });
}

// ===== Features 3 et 4 : finales vitesse J2 (joueurs, gardiens) =====

export function useFinalesVitesse(
  token: string | null,
  discipline: DisciplineFinale = 'vitesse_joueurs',
) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.finalesVitesse(discipline),
    queryFn: () => fetchFinalesVitesse(token!, discipline),
    enabled: !!token,
    staleTime: 5_000,
    // Une autre tablette peut valider une course.
    refetchInterval: 15_000,
  });
}

/** La réponse remplace le cache ; un refus (course déjà validée ailleurs…) le fait relire. */
function useMajFinales(discipline: DisciplineFinale) {
  const queryClient = useQueryClient();
  const queryKey = challengeSaisieQueryKeys.finalesVitesse(discipline);
  return {
    // Une relecture lancée avant l'écriture ne doit pas écraser sa réponse.
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: (finales: FinalesVitesse) => {
      queryClient.setQueryData(queryKey, finales);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  };
}

export function useValiderCourseFinale(
  token: string,
  discipline: DisciplineFinale = 'vitesse_joueurs',
) {
  return useMutation({
    mutationFn: (v: { course: RefCourse; arrivees: ArriveePayload[] }) =>
      validerCourseFinale(v.course, v.arrivees, token, discipline),
    ...useMajFinales(discipline),
  });
}

export function useRouvrirCourseFinale(
  token: string,
  discipline: DisciplineFinale = 'vitesse_joueurs',
) {
  return useMutation({
    mutationFn: (course: RefCourse) => rouvrirCourseFinale(course, token, discipline),
    ...useMajFinales(discipline),
  });
}

// ===== Feature 4 : mitraillette des gardiens J2 =====

export function useMitraillette(token: string | null) {
  return useQuery({
    queryKey: challengeSaisieQueryKeys.mitraillette(),
    queryFn: () => fetchMitraillette(token!),
    enabled: !!token,
    staleTime: 5_000,
    // Une autre tablette peut saisir, ou corriger un temps de gammes.
    refetchInterval: 15_000,
  });
}

/** Comme pour les finales : la réponse du serveur remplace le cache. */
function useMajMitraillette() {
  const queryClient = useQueryClient();
  const queryKey = challengeSaisieQueryKeys.mitraillette();
  return {
    avant: () => queryClient.cancelQueries({ queryKey }),
    remplacer: (m: Mitraillette) => {
      queryClient.setQueryData(queryKey, m);
    },
    relire: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  };
}

export function useEnregistrerMitraillette(token: string) {
  const maj = useMajMitraillette();
  return useMutation({
    mutationFn: (v: { taJoueurId: number; buts: number }) =>
      enregistrerMitraillette(v.taJoueurId, v.buts, token),
    onMutate: maj.avant,
    onSuccess: (r) => maj.remplacer(r.mitraillette),
    onError: maj.relire,
  });
}

export function useMarquerPresenceMitraillette(token: string) {
  const maj = useMajMitraillette();
  return useMutation({
    mutationFn: (v: { taJoueurId: number; absent: boolean }) =>
      marquerPresenceMitraillette(v.taJoueurId, v.absent, token),
    onMutate: maj.avant,
    onSuccess: maj.remplacer,
    onError: maj.relire,
  });
}
