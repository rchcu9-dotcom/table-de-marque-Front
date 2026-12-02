import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formaterTaille, indexEtapeCourante, LIBELLE_STATUT } from '../basculeEtapes';
import BasculeStepper from '../BasculeStepper';
import JournalBascules from '../JournalBascules';
import { messageErreurSaison } from '../messages';
import { RefusSaisonError } from '../../../../api/saisonTa';
import { bascule, VOLUMES_12 } from './saison.fixtures';

describe('basculeEtapes', () => {
  it('indexEtapeCourante : déduit uniquement du statut serveur', () => {
    expect(indexEtapeCourante(null)).toBe(0);
    expect(indexEtapeCourante('ABANDONNEE')).toBe(0);
    expect(indexEtapeCourante('DUMP_OK')).toBe(1);
    expect(indexEtapeCourante('PURGEE')).toBe(2);
    expect(indexEtapeCourante('EQUIPES_SYNCHRONISEES')).toBe(3);
    expect(indexEtapeCourante('TERMINEE')).toBe(4);
  });

  it('formaterTaille', () => {
    expect(formaterTaille(512)).toBe('512 o');
    expect(formaterTaille(204_800)).toBe('200.0 ko');
    expect(formaterTaille(3 * 1024 * 1024)).toBe('3.00 Mo');
  });

  it('LIBELLE_STATUT couvre les 5 statuts', () => {
    expect(Object.keys(LIBELLE_STATUT)).toHaveLength(5);
  });

  it('messageErreurSaison : refus structuré, erreur ordinaire, inconnue', () => {
    expect(messageErreurSaison(null)).toBeNull();
    expect(
      messageErreurSaison(
        new RefusSaisonError(409, { code: 'X', message: 'Refus X', details: {}, lienAssistant: '/a' }),
      ),
    ).toBe('Refus X');
    expect(messageErreurSaison(new Error('boom'))).toBe('boom');
    expect(messageErreurSaison('??')).toBe("L'opération a échoué. Réessayez.");
  });
});

describe('BasculeStepper', () => {
  it('étape courante marquée, suivantes désactivées', () => {
    render(<BasculeStepper statut="PURGEE" />);
    const etapes = screen.getAllByRole('listitem');
    expect(etapes).toHaveLength(4);
    expect(etapes[0]).toHaveTextContent('(terminée)');
    expect(etapes[1]).toHaveTextContent('(terminée)');
    expect(etapes[2]).toHaveAttribute('aria-current', 'step');
    expect(etapes[2]).toHaveTextContent('Équipes et joueurs de la nouvelle saison');
    expect(etapes[3]).toHaveAttribute('aria-disabled', 'true');
  });

  it('sans bascule : première étape courante', () => {
    render(<BasculeStepper statut={null} />);
    expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'step');
  });
});

describe('JournalBascules (B12)', () => {
  it('message si vide', () => {
    render(<JournalBascules bascules={[]} />);
    expect(screen.getByText(/Aucune bascule enregistrée/)).toBeInTheDocument();
  });

  it('affiche statut, auteur, dump, volumes purgés, équipes et matchs confirmés', () => {
    render(
      <MemoryRouter>
        <JournalBascules
          bascules={[
            bascule({
              id: 3,
              statut: 'TERMINEE',
              purgeAt: '2026-11-22T10:05:00.000Z',
              volumesPurges: { TA_MATCHS: 78, ta_joueurs: 240 },
              synchroAt: '2026-11-22T10:06:00.000Z',
              volumesEquipes: VOLUMES_12,
              nbSlotsResolus: 2,
              termineeAt: '2026-11-22T10:10:00.000Z',
              nbMatchsCrees: 24,
            }),
            bascule({ id: 2, statut: 'ABANDONNEE', dump: null, abandonneeAt: '2026-11-21T09:00:00.000Z' }),
          ]}
        />
      </MemoryRouter>,
    );
    const lignes = screen.getAllByRole('row');
    expect(lignes).toHaveLength(3);
    expect(lignes[1]).toHaveTextContent('Terminée');
    expect(lignes[1]).toHaveTextContent('orga@example.test');
    expect(lignes[1]).toHaveTextContent('dump-ta-2026-bascule.json · 200.0 ko');
    expect(lignes[1]).toHaveTextContent('318 ligne(s)');
    expect(lignes[1]).toHaveTextContent('+6 / ~6 / −10 · 2 slot(s)');
    expect(lignes[1]).toHaveTextContent('24 match(s) confirmé(s)');
    expect(lignes[2]).toHaveTextContent('Abandonnée');
    // Journal antérieur à cloture-1 : pas de bloc joueurs.
    expect(lignes[1]).not.toHaveTextContent('joueur(s)');
  });

  it('cloture-1 : volumes joueurs dans la colonne Équipes, libellé de statut', () => {
    render(
      <MemoryRouter>
        <JournalBascules
          bascules={[
            bascule({
              id: 4,
              statut: 'EQUIPES_SYNCHRONISEES',
              synchroAt: '2026-12-01T10:06:00.000Z',
              volumesEquipes: {
                ...VOLUMES_12,
                joueurs: { crees: 150, misAJour: 3, supprimes: 2, conservesAvecPerformances: 0, postesInconnus: 0, total: 153 },
              },
            }),
          ]}
        />
      </MemoryRouter>,
    );
    const ligne = screen.getAllByRole('row')[1];
    expect(ligne).toHaveTextContent('Équipes et joueurs synchronisés');
    expect(ligne).toHaveTextContent('153 joueur(s) · +150 / ~3 / −2');
  });
});
