import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  ajusterActiviteSimulation,
  ajusterSimulation,
  annulerAjustementSimulation,
} from "../planning";
import { ServerError } from "../errors";

/** API d'ajustement depuis l'écran (spec planning-violations-4, J7). */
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
  return { url, init, headers: init.headers as Record<string, string> };
};

describe("API d'ajustement de la simulation", () => {
  it("PATCH …/activites/:creneauId/:equipeRef : ref encodée (deux-points), corps { debut }", async () => {
    fetchMock.mockResolvedValue(json({ id: "sim-1" }));

    await expect(
      ajusterActiviteSimulation(1, "sim-1", 3, "placeholder:groupe-12-rang-1", { debut: "2026-05-23T08:40:00.000Z" }, "tok"),
    ).resolves.toEqual({ id: "sim-1" });

    const { url, init, headers } = appel();
    expect(url).toMatch(/\/planning\/1\/simulation\/sim-1\/activites\/3\/placeholder%3Agroupe-12-rang-1$/);
    expect(init.method).toBe("PATCH");
    expect(headers.Authorization).toBe("Bearer tok");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ debut: "2026-05-23T08:40:00.000Z" });
  });

  it("POST …/annuler-ajustement, sans corps", async () => {
    fetchMock.mockResolvedValue(json({ id: "sim-1" }));

    await expect(annulerAjustementSimulation(1, "sim-1", "tok")).resolves.toEqual({ id: "sim-1" });

    const { url, init, headers } = appel();
    expect(url).toMatch(/\/planning\/1\/simulation\/sim-1\/annuler-ajustement$/);
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(headers.Authorization).toBe("Bearer tok");
  });

  it("409 à l'annulation : ServerError avec le message du back", async () => {
    fetchMock.mockResolvedValue(json({ statusCode: 409, message: "Aucun ajustement à annuler" }, 409));

    const erreur = await annulerAjustementSimulation(1, "sim-1", "tok").catch((e) => e);

    expect(erreur).toBeInstanceOf(ServerError);
    expect(erreur).toMatchObject({ status: 409, message: "Aucun ajustement à annuler" });
  });

  it.each([
    ["ajusterSimulation", () => ajusterSimulation(1, "sim-1", 14, { dateHeure: "2026-05-23T10:00:00.000Z" }, "tok")],
    ["ajusterActiviteSimulation", () => ajusterActiviteSimulation(1, "sim-1", 3, "ref:1", { debut: "2026-05-23T10:00:00.000Z" }, "tok")],
    ["annulerAjustementSimulation", () => annulerAjustementSimulation(1, "sim-1", "tok")],
  ])("%s : jamais rejoué, même sur une erreur 5xx", async (_nom, appeler) => {
    fetchMock.mockResolvedValue(json({ message: "boom" }, 503));

    await expect(appeler()).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ajusterSimulation : PATCH …/matchs/:num avec { dateHeure }", async () => {
    fetchMock.mockResolvedValue(json({ id: "sim-1" }));
    await ajusterSimulation(1, "sim-1", 14, { dateHeure: "2026-05-23T10:00:00.000Z" }, "tok");
    const { url, init } = appel();
    expect(url).toMatch(/\/planning\/1\/simulation\/sim-1\/matchs\/14$/);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ dateHeure: "2026-05-23T10:00:00.000Z" });
  });
});
