import { describe, it, expect } from "vitest";
import { erreurNbEquipesCible, messageErreurSimulation } from "../messageErreurSimulation";
import { NetworkError, ServerError, TimeoutError } from "../../api/errors";

describe("messageErreurSimulation", () => {
  it.each([400, 401, 403, 404, 500, 503])("HTTP %i : titre avec le code et conseil non vide", (status) => {
    const m = messageErreurSimulation(new ServerError(status, "message du back"));
    expect(m.titre).toBe(`Échec de la simulation (HTTP ${status})`);
    expect(m.detail).toBe("message du back");
    expect(m.conseil).toBeTruthy();
  });

  it("HTTP sans message : détail explicite plutôt que vide", () => {
    expect(messageErreurSimulation(new ServerError(500, "")).detail).toMatch(/aucun message/);
  });

  it("délai dépassé", () => {
    const m = messageErreurSimulation(new TimeoutError());
    expect(m.titre).toMatch(/délai dépassé/);
    expect(m.detail).toMatch(/30 s/);
  });

  it("back injoignable", () => {
    const m = messageErreurSimulation(new NetworkError("Failed to fetch"));
    expect(m.titre).toMatch(/serveur injoignable/);
    expect(m.detail).toMatch(/Failed to fetch/);
  });

  it("erreur quelconque : jamais de message vide", () => {
    expect(messageErreurSimulation(new Error("x")).detail).toBe("x");
    expect(messageErreurSimulation("??").detail).toBe("Erreur inconnue.");
  });
});

describe("erreurNbEquipesCible", () => {
  it.each(["", "  ", "1", "12", " 40 "])("« %s » est accepté", (s) => {
    expect(erreurNbEquipesCible(s)).toBeNull();
  });

  it.each(["0", "00", "-1", "2.5", "1e2", "douze", "+3"])("« %s » est refusé", (s) => {
    expect(erreurNbEquipesCible(s)).toBe("Saisir un nombre entier supérieur à 0, ou laisser vide.");
  });
});
