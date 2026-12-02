import { describe, it, expect } from 'vitest';
import {
  combinerDateHeure,
  creneauxDuJour,
  creneauxDureeObsolete,
  deduireParametresGrille,
  heureLocale,
  jourCle,
} from '../grilleCreneaux';
import type { ActiviteCatalogue, CreneauActivite, EditionJour } from '../../api/parametresSportifs';

// Attendus construits en heure locale : les tests passent quel que soit le fuseau de la machine.
const local = (h: number, m: number, jour = 14) => new Date(2027, 4, jour, h, m).toISOString();

const REPAS: ActiviteCatalogue = { id: 10, editionId: 2, label: 'Repas', dureeParEquipeMin: 40, capaciteParallele: 3 };
const CHALLENGE: ActiviteCatalogue = { id: 11, editionId: 2, label: 'Challenge', dureeParEquipeMin: 40, capaciteParallele: 1 };
const J1: EditionJour = {
  id: 5,
  editionId: 2,
  numeroJour: 1,
  date: '2027-05-14T00:00:00.000Z',
  heureDebut: local(8, 0),
  heureFin: local(21, 0),
  typeJournee: '5V5',
};
const J2: EditionJour = { ...J1, id: 6, numeroJour: 2, date: '2027-05-15T00:00:00.000Z' };

let id = 1;
const creneau = (h: number, m: number, over: Partial<CreneauActivite> = {}): CreneauActivite => ({
  id: id++,
  editionId: 2,
  activiteId: 10,
  date: '2027-05-14T00:00:00.000Z',
  heureDebut: local(h, m),
  dureeMin: 40,
  equipeId: null,
  equipeLabel: null,
  statut: 'LIBRE',
  ...over,
});

describe('combinerDateHeure / heureLocale / jourCle', () => {
  it('heure locale → instant ISO, et retour', () => {
    expect(combinerDateHeure('2027-05-14', '11:20')).toBe(local(11, 20));
    expect(heureLocale(combinerDateHeure('2027-05-14', '09:05'))).toBe('09:05');
    expect(heureLocale(local(0, 0))).toBe('00:00');
  });

  it('jourCle garde la date de jour (minuit UTC renvoyé par l’API)', () => {
    expect(jourCle('2027-05-14T00:00:00.000Z')).toBe('2027-05-14');
  });
});

describe('creneauxDuJour', () => {
  it('même activité et même jour, triés par heure puis id', () => {
    const b = creneau(12, 0);
    const a1 = creneau(11, 20);
    const a2 = creneau(11, 20);
    const liste = [
      b,
      a2,
      a1,
      creneau(11, 0, { activiteId: 11 }),
      creneau(11, 0, { date: '2027-05-15T00:00:00.000Z', heureDebut: local(11, 0, 15) }),
    ];
    expect(creneauxDuJour(liste, 10, J1).map((c) => c.id)).toEqual([
      Math.min(a1.id, a2.id),
      Math.max(a1.id, a2.id),
      b.id,
    ]);
  });
});

describe('creneauxDureeObsolete (G9)', () => {
  it('signale les LIBRE dont la durée diffère du catalogue, par activité et par jour', () => {
    const creneaux = [
      creneau(11, 20, { dureeMin: 30 }),
      creneau(11, 25, { dureeMin: 35 }),
      creneau(12, 0), // bonne durée
      creneau(12, 40, { dureeMin: 30, statut: 'CONFIRME' }), // confirmé : ignoré
      creneau(9, 30, { activiteId: 11, dureeMin: 40 }),
      creneau(11, 20, { date: '2027-05-15T00:00:00.000Z', heureDebut: local(11, 20, 15), dureeMin: 30 }),
    ];
    const r = creneauxDureeObsolete([REPAS, CHALLENGE], creneaux, [J1, J2]);
    expect(r.map((o) => [o.activite.label, o.jour.numeroJour, o.nbObsoletes, o.anciennesDurees])).toEqual([
      ['Repas', 1, 2, [30, 35]],
      ['Repas', 2, 1, [30]],
    ]);
  });

  it('rien quand tout est à jour', () => {
    expect(creneauxDureeObsolete([REPAS], [creneau(11, 20)], [J1])).toEqual([]);
  });
});

describe('deduireParametresGrille (G9)', () => {
  it('grille repas 2027 : 11:20, 12 créneaux, 3 places, décalage 5', () => {
    const grille = [0, 40, 80, 120].flatMap((g) => [0, 5, 10].map((k) => creneau(11, 20 + g + k)));
    expect(deduireParametresGrille(grille.reverse(), REPAS)).toEqual({
      heureDebut: '11:20',
      nbCreneaux: 12,
      capacite: 3,
      decalageMin: 5,
    });
  });

  it('challenge : 1 place, décalage 0', () => {
    const grille = [creneau(9, 30), creneau(10, 10), creneau(14, 30)];
    expect(deduireParametresGrille(grille, CHALLENGE)).toEqual({
      heureDebut: '09:30',
      nbCreneaux: 3,
      capacite: 1,
      decalageMin: 0,
    });
  });

  it('un seul créneau : capacité du catalogue ; aucun : null', () => {
    expect(deduireParametresGrille([creneau(12, 0)], REPAS)).toMatchObject({ nbCreneaux: 1, capacite: 3, decalageMin: 0 });
    expect(deduireParametresGrille([], REPAS)).toBeNull();
  });
});
