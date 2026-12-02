import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ajouterPenalite, fetchReglesMatch, modifierBut, modifierPenalite } from "../tableDeMarque";
import { REGLES } from "../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.4 : PUT buts/:id et penalites/:id, GET regles.

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("modifierBut", () => {
  it("PUT /table-de-marque/matches/29/buts/5 avec le corps complet et le token", async () => {
    const ml = { numMatch: 29, score1Cache: 1, score2Cache: 0 };
    fetchMock.mockResolvedValue(json(ml));
    const payload = { equipeId: 10, buteurId: 112, assist1Id: 109, assist2Id: null, tempsJeuSecondes: 300 };

    await expect(modifierBut(29, 5, payload, "tok")).resolves.toEqual(ml);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/table-de-marque\/matches\/29\/buts\/5$/);
    expect(init.method).toBe("PUT");
    expect(init.headers).toEqual({ Authorization: "Bearer tok", "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual(payload);
  });
});

describe("modifierPenalite", () => {
  it("PUT /table-de-marque/matches/29/penalites/8, durée en secondes", async () => {
    const p = { id: 8, dureeSecondes: 90 };
    fetchMock.mockResolvedValue(json(p));
    const payload = { equipeId: 10, joueurId: 109, typePenaliteCode: "mineure", dureeSecondes: 90, tempsJeuDebut: 200 };

    await expect(modifierPenalite(29, 8, payload, "tok")).resolves.toEqual(p);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/penalites\/8$/);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual(payload);
  });
});

describe("ajouterPenalite", () => {
  it("sans durée : le champ n'est pas envoyé (défaut du type côté back)", async () => {
    fetchMock.mockResolvedValue(json({ id: 1, dureeSecondes: 60 }));
    await ajouterPenalite(29, { equipeId: 10, joueurId: 109, typePenaliteCode: "mineure", tempsJeuDebut: 1 }, "tok");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty("dureeSecondes");
    expect(body).not.toHaveProperty("dureeMinutes");
  });
});

describe("fetchReglesMatch", () => {
  it("GET /table-de-marque/matches/29/regles avec le token (route opérateur)", async () => {
    fetchMock.mockResolvedValue(json(REGLES));

    await expect(fetchReglesMatch(29, "tok")).resolves.toEqual(REGLES);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/table-de-marque\/matches\/29\/regles$/);
    expect(init.method).toBeUndefined();
    expect(init.headers).toEqual({ Authorization: "Bearer tok" });
  });
});
