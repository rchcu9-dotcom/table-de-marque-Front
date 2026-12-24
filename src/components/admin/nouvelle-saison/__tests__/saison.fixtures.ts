import type { BasculeSaison, EtatSaisonTa } from '../../../../api/saisonTa';

export const COMPTEURS_2026: Record<string, number> = {
  TA_MATCHS: 78,
  ta_equipes: 16,
  ta_classement: 16,
  ta_joueurs: 240,
  ta_configuration: 1,
  planning_match_slots: 20,
  match_live: 5,
  match_but: 40,
  match_penalite: 12,
  match_preparation: 3,
  match_evenements: 90,
};

export function bascule(over: Partial<BasculeSaison> = {}): BasculeSaison {
  return {
    id: 7,
    editionId: 2,
    editionSortanteId: null,
    statut: 'DUMP_OK',
    auteurEmail: 'orga@example.test',
    dump: { nomFichier: 'dump-ta-2026-bascule.json', tailleOctets: 204_800, sha256: 'ab'.repeat(32) },
    volumesPurges: null,
    volumesEquipes: null,
    nbSlotsResolus: null,
    nbMatchsCrees: null,
    confirmationId: null,
    dumpAt: '2026-11-22T10:00:00.000Z',
    purgeAt: null,
    synchroAt: null,
    termineeAt: null,
    abandonneeAt: null,
    ...over,
  };
}

export const REFUS_HORS_SAISON = {
  code: 'SAISON_TA_MATCHS_HORS_SAISON' as const,
  message: 'TA_MATCHS contient 78 match(s) d’une autre saison.',
  details: { nbMatchsHorsSaison: 78 },
};

export function etat(over: Partial<EtatSaisonTa> = {}): EtatSaisonTa {
  return {
    editionId: 2,
    plage: { debut: '2027-05-14 00:00:00', finExclue: '2027-05-17 00:00:00' },
    editionProprietaireId: null,
    statsMatchs: { total: 78, horsPlage: 78, premiere: '2026-05-23 08:00:00', derniere: '2026-05-25 17:00:00' },
    confirmationAutorisee: false,
    refus: REFUS_HORS_SAISON,
    etapeEdition: 'CLOTUREE',
    editionActiveId: 2,
    basculeEnCours: null,
    basculePossible: true,
    basculeImpossibleRaison: null,
    compteurs: COMPTEURS_2026,
    ...over,
  };
}

export const VOLUMES_12 = {
  creees: 6,
  liees: 4,
  misesAJour: 2,
  supprimees: 10,
  equipes: [
    { cle: 'ref:100', taEquipeId: 17, nom: 'Rouen', action: 'CREEE' as const },
    { cle: 'ref:101', taEquipeId: 3, nom: 'Amiens', action: 'LIEE' as const },
    { cle: 'ref:102', taEquipeId: 4, nom: 'Caen', action: 'MISE_A_JOUR' as const },
  ],
};
