import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  affecterEquipePlace,
  enregistrerAffectations,
  fetchEquipesCandidates,
  proposerAffectations,
} from "../formatGraphe";
import { ServerError } from "../errors";

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const appel = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
};

describe("API tirage des poules", () => {
  it("GET /format-graphe/:id/equipes-candidates avec le token", async () => {
    fetchMock.mockResolvedValue(json([{ equipeRefId: 4, nom: "Rennes" }]));
    await expect(fetchEquipesCandidates(2, "tok")).resolves.toEqual([{ equipeRefId: 4, nom: "Rennes" }]);
    const { url, init, headers } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/equipes-candidates$/);
    expect(init.method ?? "GET").toBe("GET");
    expect(headers.Authorization).toBe("Bearer tok");
  });

  it("PUT /format-graphe/:id/places/:placeId/equipe avec le corps XOR", async () => {
    fetchMock.mockResolvedValue(json({ id: 104 }));
    await affecterEquipePlace(2, 104, { equipeRefId: 4 }, "tok");
    const { url, init, headers } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/places\/104\/equipe$/);
    expect(init.method).toBe("PUT");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ equipeRefId: 4 });
  });

  it("PUT /format-graphe/:id/affectations : tirage complet sous la clé affectations", async () => {
    fetchMock.mockResolvedValue(json({ editionId: 2 }));
    await enregistrerAffectations(2, [{ placeId: 101, equipeRefId: 1 }, { placeId: 102, equipeLibelle: "Invités" }], "tok");
    const { url, init } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/affectations$/);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({
      affectations: [{ placeId: 101, equipeRefId: 1 }, { placeId: 102, equipeLibelle: "Invités" }],
    });
  });

  it("POST /format-graphe/:id/affectations/proposition", async () => {
    fetchMock.mockResolvedValue(json({ graine: 7, affectations: [] }));
    const res = await proposerAffectations(2, { graine: 7, tetesDeSerie: [1, 7] }, "tok");
    expect(res.graine).toBe(7);
    const { url, init } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/affectations\/proposition$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ graine: 7, tetesDeSerie: [1, 7] });
  });

  it("un 409 (équipe déjà placée / formule figée) remonte en ServerError avec le message du back", async () => {
    fetchMock.mockResolvedValue(json({ message: "L'équipe 4 est déjà placée" }, 409));
    await expect(enregistrerAffectations(2, [], "tok")).rejects.toEqual(
      expect.objectContaining({ status: 409, message: "L'équipe 4 est déjà placée" }),
    );
    await expect(
      (async () => {
        fetchMock.mockResolvedValue(json({ message: "x" }, 409));
        return enregistrerAffectations(2, [], "tok");
      })(),
    ).rejects.toBeInstanceOf(ServerError);
  });
});
