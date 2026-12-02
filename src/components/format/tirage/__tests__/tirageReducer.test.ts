import { describe, it, expect } from 'vitest';
import {
  cleLibre,
  cleRef,
  clesPlacees,
  estModifie,
  etatDepuisGraphe,
  groupesPhase1,
  normaliserLibelle,
  placeDe,
  placesAffectablesPhase1,
  refDeCle,
  tirageReducer,
  versPayload,
  type TirageState,
} from '../tirageReducer';
import { AFFECTATIONS_CRITERE_1, graphe2027 } from './tirage.fixtures';

const vide = () => etatDepuisGraphe(graphe2027());

describe('tirageReducer — lecture du graphe', () => {
  it('groupesPhase1 : groupes de la phase d’ordre minimal, triés par ordre', () => {
    expect(groupesPhase1(graphe2027()).map((g) => g.nom)).toEqual(['Poule A', 'Poule B']);
  });

  it('placesAffectablesPhase1 : 12 places ALIAS, sans les places LIEE de la phase 2', () => {
    const ids = placesAffectablesPhase1(graphe2027()).map((p) => p.id);
    expect(ids).toEqual([101, 102, 103, 104, 105, 106, 201, 202, 203, 204, 205, 206]);
  });

  it('graphe sans phase : aucune place', () => {
    expect(
      groupesPhase1({ ...graphe2027(), phases: [] }),
    ).toEqual([]);
  });

  it('etatDepuisGraphe : affectations enregistrées (référentiel et libres), places vides à null', () => {
    const etat = etatDepuisGraphe(graphe2027({ 101: 4, 205: 'Invités' }));
    expect(etat.places.size).toBe(12);
    expect(etat.places.get(101)).toBe('ref:4');
    expect(etat.places.get(205)).toBe('libre:Invités');
    expect(etat.places.get(102)).toBeNull();
    expect(etat.libres.get('libre:Invités')).toBe('Invités');
  });
});

describe('tirageReducer — actions', () => {
  it('PLACER depuis la liste sur une place vide', () => {
    const etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:4', placeId: 104 });
    expect(etat.places.get(104)).toBe('ref:4');
  });

  it('PLACER depuis la liste sur une place occupée : l’occupant retourne dans la liste', () => {
    let etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'ref:2', placeId: 101 });
    expect(etat.places.get(101)).toBe('ref:2');
    expect(placeDe(etat, 'ref:1')).toBeNull();
  });

  it('PLACER une équipe déjà placée sur une place occupée : échange', () => {
    let etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'ref:7', placeId: 201 });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'ref:1', placeId: 201 });
    expect(etat.places.get(201)).toBe('ref:1');
    expect(etat.places.get(101)).toBe('ref:7');
  });

  it('PLACER une équipe placée sur une place vide : déplacement (l’ancienne place se vide)', () => {
    let etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'ref:1', placeId: 203 });
    expect(etat.places.get(101)).toBeNull();
    expect(etat.places.get(203)).toBe('ref:1');
  });

  it('PLACER sur sa propre place ou sur une place inconnue (LIEE) : état inchangé', () => {
    const etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    expect(tirageReducer(etat, { type: 'PLACER', cle: 'ref:1', placeId: 101 })).toBe(etat);
    expect(tirageReducer(etat, { type: 'PLACER', cle: 'ref:2', placeId: 301 })).toBe(etat);
  });

  it('une équipe n’occupe jamais deux places', () => {
    let etat = vide();
    for (const placeId of [101, 102, 201, 206]) {
      etat = tirageReducer(etat, { type: 'PLACER', cle: 'ref:5', placeId });
    }
    expect([...etat.places.values()].filter((c) => c === 'ref:5')).toHaveLength(1);
  });

  it('RETIRER vide la place ; sur une place déjà vide, état inchangé', () => {
    const plein = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    expect(tirageReducer(plein, { type: 'RETIRER', placeId: 101 }).places.get(101)).toBeNull();
    const v = vide();
    expect(tirageReducer(v, { type: 'RETIRER', placeId: 102 })).toBe(v);
  });

  it('ECHANGER deux places (dont une vide)', () => {
    let etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    etat = tirageReducer(etat, { type: 'ECHANGER', placeA: 101, placeB: 202 });
    expect(etat.places.get(101)).toBeNull();
    expect(etat.places.get(202)).toBe('ref:1');
    expect(tirageReducer(etat, { type: 'ECHANGER', placeA: 202, placeB: 202 })).toBe(etat);
    expect(tirageReducer(etat, { type: 'ECHANGER', placeA: 202, placeB: 999 })).toBe(etat);
  });

  it('AJOUTER_LIBRE : ajoute une équipe libre, refuse un doublon (casse/accents) et un nom vide', () => {
    let etat = tirageReducer(vide(), { type: 'AJOUTER_LIBRE', libelle: '  Invités Suisses ' });
    expect(etat.libres.get('libre:Invités Suisses')).toBe('Invités Suisses');
    const avant = etat;
    etat = tirageReducer(etat, { type: 'AJOUTER_LIBRE', libelle: 'invites suisses' });
    expect(etat).toBe(avant);
    expect(tirageReducer(etat, { type: 'AJOUTER_LIBRE', libelle: '   ' })).toBe(etat);
  });

  it('AJOUTER_LIBRE tronque à 100 caractères', () => {
    const etat = tirageReducer(vide(), { type: 'AJOUTER_LIBRE', libelle: 'x'.repeat(150) });
    expect([...etat.libres.values()][0]).toHaveLength(100);
  });

  it('SUPPRIMER_LIBRE retire l’équipe libre et libère sa place', () => {
    let etat = tirageReducer(vide(), { type: 'AJOUTER_LIBRE', libelle: 'Invités' });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'libre:Invités', placeId: 106 });
    etat = tirageReducer(etat, { type: 'SUPPRIMER_LIBRE', cle: 'libre:Invités' });
    expect(etat.libres.size).toBe(0);
    expect(etat.places.get(106)).toBeNull();
    expect(tirageReducer(etat, { type: 'SUPPRIMER_LIBRE', cle: 'libre:Inconnu' })).toBe(etat);
  });

  it('APPLIQUER_PROPOSITION remplace tout le brouillon, ignore les places inconnues', () => {
    let etat = tirageReducer(vide(), { type: 'PLACER', cle: 'ref:9', placeId: 106 });
    etat = tirageReducer(etat, {
      type: 'APPLIQUER_PROPOSITION',
      proposition: {
        graine: 2,
        affectations: [
          { placeId: 101, groupeId: 10, equipeRefId: 1, equipeLibelle: null, nom: 'Meudon' },
          { placeId: 205, groupeId: 20, equipeRefId: null, equipeLibelle: 'Invités', nom: 'Invités' },
          { placeId: 301, groupeId: 30, equipeRefId: 3, equipeLibelle: null, nom: 'X' },
        ],
        repartitionRegionale: {},
        tetesDeSerie: [],
        nonPlacees: [],
        avertissements: [],
      },
    });
    expect(etat.places.get(101)).toBe('ref:1');
    expect(etat.places.get(205)).toBe('libre:Invités');
    expect(etat.places.get(106)).toBeNull(); // ancienne place du brouillon effacée
    expect(etat.places.has(301)).toBe(false);
    expect(etat.libres.get('libre:Invités')).toBe('Invités');
  });

  it('REINITIALISER revient à l’état fourni', () => {
    const reference = etatDepuisGraphe(graphe2027({ 101: 4 }));
    const modifie = tirageReducer(reference, { type: 'RETIRER', placeId: 101 });
    expect(tirageReducer(modifie, { type: 'REINITIALISER', etat: reference })).toBe(reference);
  });
});

