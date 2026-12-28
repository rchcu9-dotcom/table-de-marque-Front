import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({ getApiBaseUrl: () => "http://api" }));
vi.mock("../fetchWithRetry", () => ({ fetchWithRetry: vi.fn() }));
import { fetchWithRetry } from "../fetchWithRetry";
import {
  enregistrerTempsAtelier,
  fetchEquipesChallenge,
  fetchPassageEquipe,
  marquerPresence,
} from "../challengeSaisie";

const reponse = (corps: unknown) => ({ json: async () => corps }) as Response;

describe("api challengeSaisie (routes privées challenge-saisie/*)", () => {
  beforeEach(() => {
    vi.mocked(fetchWithRetry).mockReset().mockResolvedValue(reponse({ ok: 1 }));
  });

  it("lectures : jeton Bearer, nouvelles tentatives par défaut", async () => {
    await fetchEquipesChallenge("tok");
    await fetchPassageEquipe(10, "tok");
    expect(fetchWithRetry).toHaveBeenNthCalledWith(1, "http://api/challenge-saisie/equipes", {
      headers: { Authorization: "Bearer tok" },
    });
    expect(fetchWithRetry).toHaveBeenNthCalledWith(2, "http://api/challenge-saisie/equipes/10/passage", {
      headers: { Authorization: "Bearer tok" },
    });
  });

  it("enregistrer un temps : PUT, corps JSON, sans nouvelle tentative", async () => {
    await expect(enregistrerTempsAtelier(7, "gardien_vitesse", { tempsMs: 13_270, source: "CHRONO" }, "tok")).resolves.toEqual({ ok: 1 });
    expect(fetchWithRetry).toHaveBeenCalledWith(
      "http://api/challenge-saisie/joueurs/7/ateliers/gardien_vitesse",
      {
        method: "PUT",
        headers: { Authorization: "Bearer tok", "Content-Type": "application/json" },
        body: JSON.stringify({ tempsMs: 13_270, source: "CHRONO" }),
      },
      0,
    );
  });

  it("présence : PUT, sans nouvelle tentative", async () => {
    await marquerPresence(7, { absent: true }, "tok");
    expect(fetchWithRetry).toHaveBeenCalledWith(
      "http://api/challenge-saisie/joueurs/7/presence",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ absent: true }) }),
      0,
    );
  });
});
