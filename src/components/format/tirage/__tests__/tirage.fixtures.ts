import type {
  EquipeCandidate,
  FormatGraphe,
  FormatPlace,
  StatutInscriptionCandidate,
} from '../../../../api/formatGraphe';

/** Référentiel 2027 (miroir du fixture back) : 12 équipes, 5 franciliennes, Rennes non inscrite. */
export const EQUIPES_2027: {
  id: number;
  nom: string;
  groupeRegional: string | null;
  statut: StatutInscriptionCandidate | null;
}[] = [
  { id: 1, nom: 'Meudon', groupeRegional: 'Île-de-France', statut: 'VALIDEE' },
  { id: 2, nom: 'Champigny', groupeRegional: 'Île-de-France', statut: 'DOSSIER_COMPLET' },
  { id: 3, nom: 'Les Volants', groupeRegional: 'Île-de-France', statut: 'PAIEMENT_ATTENDU' },
  { id: 4, nom: 'Rennes', groupeRegional: 'Bretagne', statut: null },
  { id: 5, nom: 'Tours', groupeRegional: null, statut: 'VALIDEE' },
  { id: 6, nom: 'Caen', groupeRegional: null, statut: 'RESERVEE' },
  { id: 7, nom: 'Neuilly', groupeRegional: 'Île-de-France', statut: 'VALIDEE' },
  { id: 8, nom: 'Dammarie', groupeRegional: 'Île-de-France', statut: 'CANDIDATE' },
  { id: 9, nom: 'La Roche', groupeRegional: null, statut: 'DOSSIER_EN_COURS' },
  { id: 10, nom: 'Brest', groupeRegional: 'Bretagne', statut: 'VALIDEE' },
  { id: 11, nom: 'Le Mans', groupeRegional: null, statut: 'VALIDEE' },
  { id: 12, nom: 'Meyrin', groupeRegional: null, statut: 'VALIDEE' },
];

export function candidates2027(
  placees: Record<number, number> = {},
  extra: Partial<EquipeCandidate>[] = [],
): EquipeCandidate[] {
  const placeParRef = new Map(Object.entries(placees).map(([p, r]) => [r, Number(p)]));
  return [
    ...EQUIPES_2027.map((e) => ({
      equipeRefId: e.id,
      nom: e.nom,
      nomComplet: null,
      logoUrl: null,
      groupeRegional: e.groupeRegional,
      statutInscription: e.statut,
      retenue: e.statut != null || placeParRef.has(e.id),
      taEquipeId: null,
      placeId: placeParRef.get(e.id) ?? null,
    })),
    ...extra.map((x, i) => ({
      equipeRefId: 100 + i,
      nom: `Extra ${i}`,
      nomComplet: null,
      logoUrl: null,
      groupeRegional: null,
      statutInscription: 'LISTE_ATTENTE' as const,
      retenue: false,
      taEquipeId: null,
      placeId: null,
      ...x,
    })),
  ];
}

/** placeId → equipeRefId (number) ou libellé libre (string). */
export function graphe2027(affectations: Record<number, number | string> = {}): FormatGraphe {
  const nom = new Map(EQUIPES_2027.map((e) => [e.id, e.nom]));
  const place = (groupeId: number, position: number): FormatPlace => {
    const id = groupeId * 10 + position;
    const a = affectations[id];
    return {
      id,
      groupeId,
      position,
      origine: 'ALIAS',
      aliasLabel: `Place ${position}`,
      lienEntrantId: null,
      equipeRefId: typeof a === 'number' ? a : null,
      equipeLibelle: typeof a === 'string' ? a : null,
      equipeNom: typeof a === 'number' ? (nom.get(a) ?? null) : (a ?? null),
    };
  };
  return {
    editionId: 2,
    phases: [
      { id: 2, editionId: 2, nom: 'Finales', ordre: 2, joursIds: [] },
      { id: 1, editionId: 2, nom: 'Poules', ordre: 1, joursIds: [] },
    ],
    groupes: [
      { id: 20, phaseId: 1, nom: 'Poule B', ordre: 2, places: [1, 2, 3, 4, 5, 6].map((p) => place(20, p)), liens: [] },
      { id: 10, phaseId: 1, nom: 'Poule A', ordre: 1, places: [1, 2, 3, 4, 5, 6].map((p) => place(10, p)), liens: [] },
      {
        id: 30,
        phaseId: 2,
        nom: 'Demi 1',
        ordre: 1,
        places: [
          { id: 301, groupeId: 30, position: 1, origine: 'LIEE', aliasLabel: null, lienEntrantId: 900 },
          { id: 302, groupeId: 30, position: 2, origine: 'LIEE', aliasLabel: null, lienEntrantId: 901 },
        ],
        liens: [],
      },
    ],
    liens: [],
    modifieManuellement: false,
    genereDepuisPreset: null,
  };
}

/** Critère 1 : poule A = Meudon, Champigny, Les Volants, Rennes, Tours, Caen ; B = Neuilly, Dammarie, La Roche, Brest, Le Mans, Meyrin. */
export const AFFECTATIONS_CRITERE_1: Record<number, number> = {
  101: 1, 102: 2, 103: 3, 104: 4, 105: 5, 106: 6,
  201: 7, 202: 8, 203: 9, 204: 10, 205: 11, 206: 12,
};
