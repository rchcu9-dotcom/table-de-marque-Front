import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../env", () => ({ getApiBaseUrl: () => "http://api" }));
vi.mock("../fetchWithRetry", () => ({ fetchWithRetry: vi.fn() }));
import { fetchWithRetry } from "../fetchWithRetry";
import {
  enregistrerAbonnement,
  fetchConfigurationNotifications,
  fetchEquipeAbonnee,
  supprimerAbonnement,
} from "../notifications";

const repondre = (corps: unknown) =>
  vi.mocked(fetchWithRetry).mockResolvedValue({ json: async () => corps } as Response);
const post = (corps: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(corps),
});
beforeEach(() => vi.mocked(fetchWithRetry).mockReset());

it("configuration : un seul nouvel essai", async () => {
  repondre({ active: true, clePublique: "k" });
  await expect(fetchConfigurationNotifications()).resolves.toEqual({ active: true, clePublique: "k" });
  expect(fetchWithRetry).toHaveBeenCalledWith("http://api/notifications/configuration", {}, 1);
});

it("abonnement, état, désabonnement : l'adresse passe dans le corps, jamais dans l'URL", async () => {
  const demande = {
    equipeId: "Rennes",
    langue: "fr" as const,
    abonnement: { endpoint: "https://e", keys: { p256dh: "p", auth: "a" } },
  };
  repondre({ equipeId: "Rennes" });
  await enregistrerAbonnement(demande);
  await expect(fetchEquipeAbonnee("https://e")).resolves.toBe("Rennes");
  await supprimerAbonnement("https://e");
  expect(vi.mocked(fetchWithRetry).mock.calls).toEqual([
    ["http://api/notifications/abonnement", post(demande), 1],
    ["http://api/notifications/abonnement/etat", post({ endpoint: "https://e" }), 1],
    ["http://api/notifications/desabonnement", post({ endpoint: "https://e" }), 0, undefined, 5_000],
  ]);
});
