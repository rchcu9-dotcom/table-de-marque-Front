import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({ getApiBaseUrl: () => "http://api" }));
vi.mock("../fetchWithRetry", () => ({ fetchWithRetry: vi.fn() }));
import { fetchWithRetry } from "../fetchWithRetry";
import { fetchFinalesVitesse, rouvrirCourseFinale, validerCourseFinale } from "../challengeSaisie";
import { fetchChallengeVitesseFinales } from "../challenge";

// docs/specs/challenge-saisie-j2-finales-vitesse-joueurs.md — routes des finales du J2.
const headers = { Authorization: "Bearer tok" };

describe("api : finales vitesse J2", () => {
  beforeEach(() => {
    vi.mocked(fetchWithRetry).mockReset().mockResolvedValue({ json: async () => ({ ok: 1 }) } as Response);
  });

  it("lecture, validation et réouverture : une écriture n'est jamais rejouée", async () => {
    const arrivees = [{ taJoueurId: 1, place: 1, abandon: false }];
    await expect(fetchFinalesVitesse("tok")).resolves.toEqual({ ok: 1 });
    await expect(validerCourseFinale({ tour: "QF", numero: 3 }, arrivees, "tok")).resolves.toEqual({ ok: 1 });
    await expect(rouvrirCourseFinale({ tour: "DF", numero: 2 }, "tok")).resolves.toEqual({ ok: 1 });
    expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
      ["http://api/challenge-saisie/finales/vitesse", { headers }],
      [
        "http://api/challenge-saisie/finales/vitesse/courses/QF/3",
        { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ arrivees }) },
        0,
      ],
      ["http://api/challenge-saisie/finales/vitesse/courses/DF/2/rouvrir", { method: "POST", headers }, 0],
    ]);
  });

  it("lecture publique : /challenge/vitesse/j2, sans jeton", async () => {
    await fetchChallengeVitesseFinales();
    const [url, options] = vi.mocked(fetchWithRetry).mock.calls[0];
    expect(url).toMatch(/\/challenge\/vitesse\/j2$/);
    expect(options).toBeUndefined();
  });
});
