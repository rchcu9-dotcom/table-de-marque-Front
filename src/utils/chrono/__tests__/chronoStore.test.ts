import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHRONOS_STORAGE_KEY,
  _reinitialiserStore,
  abonner,
  abonnerTick,
  arreter,
  demarrer,
  ecouler,
  lire,
  maintenant,
  reinitialiser,
} from "../chronoStore";

// docs/specs/challenge-saisie-j1-ateliers-gardiens.md — chronos ⏱ Départ / ■ Stop en parallèle.
const cle = (joueur: number, atelier: string) => `gardien:${joueur}:${atelier}`;

describe("chronoStore", () => {
  beforeEach(() => {
    sessionStorage.clear();
    _reinitialiserStore();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("un chrono inconnu est prêt, à 0", () => {
    expect(lire("x")).toEqual({ etat: "pret", debutMs: null, finMs: null });
    expect(ecouler("x", 1_000)).toBe(0);
  });

  it("Départ puis Stop : instants pris au clic, temps figé à l'arrêt", () => {
    demarrer("a", 1_000);
    expect(lire("a").etat).toBe("en_cours");
    expect(ecouler("a", 6_000)).toBe(5_000);
    arreter("a", 15_660);
    expect(lire("a")).toEqual({ etat: "arrete", debutMs: 1_000, finMs: 15_660 });
    expect(ecouler("a", 99_999)).toBe(14_660);
  });

  it("critère 1 : 2 gardiens × 2 ateliers en même temps, départs et arrêts décalés → 4 temps justes", () => {
    demarrer(cle(1, "gardien_gammes"), 10_000);
    demarrer(cle(30, "gardien_vitesse"), 10_400);
    demarrer(cle(1, "gardien_vitesse"), 11_250);
    demarrer(cle(30, "gardien_gammes"), 12_000);

    arreter(cle(30, "gardien_vitesse"), 23_670);
    arreter(cle(1, "gardien_vitesse"), 24_230);
    // Le chrono de l'autre atelier continue pendant ce temps.
    expect(lire(cle(1, "gardien_gammes")).etat).toBe("en_cours");
    expect(ecouler(cle(1, "gardien_gammes"), 30_000)).toBe(20_000);
    arreter(cle(1, "gardien_gammes"), 31_340);
    arreter(cle(30, "gardien_gammes"), 36_050);

    expect(ecouler(cle(1, "gardien_gammes"))).toBe(21_340);
    expect(ecouler(cle(1, "gardien_vitesse"))).toBe(12_980);
    expect(ecouler(cle(30, "gardien_gammes"))).toBe(24_050);
    expect(ecouler(cle(30, "gardien_vitesse"))).toBe(13_270);
  });

  it("arrondi à la milliseconde, jamais négatif", () => {
    demarrer("a", 1_000.4);
    arreter("a", 15_660.9);
    expect(ecouler("a")).toBe(14_661);
    demarrer("b", 5_000);
    expect(ecouler("b", 4_000)).toBe(0);
  });

  it("Stop sans Départ : sans effet ; second Stop : garde le premier arrêt", () => {
    arreter("a", 5_000);
    expect(lire("a").etat).toBe("pret");
    demarrer("b", 0);
    arreter("b", 10_000);
    arreter("b", 20_000);
    expect(ecouler("b")).toBe(10_000);
  });

  it("Départ après un arrêt relance la course (repassage)", () => {
    demarrer("a", 0);
    arreter("a", 10_000);
    demarrer("a", 50_000);
    expect(lire("a")).toEqual({ etat: "en_cours", debutMs: 50_000, finMs: null });
  });

  it("réinitialiser remet le chrono à prêt, sans toucher aux autres", () => {
    demarrer("a", 0);
    demarrer("b", 0);
    reinitialiser("a");
    expect(lire("a").etat).toBe("pret");
    expect(lire("b").etat).toBe("en_cours");
  });

  it("les écouteurs sont prévenus à chaque changement, et l'état est immuable", () => {
    const f = vi.fn();
    const stop = abonner(f);
    const avant = lire("a");
    demarrer("a", 0);
    arreter("a", 1);
    reinitialiser("a");
    reinitialiser("a"); // déjà prêt : pas de notification
    expect(f).toHaveBeenCalledTimes(3);
    expect(lire("a")).toBe(avant);
    stop();
    demarrer("a", 0);
    expect(f).toHaveBeenCalledTimes(3);
  });

  describe("persistance sessionStorage (rechargement de page)", () => {
    it("chronos en cours et arrêtés persistés, prêts retirés", () => {
      demarrer("a", 1_000);
      demarrer("b", 2_000);
      arreter("b", 5_000);
      const stocke = JSON.parse(sessionStorage.getItem(CHRONOS_STORAGE_KEY)!);
      expect(stocke).toEqual({
        a: { etat: "en_cours", debutMs: 1_000, finMs: null },
        b: { etat: "arrete", debutMs: 2_000, finMs: 5_000 },
      });
      reinitialiser("a");
      reinitialiser("b");
      expect(sessionStorage.getItem(CHRONOS_STORAGE_KEY)).toBeNull();
    });

    it("une course en cours est reprise après rechargement", () => {
      demarrer("a", 1_000);
      _reinitialiserStore(); // simule un nouveau chargement du module
      expect(lire("a")).toEqual({ etat: "en_cours", debutMs: 1_000, finMs: null });
      expect(ecouler("a", 3_500)).toBe(2_500);
    });

    it("un stockage illisible est ignoré", () => {
      sessionStorage.setItem(CHRONOS_STORAGE_KEY, "{pas du json");
      expect(lire("a").etat).toBe("pret");
    });

    it("les entrées invalides du stockage sont ignorées", () => {
      sessionStorage.setItem(
        CHRONOS_STORAGE_KEY,
        JSON.stringify({ ok: { etat: "arrete", debutMs: 1, finMs: 2 }, ko: { etat: "pret", debutMs: null } }),
      );
      expect(lire("ok").etat).toBe("arrete");
      expect(lire("ko").etat).toBe("pret");
    });
  });

  describe("boucle d'affichage partagée", () => {
    it("une seule boucle, active seulement si un chrono tourne et qu'on l'écoute", () => {
      vi.useFakeTimers();
      const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
      const t1 = vi.fn();
      const t2 = vi.fn();
      const stop1 = abonnerTick(t1);
      const stop2 = abonnerTick(t2);
      vi.advanceTimersByTime(200);
      expect(t1).not.toHaveBeenCalled(); // aucun chrono en cours

      demarrer("a");
      demarrer("b");
      vi.advanceTimersByTime(200);
      expect(setIntervalSpy).toHaveBeenCalledTimes(1);
      expect(t1).toHaveBeenCalledTimes(4);
      expect(t2).toHaveBeenCalledTimes(4);

      arreter("a");
      arreter("b");
      vi.advanceTimersByTime(200);
      expect(t1).toHaveBeenCalledTimes(4); // plus rien ne tourne : boucle coupée

      demarrer("a");
      stop1();
      stop2();
      vi.advanceTimersByTime(200);
      expect(t1).toHaveBeenCalledTimes(4);
      setIntervalSpy.mockRestore();
    });
  });

  it("maintenant() est monotone", () => {
    const a = maintenant();
    const b = maintenant();
    expect(b).toBeGreaterThanOrEqual(a);
  });
});
