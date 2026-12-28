/**
 * Chronomètres de la table de marque (lot « Saisie du challenge », Arch A3).
 *
 * Store de module, HORS React : un chrono continue de tourner quand l'opérateur
 * change de joueur, d'atelier ou de panneau, ou quand le composant est démonté.
 * Plusieurs chronos (plusieurs gardiens, 2 ateliers) tournent en parallèle, chacun
 * identifié par une clé libre (ex. `gardien:42:gardien_gammes`).
 *
 * Mesure : instants pris AU CLIC sur une horloge monotone
 * (`performance.timeOrigin + performance.now()`), le rendu n'intervient pas.
 * Affichage : une seule boucle (50 ms) partagée, active seulement si au moins
 * un chrono tourne et qu'un composant l'écoute.
 * Persistance : `sessionStorage` (`tdm-chronos`), un rechargement ne perd pas
 * une course.
 */

export type ChronoEtat = {
  etat: "pret" | "en_cours" | "arrete";
  debutMs: number | null;
  finMs: number | null;
};

export const CHRONO_PRET: ChronoEtat = Object.freeze({
  etat: "pret",
  debutMs: null,
  finMs: null,
}) as ChronoEtat;

export const CHRONOS_STORAGE_KEY = "tdm-chronos";
const TICK_MS = 50;

type Ecouteur = () => void;

let etats = new Map<string, ChronoEtat>();
let charge = false;
const ecouteurs = new Set<Ecouteur>();
const ecouteursTick = new Set<Ecouteur>();
let tickId: ReturnType<typeof setInterval> | null = null;

/** Horloge monotone, en ms depuis l'époque (comparable entre rechargements). */
export function maintenant(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return (performance.timeOrigin ?? 0) + performance.now();
  }
  return Date.now();
}

function charger(): void {
  if (charge) return;
  charge = true;
  try {
    const brut = sessionStorage.getItem(CHRONOS_STORAGE_KEY);
    if (!brut) return;
    const lu = JSON.parse(brut) as Record<string, ChronoEtat>;
    for (const [cle, e] of Object.entries(lu)) {
      if ((e.etat === "en_cours" || e.etat === "arrete") && typeof e.debutMs === "number") {
        etats.set(cle, { etat: e.etat, debutMs: e.debutMs, finMs: e.finMs ?? null });
      }
    }
  } catch {
    // Stockage indisponible ou illisible : on repart sans chrono.
  }
}

function persister(): void {
  try {
    const obj: Record<string, ChronoEtat> = {};
    etats.forEach((e, cle) => {
      if (e.etat !== "pret") obj[cle] = e;
    });
    if (Object.keys(obj).length === 0) sessionStorage.removeItem(CHRONOS_STORAGE_KEY);
    else sessionStorage.setItem(CHRONOS_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Navigation privée : pas de persistance, les chronos restent en mémoire.
  }
}

function auMoinsUnEnCours(): boolean {
  for (const e of etats.values()) if (e.etat === "en_cours") return true;
  return false;
}

function majBoucle(): void {
  const doitTourner = ecouteursTick.size > 0 && auMoinsUnEnCours();
  if (doitTourner && tickId === null) {
    tickId = setInterval(() => ecouteursTick.forEach((f) => f()), TICK_MS);
  } else if (!doitTourner && tickId !== null) {
    clearInterval(tickId);
    tickId = null;
  }
}

function ecrire(cle: string, etat: ChronoEtat): void {
  charger();
  const suivant = new Map(etats);
  if (etat.etat === "pret") suivant.delete(cle);
  else suivant.set(cle, etat);
  etats = suivant;
  persister();
  majBoucle();
  ecouteurs.forEach((f) => f());
}

export function lire(cle: string): ChronoEtat {
  charger();
  return etats.get(cle) ?? CHRONO_PRET;
}

/** Démarre (ou relance) le chrono : départ = instant du clic. */
export function demarrer(cle: string, instant: number = maintenant()): void {
  ecrire(cle, { etat: "en_cours", debutMs: instant, finMs: null });
}

/** Arrête le chrono : fin = instant du clic. Sans effet s'il ne tourne pas. */
export function arreter(cle: string, instant: number = maintenant()): void {
  const e = lire(cle);
  if (e.etat !== "en_cours" || e.debutMs === null) return;
  ecrire(cle, { etat: "arrete", debutMs: e.debutMs, finMs: instant });
}

export function reinitialiser(cle: string): void {
  if (lire(cle).etat === "pret") return;
  ecrire(cle, CHRONO_PRET);
}

/** Temps écoulé en ms (arrondi), à l'instant donné pour un chrono qui tourne. */
export function ecouler(cle: string, instant: number = maintenant()): number {
  return ecoulerEtat(lire(cle), instant);
}

export function ecoulerEtat(e: ChronoEtat, instant: number = maintenant()): number {
  if (e.debutMs === null) return 0;
  const fin = e.etat === "arrete" && e.finMs !== null ? e.finMs : instant;
  return Math.max(0, Math.round(fin - e.debutMs));
}

/** Abonnement aux changements d'état (useSyncExternalStore). */
export function abonner(f: Ecouteur): () => void {
  ecouteurs.add(f);
  return () => {
    ecouteurs.delete(f);
  };
}

/** Abonnement à la boucle d'affichage partagée (temps qui défile). */
export function abonnerTick(f: Ecouteur): () => void {
  ecouteursTick.add(f);
  majBoucle();
  return () => {
    ecouteursTick.delete(f);
    majBoucle();
  };
}

/** Tests uniquement : remet le store à zéro. */
export function _reinitialiserStore(): void {
  etats = new Map();
  charge = false;
  ecouteurs.clear();
  ecouteursTick.clear();
  if (tickId !== null) clearInterval(tickId);
  tickId = null;
}
