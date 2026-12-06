import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { depublierPlanning, fetchEtatCloture, publierPlanning, type EtatCloture } from '../cloture';
import { ServerError } from '../errors';

/**
 * Spec cloture-2 §4 : routes de la check-list (GET …/cloture, POST publier-planning,
 * POST depublier-planning). Les autres tests simulent ce module : on vérifie ici
 * les URL, méthodes, jeton et la remontée des refus métier (409).
 */
const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const appel = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit | undefined];
  return { url, init: init ?? {}, headers: (init?.headers ?? {}) as Record<string, string> };
};

const ETAT: EtatCloture = {
  editionId: 3,
  etape: 'CLOTUREE',
  affichagePlanningPublic: false,
  lignes: [],
  publiable: false,
  manquantes: ['PLANNING_CONFIRME'],
};

describe('API clôture — routes', () => {
  it('fetchEtatCloture : GET /inscription/editions/:id/cloture avec le jeton', async () => {
    fetchMock.mockResolvedValueOnce(json(ETAT));
    await expect(fetchEtatCloture(3, 'tok')).resolves.toEqual(ETAT);
    expect(appel().url).toMatch(/\/inscription\/editions\/3\/cloture$/);
    expect(appel().init.method ?? 'GET').toBe('GET');
    expect(appel().headers.Authorization).toBe('Bearer tok');
  });

  it.each([
    ['publierPlanning', publierPlanning, /\/inscription\/editions\/3\/publier-planning$/],
    ['depublierPlanning', depublierPlanning, /\/inscription\/editions\/3\/depublier-planning$/],
  ])('%s : POST sur la bonne route, avec le jeton, sans corps', async (_n, appeler, route) => {
    const publie = { ...ETAT, affichagePlanningPublic: true };
    fetchMock.mockResolvedValueOnce(json(publie));
    await expect(appeler(3, 'tok')).resolves.toEqual(publie);
    expect(appel().url).toMatch(route);
    expect(appel().init.method).toBe('POST');
    expect(appel().headers.Authorization).toBe('Bearer tok');
    expect(appel().init.body).toBeUndefined();
  });
});

describe('API clôture — refus métier', () => {
  it('publier : 409 PUBLICATION_IMPOSSIBLE remonte en ServerError avec le message du serveur, sans nouvel essai', async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          statusCode: 409,
          code: 'PUBLICATION_IMPOSSIBLE',
          message: "À faire d'abord : Planning confirmé.",
          details: { manquantes: ['PLANNING_CONFIRME'], etape: 'CLOTUREE' },
        },
        409,
      ),
    );
    const erreur = await publierPlanning(3, 'tok').catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(ServerError);
    expect((erreur as ServerError).status).toBe(409);
    expect((erreur as ServerError).message).toContain('Planning confirmé');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('dépublier hors CLOTUREE : 409 DEPUBLICATION_IMPOSSIBLE, un seul appel', async () => {
    fetchMock.mockResolvedValue(
      json({ statusCode: 409, code: 'DEPUBLICATION_IMPOSSIBLE', message: 'Le tournoi est lancé.' }, 409),
    );
    await expect(depublierPlanning(3, 'tok')).rejects.toMatchObject({ status: 409 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])('GET cloture : %i (non organisateur) remonte sans nouvel essai', async (status) => {
    fetchMock.mockResolvedValue(json({ statusCode: status, message: 'Forbidden resource' }, status));
    await expect(fetchEtatCloture(3, 'tok')).rejects.toMatchObject({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
