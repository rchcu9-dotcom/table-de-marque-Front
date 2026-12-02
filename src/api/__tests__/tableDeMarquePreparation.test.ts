import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { fetchMatchPreparation, mettreAJourPreparation } from "../tableDeMarquePreparation";
import { ServerError } from "../errors";

const fetchMock = vi.fn();

const PREP = {
  numMatch: 29,
  equipe1: { connue: true, appeleeAt: null },
  equipe2: { connue: true, appeleeAt: null },
  feuillesVerifiees: false,
  arbitresPresents: false,
  complete: false,
  updatedAt: null,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchMatchPreparation", () => {
  it("GET /table-de-marque/matches/:n/preparation avec le token", async () => {
    fetchMock.mockResolvedValue(json(PREP));

    await expect(fetchMatchPreparation(29, "tok")).resolves.toEqual(PREP);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/table-de-marque\/matches\/29\/preparation$/);
    expect(init.method).toBeUndefined();
    expect(init.headers).toEqual({ Authorization: "Bearer tok" });
  });

  it("propage un 403 en ServerError", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => json({ message: "Interdit" }, 403));

    const promesse = fetchMatchPreparation(29, "tok");
    const verif = expect(promesse).rejects.toBeInstanceOf(ServerError);
    await vi.runAllTimersAsync();
    await verif;
    vi.useRealTimers();
  });
});

describe("mettreAJourPreparation", () => {
  it("PATCH avec un corps JSON et le token", async () => {
    fetchMock.mockResolvedValue(json({ ...PREP, feuillesVerifiees: true }));

    const result = await mettreAJourPreparation(29, { feuillesVerifiees: true }, "tok");

    expect(result.feuillesVerifiees).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/table-de-marque\/matches\/29\/preparation$/);
    expect(init.method).toBe("PATCH");
    expect(init.headers).toEqual({
      Authorization: "Bearer tok",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init.body)).toEqual({ feuillesVerifiees: true });
  });

  it("remonte le message serveur d'un 422 (équipe non résolue)", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => json({ message: "Équipe 2 non résolue" }, 422));

    const promesse = mettreAJourPreparation(31, { equipe2Appelee: true }, "tok");
    const verif = expect(promesse).rejects.toMatchObject({
      status: 422,
      message: "Équipe 2 non résolue",
    });
    await vi.runAllTimersAsync();
    await verif;
    vi.useRealTimers();
  });
});
