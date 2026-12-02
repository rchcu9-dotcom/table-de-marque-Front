import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchWithRetry } from "../fetchWithRetry";
import { NetworkError, ServerError, TimeoutError } from "../errors";

// Spec tdm-saisie-ergonomique-et-controles §2.2 (message d'erreur explicite) : un refus métier
// (4xx) n'est jamais rejoué ; seules les erreurs serveur (5xx) et réseau le sont.

const reponse = (status: number, corps: unknown = {}) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

describe("fetchWithRetry", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("2xx : réponse renvoyée au premier essai", async () => {
    fetchMock.mockResolvedValue(reponse(201, { ok: true }));
    const r = await fetchWithRetry("/x");
    expect(r.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [409, "Chrono en marche : arrête-le pour saisir un but ou une pénalité."],
    [422, "Le passeur ne peut pas être le buteur."],
    [400, "Match à élimination à égalité (2–2) : indique le vainqueur aux tirs au but."],
    [403, "Interdit"],
    [404, "Not found"],
  ])("%s : levé tout de suite avec le message du back, sans rejeu", async (status, message) => {
    fetchMock.mockResolvedValue(reponse(status, { message }));

    const erreur = await fetchWithRetry("/x", { method: "POST" }).catch((e) => e);

    expect(erreur).toBeInstanceOf(ServerError);
    expect(erreur).toMatchObject({ status, message });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("message en tableau (ValidationPipe) : joint par des virgules", async () => {
    fetchMock.mockResolvedValue(reponse(400, { message: ["a", "b"] }));
    await expect(fetchWithRetry("/x")).rejects.toMatchObject({ status: 400, message: "a, b" });
  });

  it("5xx : rejoué, puis réponse quand le serveur répond", async () => {
    fetchMock.mockResolvedValueOnce(reponse(503)).mockResolvedValueOnce(reponse(200, { ok: 1 }));

    const p = fetchWithRetry("/x", {}, 3, 10);
    await vi.runAllTimersAsync();

    expect((await p).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("5xx persistant : rejoué `retries` fois puis ServerError", async () => {
    fetchMock.mockResolvedValue(reponse(500, { message: "boom" }));

    const p = fetchWithRetry("/x", {}, 2, 10).catch((e) => e);
    await vi.runAllTimersAsync();

    expect(await p).toMatchObject({ status: 500, message: "boom" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("erreur réseau : rejouée, puis NetworkError", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const p = fetchWithRetry("/x", {}, 1, 10).catch((e) => e);
    await vi.runAllTimersAsync();

    expect(await p).toBeInstanceOf(NetworkError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("délai configurable : TimeoutError après timeoutMs, sans rejeu si retries = 0", async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );

    const p = fetchWithRetry("/x", {}, 0, 10, 30_000).catch((e) => e);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(await p).toBeInstanceOf(TimeoutError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries = 0 : aucun rejeu, même en 5xx", async () => {
    fetchMock.mockResolvedValue(reponse(502));
    await expect(fetchWithRetry("/x", {}, 0)).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
