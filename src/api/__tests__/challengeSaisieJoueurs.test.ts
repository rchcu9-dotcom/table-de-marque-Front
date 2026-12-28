import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({ getApiBaseUrl: () => "http://api" }));
vi.mock("../fetchWithRetry", () => ({ fetchWithRetry: vi.fn() }));
import { fetchWithRetry } from "../fetchWithRetry";
import {
  ATELIERS_SAISIE_CHAMP,
  annulerSaisie,
  appelerEquipe,
  enregistrerResultatChamp,
  fetchClassementProvisoire,
  fetchFil,
  fetchParametresChallenge,
  marquerPresenceChamp,
  terminerPassage,
  updateParametresChallenge,
} from "../challengeSaisie";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md — routes privées de la feature 1.

const reponse = (corps: unknown) => ({ json: async () => corps }) as Response;
const LECTURE = { headers: { Authorization: "Bearer tok" } };
const JSON_H = { Authorization: "Bearer tok", "Content-Type": "application/json" };

describe("api challengeSaisie : ateliers joueurs J1", () => {
  beforeEach(() => {
    vi.mocked(fetchWithRetry).mockReset().mockResolvedValue(reponse({ ok: 1 }));
  });

  it("ordre imposé des ateliers : vitesse, tir, glisse", () => {
    expect(ATELIERS_SAISIE_CHAMP).toEqual(["vitesse", "tir", "glisse"]);
  });

  it("lectures (fil, classement, paramètres) : Bearer, nouvelles tentatives par défaut", async () => {
    await expect(fetchFil("tok")).resolves.toEqual({ ok: 1 });
    await fetchClassementProvisoire("glisse", "tok");
    await fetchClassementProvisoire("tir", "tok", 10);
    await fetchParametresChallenge(3, "tok");
    expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
      ["http://api/challenge-saisie/fil", LECTURE],
      ["http://api/challenge-saisie/champ/glisse/classement?limit=5", LECTURE],
      ["http://api/challenge-saisie/champ/tir/classement?limit=10", LECTURE],
      ["http://api/challenge-saisie/editions/3/parametres", LECTURE],
    ]);
  });

  it("appeler et terminer : POST sans corps, sans nouvelle tentative", async () => {
    await appelerEquipe(10, "tok");
    await terminerPassage(10, "tok");
    expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
      ["http://api/challenge-saisie/equipes/10/appeler", { method: "POST", headers: LECTURE.headers }, 0],
      ["http://api/challenge-saisie/equipes/10/terminer", { method: "POST", headers: LECTURE.headers }, 0],
    ]);
  });

  it("résultat d'un atelier : PUT JSON, sans nouvelle tentative", async () => {
    await enregistrerResultatChamp(7, "glisse", { tempsMs: 18_200, portes: 2, source: "CHRONO" }, "tok");
    await enregistrerResultatChamp(7, "tir", { tirs: [0, 3, 2] }, "tok");
    expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
      [
        "http://api/challenge-saisie/joueurs/7/champ/glisse",
        { method: "PUT", headers: JSON_H, body: JSON.stringify({ tempsMs: 18_200, portes: 2, source: "CHRONO" }) },
        0,
      ],
      ["http://api/challenge-saisie/joueurs/7/champ/tir", { method: "PUT", headers: JSON_H, body: '{"tirs":[0,3,2]}' }, 0],
    ]);
  });

  it("présence, annulation, pénalités : bonnes routes, sans nouvelle tentative", async () => {
    await marquerPresenceChamp(7, "vitesse", true, "tok");
    await annulerSaisie(41, "tok");
    await updateParametresChallenge(3, { penalitePorteS: 3 }, "tok");
    expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
      ["http://api/challenge-saisie/joueurs/7/champ/vitesse/presence", { method: "PUT", headers: JSON_H, body: '{"absent":true}' }, 0],
      ["http://api/challenge-saisie/saisies/41/annuler", { method: "POST", headers: LECTURE.headers }, 0],
      ["http://api/challenge-saisie/editions/3/parametres", { method: "PUT", headers: JSON_H, body: '{"penalitePorteS":3}' }, 0],
    ]);
  });
});
