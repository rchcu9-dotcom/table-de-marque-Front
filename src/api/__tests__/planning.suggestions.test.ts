import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchSuggestionsCorrection, replacerActivitesEquipe } from "../planning";
import { ServerError } from "../errors";

/** API des suggestions de correction et du replacement (spec planning-violations-5, K10). */
const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const appel = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
  return { url, init: init ?? {}, headers: (init?.headers ?? {}) as Record<string, string> };
};

const SUGGESTION = {
  id: "a:3:ref:11:-35",
  libelle: "Avancer le Repas de Lyon de 35 min (11:15 → 10:40)",
  cible: { kind: "activite", creneauId: 3, equipeRef: "ref:11" },
  nouvelleHeure: "2026-05-23T08:40:00.000Z",
  decalageMin: -35,
  delta: { avant: 4, apres: 3, bloquantesAvant: 2, bloquantesApres: 2 },
};

describe("fetchSuggestionsCorrection", () => {
  it("GET …/violations/:violationId/suggestions : id encodé (deux-points et +), jeton", async () => {
    fetchMock.mockResolvedValue(json([SUGGESTION]));

    await expect(
      fetchSuggestionsCorrection(1, "sim-1", "DELAI:ref:11:a:3:ref:11+m:14", "tok"),
    ).resolves.toEqual([SUGGESTION]);

    const { url, init, headers } = appel();
    expect(url).toMatch(
      /\/planning\/1\/simulation\/sim-1\/violations\/DELAI%3Aref%3A11%3Aa%3A3%3Aref%3A11%2Bm%3A14\/suggestions$/,
    );
    expect(init.method ?? "GET").toBe("GET");
    expect(init.body).toBeUndefined();
    expect(headers.Authorization).toBe("Bearer tok");
  });

  it("liste vide : []", async () => {
    fetchMock.mockResolvedValue(json([]));
    await expect(fetchSuggestionsCorrection(1, "sim-1", "DELAI:x", "tok")).resolves.toEqual([]);
  });

  it("lecture idempotente : rejouée après une erreur 5xx", async () => {
    fetchMock.mockResolvedValueOnce(json({ message: "boom" }, 503)).mockResolvedValueOnce(json([SUGGESTION]));

    await expect(fetchSuggestionsCorrection(1, "sim-1", "DELAI:x", "tok")).resolves.toEqual([SUGGESTION]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("404 (violation ou simulation introuvable) : ServerError, sans rejeu", async () => {
    fetchMock.mockResolvedValue(json({ statusCode: 404, message: "Violation introuvable" }, 404));

    const erreur = await fetchSuggestionsCorrection(1, "sim-1", "DELAI:x", "tok").catch((e) => e);

    expect(erreur).toBeInstanceOf(ServerError);
    expect(erreur).toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("replacerActivitesEquipe", () => {
  it("POST …/equipes/:ref/replacer-activites?jour=N : ref encodée, sans corps", async () => {
    const reponse = { applique: true, message: "Activités de Lyon replacées (J1) : Repas 11:15 → 10:00", simulation: { id: "sim-1" } };
    fetchMock.mockResolvedValue(json(reponse));

    await expect(replacerActivitesEquipe(1, "sim-1", "placeholder:groupe-12-rang-1", 2, "tok")).resolves.toEqual(reponse);

    const { url, init, headers } = appel();
    expect(url).toMatch(
      /\/planning\/1\/simulation\/sim-1\/equipes\/placeholder%3Agroupe-12-rang-1\/replacer-activites\?jour=2$/,
    );
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(headers.Authorization).toBe("Bearer tok");
  });

  it("non appliqué : réponse transmise telle quelle", async () => {
    const reponse = { applique: false, message: "Aucune place n'améliore la situation de Lyon le J1 : simulation inchangée.", simulation: { id: "sim-1" } };
    fetchMock.mockResolvedValue(json(reponse));

    await expect(replacerActivitesEquipe(1, "sim-1", "ref:11", 1, "tok")).resolves.toEqual(reponse);
  });

  it("jamais rejoué, même sur une erreur 5xx", async () => {
    fetchMock.mockResolvedValue(json({ message: "boom" }, 503));

    await expect(replacerActivitesEquipe(1, "sim-1", "ref:11", 1, "tok")).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
