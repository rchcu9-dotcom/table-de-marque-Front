import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apercuGrilleCreneaux, genererGrilleCreneaux } from '../parametresSportifs';
import { ServerError } from '../errors';

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const PAYLOAD = { activiteId: 10, jourId: 5, heureDebut: '2027-05-14T09:20:00.000Z', nbCreneaux: 12, decalageMin: 5 };

describe('API grille de créneaux', () => {
  it('aperçu : POST …/creneaux-activite/grille/apercu avec le corps et le token', async () => {
    fetchMock.mockResolvedValue(json({ creneaux: [] }));
    await expect(apercuGrilleCreneaux(2, PAYLOAD, 'tok')).resolves.toEqual({ creneaux: [] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/parametres-sportifs\/2\/creneaux-activite\/grille\/apercu$/);
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify(PAYLOAD));
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('génération : POST …/creneaux-activite/grille', async () => {
    fetchMock.mockResolvedValue(json({ crees: [], supprimes: 0 }, 201));
    await genererGrilleCreneaux(2, { ...PAYLOAD, remplacerLibres: true }, 'tok');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/parametres-sportifs\/2\/creneaux-activite\/grille$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ remplacerLibres: true });
  });

  it('génération : jamais rejouée sur 5xx (pas de grille en double)', async () => {
    fetchMock.mockResolvedValue(json({ message: 'boom' }, 503));
    await expect(genererGrilleCreneaux(2, PAYLOAD, 'tok')).rejects.toBeInstanceOf(ServerError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('critère 4 : le 409 de formule figée remonte avec son message', async () => {
    fetchMock.mockResolvedValue(json({ message: "La formule sportive n'est plus modifiable une fois le planning publié ou le tournoi lancé." }, 409));
    const err = (await genererGrilleCreneaux(2, PAYLOAD, 'tok').catch((e: unknown) => e)) as ServerError;
    expect(err.status).toBe(409);
    expect(err.message).toContain('plus modifiable');
  });
});
