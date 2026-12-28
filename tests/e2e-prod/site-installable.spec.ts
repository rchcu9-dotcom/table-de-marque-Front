import { expect, test } from "@playwright/test";

/**
 * Site déployé, lecture seule : les fichiers du site installable sont-ils servis tels quels ? Un hébergement
 * peut renvoyer index.html à la place d'un fichier absent, ou les garder trop longtemps en cache.
 *
 * E2E_PROD_BASE_URL=https://… pnpm exec playwright test -c playwright.config.prod.ts site-installable
 */
const UN_JOUR_S = 86_400;

function dureeCache(entetes: Record<string, string>): number {
  return Number(/max-age=(\d+)/.exec(entetes["cache-control"] ?? "")?.[1] ?? 0);
}

test("service worker : du JavaScript, sans cache long", async ({ request }) => {
  const reponse = await request.get("/sw.js");
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()["content-type"]).toContain("javascript");
  expect(await reponse.text()).toContain('addEventListener("push"');
  expect(dureeCache(reponse.headers())).toBeLessThanOrEqual(UN_JOUR_S);
});

test("manifeste et icônes", async ({ request }) => {
  const reponse = await request.get("/manifest.json");
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()["content-type"]).toContain("json");
  expect(dureeCache(reponse.headers())).toBeLessThanOrEqual(UN_JOUR_S);
  const manifeste = (await reponse.json()) as { name: string; icons: { src: string }[] };
  expect(manifeste.name).toBe("Tournoi RCHC U11");
  for (const src of [...manifeste.icons.map((i) => i.src), "/icones/apple-touch-icon.png"]) {
    const icone = await request.get(src);
    expect(icone.status(), src).toBe(200);
    expect(icone.headers()["content-type"], src).toContain("image/png");
  }
});

test("page hors ligne", async ({ request }) => {
  const reponse = await request.get("/hors-ligne.html");
  expect(reponse.status()).toBe(200);
  expect(await reponse.text()).toContain("<h1>Pas de connexion</h1>");
});
