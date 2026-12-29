/*
 * Service worker de SECOURS. Il n'est pas déployé : à copier sur public/sw.js en cas de problème.
 * Procédure : docs/guides/service-worker-secours.md (dépôt racine).
 *
 * Il n'intercepte aucune requête et vide tous les caches : le site redevient un site ordinaire. Il garde
 * les notifications, car se désenregistrer supprimerait l'abonnement de tous les appareils.
 */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.map((nom) => caches.delete(nom))))
      .then(() => self.clients.claim()),
  );
});

// --- Notifications (copié de public/sw.js) ---

const TITRE_SECOURS = "Des nouvelles de votre équipe";

function texteOu(valeur, defaut) {
  return typeof valeur === "string" && valeur.trim() !== "" ? valeur : defaut;
}

function lireMessage(event) {
  try {
    const message = event.data.json();
    return message && typeof message === "object" ? message : {};
  } catch {
    return {};
  }
}

/** Adresse du site à ouvrir. Une adresse externe ou illisible mène à l'accueil. */
function adresseDuSite(url) {
  const accueil = new URL("/", self.location.origin).href;
  try {
    const adresse = new URL(texteOu(url, "/"), self.location.origin);
    return adresse.origin === self.location.origin ? adresse.href : accueil;
  } catch {
    return accueil;
  }
}

self.addEventListener("push", (event) => {
  // iOS retire l'abonnement si une réception n'affiche rien : on affiche toujours quelque chose.
  const message = lireMessage(event);
  const options = {
    body: texteOu(message.texte, ""),
    icon: "/icones/icone-192.png",
    data: { url: adresseDuSite(message.url) },
  };
  const tag = texteOu(message.tag, "");
  if (tag) {
    // Le tag remplace la notification précédente ; renotify évite que la nouvelle reste muette.
    options.tag = tag;
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(texteOu(message.titre, TITRE_SECOURS), options));
});

/** Une saisie peut y être en cours : ces pages (et celles en dessous) ne sont jamais rechargées. */
const PAGES_DE_SAISIE = ["/inscription", "/admin", "/table-de-marque"];

function reutilisable(onglet) {
  const chemin = new URL(onglet.url).pathname;
  return !PAGES_DE_SAISIE.some((page) => chemin === page || chemin.startsWith(`${page}/`));
}

async function ouvrir(adresse) {
  const onglets = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const onglet = onglets.find((o) => o.url === adresse) ?? onglets.find(reutilisable);
  if (onglet) {
    try {
      const actif = await onglet.focus();
      if (actif.url === adresse || (await actif.navigate(adresse))) return;
    } catch {
      // Onglet non contrôlé ou fermé entre-temps : on en ouvre un nouveau.
    }
  }
  await self.clients.openWindow(adresse);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(ouvrir(adresseDuSite(event.notification.data?.url)));
});
