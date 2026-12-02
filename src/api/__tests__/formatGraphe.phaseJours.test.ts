import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { associerPhaseJour, dissocierPhaseJour, modifierToursPhaseJour } from "../formatGraphe";

/** API phase ↔ jour (spec planning-phase-sur-plusieurs-jours, P10). */
const fetchMock = vi.fn();
const vide = (status = 200) => new Response(null, { status });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const appel = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
};

describe("API phase ↔ jour", () => {
  it("POST …/phases/:phaseId/jours sans nbTours : corps { editionJourId } seul ; réponse vide acceptée", async () => {
    fetchMock.mockResolvedValue(vide(201));
    await expect(associerPhaseJour(2, 5, 1, "tok")).resolves.toBeUndefined();
    const { url, init, headers } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/phases\/5\/jours$/);
    expect(init.method).toBe("POST");
    expect(headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ editionJourId: 1 });
  });

  it.each([4, 0, null])("POST …/jours avec nbTours = %p", async (nbTours) => {
    fetchMock.mockResolvedValue(vide(201));
    await associerPhaseJour(2, 5, 1, "tok", nbTours);
    expect(JSON.parse(appel().init.body as string)).toEqual({ editionJourId: 1, nbTours });
  });

  it("PATCH …/phases/:phaseId/jours/:editionJourId avec { nbTours }", async () => {
    fetchMock.mockResolvedValue(vide());
    await expect(modifierToursPhaseJour(2, 5, 1, 4, "tok")).resolves.toBeUndefined();
    const { url, init, headers } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/phases\/5\/jours\/1$/);
    expect(init.method).toBe("PATCH");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ nbTours: 4 });
  });

  it("PATCH avec null (retour à l'automatique) : null envoyé explicitement", async () => {
    fetchMock.mockResolvedValue(vide());
    await modifierToursPhaseJour(2, 5, 1, null, "tok");
    expect(JSON.parse(appel().init.body as string)).toEqual({ nbTours: null });
  });

  it("PATCH refusé (409) : l'erreur remonte à l'appelant", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: "Formule figée" }), { status: 409 }),
    );
    await expect(modifierToursPhaseJour(2, 5, 1, 4, "tok")).rejects.toThrow();
  });

  it("DELETE …/phases/:phaseId/jours/:editionJourId", async () => {
    fetchMock.mockResolvedValue(vide());
    await dissocierPhaseJour(2, 5, 1, "tok");
    const { url, init } = appel();
    expect(url).toMatch(/\/format-graphe\/2\/phases\/5\/jours\/1$/);
    expect(init.method).toBe("DELETE");
  });
});
