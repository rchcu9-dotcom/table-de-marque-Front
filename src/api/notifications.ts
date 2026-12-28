import { getApiBaseUrl } from "./env";
import { fetchWithRetry } from "./fetchWithRetry";

/** Contrat : back/doc/features/notifications.md */
export type ConfigurationNotifications = {
  /** false : clés VAPID absentes, tables absentes ou hors période du tournoi. */
  active: boolean;
  clePublique: string | null;
};

export type AbonnementPush = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type LangueNotifications = "fr" | "en";

const UN_NOUVEL_ESSAI = 1;
const DELAI_SUPPRESSION_MS = 5_000;

function envoyer(
  route: string,
  corps: unknown,
  reglages: [retries: number, baseDelay?: number, timeoutMs?: number] = [UN_NOUVEL_ESSAI],
): Promise<Response> {
  return fetchWithRetry(
    `${getApiBaseUrl()}/notifications/${route}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    },
    ...reglages,
  );
}

export async function fetchConfigurationNotifications(): Promise<ConfigurationNotifications> {
  const res = await fetchWithRetry(
    `${getApiBaseUrl()}/notifications/configuration`,
    {},
    UN_NOUVEL_ESSAI,
  );
  return res.json();
}

export async function enregistrerAbonnement(demande: {
  equipeId: string;
  langue: LangueNotifications;
  abonnement: AbonnementPush;
}): Promise<void> {
  await envoyer("abonnement", demande);
}

/** Équipe connue du serveur pour cet appareil, null s'il ne le connaît pas. */
export async function fetchEquipeAbonnee(endpoint: string): Promise<string | null> {
  const res = await envoyer("abonnement/etat", { endpoint });
  const { equipeId } = (await res.json()) as { equipeId: string | null };
  return equipeId;
}

/** Un seul essai, court : une suppression ratée est reprise plus tard (push/suppressionsEnAttente.ts). */
export async function supprimerAbonnement(endpoint: string): Promise<void> {
  await envoyer("desabonnement", { endpoint }, [0, undefined, DELAI_SUPPRESSION_MS]);
}
