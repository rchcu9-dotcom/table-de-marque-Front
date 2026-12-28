import type { FicheJoueur, FileAtelier, PassageEquipe } from "../../../../api/challengeSaisie";

const A_PASSER = { statut: "A_PASSER" as const, saisieId: null };

export const ficheJoueur = (p: Partial<FicheJoueur> & { taJoueurId: number }): FicheJoueur => ({
  numero: p.taJoueurId,
  prenom: `Prenom${p.taJoueurId}`,
  nom: `Nom${p.taJoueurId}`,
  vitesse: { ...A_PASSER, tempsMs: null },
  tir: { ...A_PASSER, tirs: null, total: null },
  glisse: { ...A_PASSER, tempsMs: null, portes: null, resultatMs: null },
  passe: false,
  ...p,
});

export const file = (p: Partial<FileAtelier> = {}): FileAtelier => ({
  ordre: [],
  enPiste: null,
  suivant: null,
  restants: 0,
  absents: [],
  ...p,
});

export const passageJoueurs = (p: Partial<PassageEquipe> = {}): PassageEquipe => ({
  editionId: 3,
  saisieOuverte: true,
  equipe: { taEquipeId: 10, nom: "Rennes" },
  gardiens: [],
  joueurs: [],
  files: { vitesse: file(), tir: file(), glisse: file() },
  atelierSuggere: "vitesse",
  parametres: { penalitePorteS: 5 },
  statut: "EN_COURS",
  terminable: false,
  manquants: { joueurs: [], gardiens: [] },
  ...p,
});
