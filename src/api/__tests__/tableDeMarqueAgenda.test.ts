import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { fetchAgendaGlace } from "../tableDeMarqueAgenda";
import { ServerError } from "../errors";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";

const fetchMock = vi.fn();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchAgendaGlace", () => {
  it("GET /table-de-marque/agenda avec le token, renvoie l'agenda tel quel", async () => {
    const agenda = agenda2027();
    fetchMock.mockResolvedValue(json(agenda));

    await expect(fetchAgendaGlace("tok")).resolves.toEqual(agenda);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/table-de-marque\/agenda$/);
    expect(init.method).toBeUndefined();
    expect(init.headers).toEqual({ Authorization: "Bearer tok" });
  });

  it.each([401, 403])("propage un %i en ServerError (route privée)", async (status) => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => json({ message: "Refusé" }, status));

    const erreur = fetchAgendaGlace("tok").catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    const e = await erreur;
    expect(e).toBeInstanceOf(ServerError);
    expect(e).toMatchObject({ status });
  });
});