describe('tirageReducer — helpers', () => {
  it('versPayload : critère 1, une entrée par place occupée, triées par placeId', () => {
    const etat = etatDepuisGraphe(graphe2027(AFFECTATIONS_CRITERE_1));
    const payload = versPayload(etat);
    expect(payload).toHaveLength(12);
    expect(payload[3]).toEqual({ placeId: 104, equipeRefId: 4 });
    expect(payload.map((p) => p.placeId)).toEqual([...payload.map((p) => p.placeId)].sort((a, b) => a - b));
  });

  it('versPayload : équipe libre en equipeLibelle', () => {
    let etat = tirageReducer(vide(), { type: 'AJOUTER_LIBRE', libelle: 'Invités' });
    etat = tirageReducer(etat, { type: 'PLACER', cle: 'libre:Invités', placeId: 201 });
    expect(versPayload(etat)).toEqual([{ placeId: 201, equipeLibelle: 'Invités' }]);
  });

  it('versPayload d’un brouillon vide : []', () => {
    expect(versPayload(vide())).toEqual([]);
  });

  it('estModifie : faux à l’identique, vrai après un placement', () => {
    const reference = vide();
    expect(estModifie(etatDepuisGraphe(graphe2027()), reference)).toBe(false);
    const etat = tirageReducer(reference, { type: 'PLACER', cle: 'ref:1', placeId: 101 });
    expect(estModifie(etat, reference)).toBe(true);
    const autreTaille: TirageState = { places: new Map([[101, null]]), libres: new Map() };
    expect(estModifie(autreTaille, reference)).toBe(true);
  });

  it('clés et conversions', () => {
    expect(cleRef(4)).toBe('ref:4');
    expect(cleLibre('  Invités ')).toBe('libre:Invités');
    expect(refDeCle('ref:12')).toBe(12);
    expect(refDeCle('libre:Invités')).toBeNull();
    expect(normaliserLibelle(' Équipe ')).toBe('equipe');
    const etat = etatDepuisGraphe(graphe2027({ 101: 1, 102: 2 }));
    expect([...clesPlacees(etat)].sort()).toEqual(['ref:1', 'ref:2']);
  });
});
