import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  abandonnerBascule,
  demarrerBascule,
  estRefusSaison,
  fetchEtatSaison,
  fetchJournalBascules,
  purgerSaison,
  RefusSaisonError,
  requeteSaison,
  synchroniserEquipes,
  synchroniserEquipesBascule,
  telechargerDumpBascule,
} from '../saisonTa';
import { confirmerPlanning } from '../planning';
import { ServerError } from '../errors';

const fetchMock = vi.fn();
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const appel = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
};

const REFUS = {
  statusCode: 409,
  code: 'SAISON_TA_MATCHS_HORS_SAISON',
  message: 'TA_MATCHS contient 78 match(s) d’une autre saison',
  details: { nbMatchsHorsSaison: 78 },
  lienAssistant: '/admin/nouvelle-saison',
};

describe('API saison TA — routes', () => {
  it('GET saison/etat et journal avec le token', async () => {
    fetchMock.mockResolvedValueOnce(json({ editionId: 2 })).mockResolvedValueOnce(json([]));
    await expect(fetchEtatSaison(2, 'tok')).resolves.toEqual({ editionId: 2 });
    await expect(fetchJournalBascules(2, 'tok')).resolves.toEqual([]);
    expect(appel(0).url).toMatch(/\/planning\/2\/saison\/etat$/);
    expect(appel(0).headers.Authorization).toBe('Bearer tok');
    expect(appel(1).url).toMatch(/\/planning\/2\/saison\/bascules$/);
  });

  it.each([
    ['demarrerBascule', () => demarrerBascule(2, 'tok'), /\/planning\/2\/saison\/bascules$/],
    ['synchroniserEquipesBascule', () => synchroniserEquipesBascule(2, 7, 'tok'), /\/bascules\/7\/synchroniser-equipes$/],
    ['abandonnerBascule', () => abandonnerBascule(2, 7, 'tok'), /\/bascules\/7\/abandonner$/],
    ['synchroniserEquipes', () => synchroniserEquipes(2, 'tok'), /\/planning\/2\/saison\/synchroniser-equipes$/],
  ])('%s : POST sur la bonne route', async (_n, appeler, route) => {
    fetchMock.mockResolvedValue(json({ id: 7 }));
    await expect(appeler()).resolves.toEqual({ id: 7 });
    expect(appel().url).toMatch(route);
    expect(appel().init.method).toBe('POST');
  });

  it('purgerSaison envoie { confirmation }', async () => {
    fetchMock.mockResolvedValue(json({ id: 7, statut: 'PURGEE' }));
    await purgerSaison(2, 7, 'PURGER', 'tok');
    const { url, init, headers } = appel();
    expect(url).toMatch(/\/bascules\/7\/purge$/);
    expect(init.body).toBe(JSON.stringify({ confirmation: 'PURGER' }));
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('telechargerDumpBascule : blob + nom tiré de Content-Disposition, sinon nom par défaut', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response('{"a":1}', { headers: { 'Content-Disposition': 'attachment; filename="dump-ta-2026.json"' } }),
      )
      .mockResolvedValueOnce(new Response('{}'));
    const a = await telechargerDumpBascule(2, 7, 'tok');
    expect(a.filename).toBe('dump-ta-2026.json');
    expect(a.blob.size).toBe('{"a":1}'.length); // Blob.text() absent de jsdom
    expect(appel().url).toMatch(/\/bascules\/7\/dump$/);
    expect((await telechargerDumpBascule(2, 7, 'tok')).filename).toBe('dump-bascule-7.json');
  });
});

describe('requeteSaison — erreurs', () => {
  it('409 structuré → RefusSaisonError (statut, code, détails, lien)', async () => {
    fetchMock.mockResolvedValue(json(REFUS, 409));
    const err = await demarrerBascule(2, 'tok').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RefusSaisonError);
    expect(err).toBeInstanceOf(ServerError);
    expect(estRefusSaison(err)).toBe(true);
    const refus = err as RefusSaisonError;
    expect(refus.status).toBe(409);
    expect(refus.message).toBe(REFUS.message);
    expect(refus.refus).toEqual({
      code: REFUS.code,
      message: REFUS.message,
      details: REFUS.details,
      lienAssistant: '/admin/nouvelle-saison',
    });
  });

  it('refus sans details ni lien : valeurs par défaut', async () => {
    fetchMock.mockResolvedValue(json({ code: 'X', message: 'm' }, 409));
    const err = (await requeteSaison('/u', {}).catch((e: unknown) => e)) as RefusSaisonError;
    expect(err.refus).toEqual({ code: 'X', message: 'm', details: {}, lienAssistant: '/admin/nouvelle-saison' });
  });

  it('erreur non structurée → ServerError (message ou liste de validation, sinon statusText)', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: ['confirmation invalide', 'autre'] }, 400))
      .mockResolvedValueOnce(json({ message: 'Interdit' }, 403))
      .mockResolvedValueOnce(new Response('pas du json', { status: 500, statusText: 'Internal' }));
    const e1 = await requeteSaison('/u', {}).catch((e: unknown) => e);
    expect(e1).toBeInstanceOf(ServerError);
    expect(estRefusSaison(e1)).toBe(false);
    expect((e1 as ServerError).message).toBe('confirmation invalide, autre');
    expect(((await requeteSaison('/u', {}).catch((e: unknown) => e)) as ServerError).message).toBe('Interdit');
    const e3 = (await requeteSaison('/u', {}).catch((e: unknown) => e)) as ServerError;
    expect(e3.status).toBe(500);
    expect(e3.message).toBe('Internal');
  });

  it('pas de rejeu automatique sur 5xx (une purge ne se rejoue pas)', async () => {
    fetchMock.mockResolvedValue(json({ message: 'boom' }, 503));
    await expect(purgerSaison(2, 7, 'PURGER', 'tok')).rejects.toBeInstanceOf(ServerError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('confirmerPlanning — garde-fou (B3)', () => {
  it('critère 1 : le 409 du garde-fou arrive en RefusSaisonError avec le lien vers l’assistant', async () => {
    fetchMock.mockResolvedValue(json(REFUS, 409));
    const err = await confirmerPlanning(2, false, 'tok').catch((e: unknown) => e);
    expect(estRefusSaison(err)).toBe(true);
    expect((err as RefusSaisonError).refus.lienAssistant).toBe('/admin/nouvelle-saison');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('succès inchangé', async () => {
    fetchMock.mockResolvedValue(json({ nbMatchsCrees: 24, nbActivitesCrees: 36 }));
    await expect(confirmerPlanning(2, true, 'tok')).resolves.toEqual({ nbMatchsCrees: 24, nbActivitesCrees: 36 });
    expect(appel().url).toMatch(/\/planning\/2\/confirmer$/);
    expect(appel().init.body).toBe(JSON.stringify({ forcerEquipesFictives: true }));
  });
});
