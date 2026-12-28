import type { AbonnementPush } from "../api/notifications";
import { attendreServiceWorker, lireServiceWorker } from "./serviceWorker";

function decoderCle(cle: string): Uint8Array<ArrayBuffer> {
  const base64 = cle.replace(/-/g, "+").replace(/_/g, "/");
  const binaire = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const octets = new Uint8Array(new ArrayBuffer(binaire.length));
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

export async function lireAbonnementNavigateur(): Promise<PushSubscription | null> {
  const enregistrement = await lireServiceWorker();
  return (await enregistrement?.pushManager?.getSubscription()) ?? null;
}

export async function creerAbonnementNavigateur(clePublique: string): Promise<PushSubscription> {
  const enregistrement = await attendreServiceWorker();
  return enregistrement.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decoderCle(clePublique),
  });
}

/** L'abonnement a-t-il été créé avec cette clé VAPID ? Oui si le navigateur ne donne pas la clé. */
export function cleIdentique(abonnement: PushSubscription, clePublique: string): boolean {
  const cle = abonnement.options?.applicationServerKey;
  if (!cle) return true;
  const actuelle = new Uint8Array(cle);
  const attendue = decoderCle(clePublique);
  return actuelle.length === attendue.length && actuelle.every((octet, i) => octet === attendue[i]);
}

export function versAbonnementPush(abonnement: PushSubscription): AbonnementPush {
  const { endpoint, keys } = abonnement.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error("Abonnement du navigateur incomplet");
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
