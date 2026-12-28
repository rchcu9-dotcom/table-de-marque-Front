import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({ getApiBaseUrl: () => "http://api" }));
vi.mock("../fetchWithRetry", () => ({ fetchWithRetry: vi.fn() }));
import { fetchWithRetry } from "../fetchWithRetry";
import {
  enregistrerMitraillette,
  fetchFinalesVitesse,
  fetchMitraillette,
  marquerPresenceMitraillette,
  rouvrirCourseFinale,
  validerCourseFinale,
} from "../challengeSaisie";
import { fetchChallengeGardienFinales, fetchChallengeMitraillette } from "../challenge";

// docs/specs/challenge-saisie-j2-gardiens-vitesse-et-mitraillette.md — routes des gardiens du J2.
const headers = { Authorization: "Bearer tok" };
const json = { ...headers, "Content-Type": "application/json" };
const appels = () => vi.mocked(fetchWithRetry).mock.calls;

describe("api : gardiens J2", () => {
  beforeEach(() => {
    vi.mocked(fetchWithRetry).mockReset().mockResolvedValue({ json: async () => ({ ok: 1 }) } as Response);
  });

  it("finales : chemin des gardiens, une écriture n'est jamais rejouée", async () => {
    await fetchFinalesVitesse("tok", "vitesse_gardiens");
    await validerCourseFinale({ tour: "DF", numero: 3 }, [], "tok", "vitesse_gardiens");
    await rouvrirCourseFinale({ tour: "DF", numero: 2 }, "tok", "vitesse_gardiens");
    const base = "http://api/challenge-saisie/finales/vitesse-gardiens";
    expect(appels()).toEqual([
      [base, { headers }],
      [`${base}/courses/DF/3`, { method: "PUT", headers: json, body: '{"arrivees":[]}' }, 0],
      [`${base}/courses/DF/2/rouvrir`, { method: "POST", headers }, 0],
    ]);
  });

  it("mitraillette : lecture, buts et présence", async () => {
    await expect(fetchMitraillette("tok")).resolves.toEqual({ ok: 1 });
    await enregistrerMitraillette(7, 0, "tok");
    await marquerPresenceMitraillette(7, true, "tok");
    const base = "http://api/challenge-saisie/mitraillette";
    expect(appels()).toEqual([
      [base, { headers }],
      [`${base}/gardiens/7/resultat`, { method: "PUT", headers: json, body: '{"buts":0}' }, 0],
      [`${base}/gardiens/7/presence`, { method: "PUT", headers: json, body: '{"absent":true}' }, 0],
    ]);
  });

  it("lecture publique : sans jeton", async () => {
    await fetchChallengeGardienFinales();
    await fetchChallengeMitraillette();
    expect(appels().map(([u]) => String(u).replace(/^.*(?=\/challenge\/)/, ""))).toEqual(["/challenge/gardien/j2", "/challenge/gardien/mitraillette"]);
    expect(appels().every(([, o]) => o === undefined)).toBe(true);
  });
});
