export type EditionEtape =
  | 'CREEE'
  | 'CREATION_NOUVEAU_TOURNOI'
  | 'INSCRIPTIONS_OUVERTES'
  | 'CLOTUREE'
  | 'TOURNOI_DEMARRE';

export type Edition = {
  id: number;
  nom: string;
  categorie: string;
  annee: number;
  etape: EditionEtape;
  dateDebut: string;
  dateFinDebut: string;
  fraisInscription: number;
  prixRepas: number;
  nbPlacesMax: number;
  msgBienvenue?: string;
  msgFaisonsConnaissance?: string;
  msgSelectionEquipe?: string;
  msgAjoutEquipe?: string;
  msgLancerDemande?: string;
  msgDemandeSoumise?: string;
  msgEquipeRefusee?: string;
  msgListeAttente?: string;
  msgPaiementAttendu?: string;
  msgChequeInfo1?: string;
  msgChequeInfo2?: string;
  /** Note urgence / non-remboursement, sous msgChequeInfo2. Jetons {{frais}}, {{nbEquipes}}. */
  msgPaiementAttenduNote?: string;
  msgInscriptionConfirmee?: string;
  msgInscriptionEnCours?: string;
  msgInscriptionValidee?: string;
  msgRenseigneJoueurs?: string;
  contactEmail?: string;
  contactPhone?: string;
  imageUrl?: string;
  imageDossierUrl?: string;
  imageRibUrl?: string;
  hasImageRib: boolean;
  imageRibUpdatedAt?: string;
  affichagePlanningPublic: boolean;
  anneesAge: number[];
};

export type EquipeRef = {
  id: number;
  /** Nom court : identifiant fonctionnel, source du nom de fichier de logo. */
  nom: string;
  /** Nom officiel long, facultatif — affichage secondaire et recherche uniquement. */
  nomComplet?: string | null;
  logoUrl?: string;
  active: boolean;
  /**
   * Inscriptions qui référencent l'équipe, toutes éditions confondues — route
   * organisateur uniquement. Au-dessus de zéro, le nom court n'est plus modifiable.
   */
  nbCandidatures?: number;
  /** Groupe régional (ex. « Île-de-France ») — critère d'équilibrage du tirage des poules. */
  groupeRegional?: string | null;
};

/** Corps de PATCH /inscription/equipes/:id : clé absente = inchangé, `nomComplet: null` = effacé. */
export type ModificationEquipe = {
  nom?: string;
  nomComplet?: string | null;
  /** Toujours modifiable ; null l'efface. */
  groupeRegional?: string | null;
};

export type ProfilRole = 'RESPONSABLE_EQUIPE' | 'ORGANISATEUR' | 'TABLE_DE_MARQUE';

export type ProfilInscription = {
  id: number;
  pseudo?: string;
  role: ProfilRole;
};

export type StatutInscription =
  | 'CANDIDATE'
  | 'LISTE_ATTENTE'
  | 'RESERVEE'
  | 'PAIEMENT_ATTENDU'
  | 'VALIDEE'
  | 'DOSSIER_EN_COURS'
  | 'DOSSIER_COMPLET'
  | 'REFUSEE';

export type InscriptionEquipe = {
  id: number;
  equipeId: number;
  statut: StatutInscription;
  userId?: number;
};

export type PaiementInscription = {
  nbJoueurs: number;
  fraisInscriptionPaye: boolean;
  repasPaiementRecu: boolean;
};

export type MaCandidature = ({
  id: number;
  equipeNom: string;
  equipeLogoUrl: string | null;
  statut: StatutInscription;
  createdAt: string;
} & PaiementInscription) | null;

export type ModePaiementRepas = 'VIREMENT' | 'CHEQUE' | 'AUTRE';

/** Détail du règlement des repas, saisi par l'organisateur (jamais exposé au responsable). */
export type DetailPaiementRepas = {
  repasDatePaiement: string | null;
  repasModePaiement: ModePaiementRepas | null;
};

export type CandidatureOrganisateur = {
  id: number;
  equipeNom: string;
  equipeNomComplet?: string | null;
  equipeLogoUrl: string | null;
  utilisateurEmail: string;
  utilisateurDisplayName: string | null;
  statut: StatutInscription;
  createdAt: string;
  commentaireOrganisateur: string | null;
} & PaiementInscription &
  DetailPaiementRepas;

export type JoueurDossier = {
  id: number;
  dossierId: number;
  nom: string;
  prenom: string;
  numero: number;
  poste: string;
  licenceFFH: string | null;
  anneeNaissance: number | null;
  particularitesAlim: string | null;
};

export type CoachDossier = {
  id: number;
  dossierId: number;
  nom: string;
  prenom: string;
  presenceRepas: boolean;
};

export type Dossier = {
  id: number;
  inscriptionId: number;
  droitsImageAcceptes: boolean;
  droitsImageHorodatage: string | null;
};

export type DossierComplet = {
  dossier: Dossier | null;
  joueurs: JoueurDossier[];
  coachs: CoachDossier[];
  statutInscription: StatutInscription;
};
