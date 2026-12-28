const DELAI_ACTIVATION_MS = 10_000;

/**
 * Enregistre `/sw.js`, en version construite seulement : avec le serveur de dev, il gênerait le
 * rechargement à chaud. Un échec est ignoré, le site fonctionne sans.
 */
export async function enregistrerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  } catch (e) {
    console.warn("Service worker non enregistré", e);
  }
}

/** Service worker en place, ou null. N'attend rien : sert à lire l'état. */
export async function lireServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Service worker actif, prêt pour un abonnement. Lève s'il n'est pas prêt à temps. */
export async function attendreServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!(await lireServiceWorker())) {
    await enregistrerServiceWorker();
    if (!(await lireServiceWorker())) throw new Error("Service worker absent");
  }
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, rejeter) => {
        minuterie = setTimeout(() => rejeter(new Error("Service worker pas prêt")), DELAI_ACTIVATION_MS);
      }),
    ]);
  } finally {
    clearTimeout(minuterie);
  }
}
