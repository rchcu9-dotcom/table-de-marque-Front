/*
 * Service worker du site (ADR-010) : notifications push et page « Pas de connexion ».
 *
 * Il ne met en cache QUE hors-ligne.html. Les scores, l'API, les images et le code du site passent
 * toujours par le réseau. Il n'est pas traité par Vite : JavaScript simple, sans import.
 *
 * Version de secours : secours/sw-neutre.js, qui copie la partie notifications. Toute modification de
 * cette partie est à reporter là-bas.
 *
 * Changer hors-ligne.html demande d'augmenter la version du cache ci-dessous.
 */
const CACHE = "hors-ligne-v1";
const PAGE_HORS_LIGNE = "/hors-ligne.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(PAGE_HORS_LIGNE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((nom) => nom !== CACHE).map((nom) => caches.delete(nom))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // Seul le chargement d'une page est intercepté. Tout le reste suit son cours normal.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(async () => (await caches.match(PAGE_HORS_LIGNE)) ?? Response.error()),
  );
});

// --- Notifications (copié dans secours/sw-neutre.js) ---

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
