import { describe, expect, it } from "vitest";
import { planifierSynchro } from "../synchro";

describe("planifierSynchro", () => {
  const cas = [
    // [équipe suivie, abonnement du navigateur, même clé, équipe du serveur] → action
    [null, false, true, null, { type: "RIEN" }],
    [null, false, true, "Rennes", { type: "RIEN" }],
    ["Rennes", false, true, null, { type: "RIEN" }],
    ["Rennes", false, false, "Brest", { type: "RIEN" }],
    [null, true, true, "Rennes", { type: "DESABONNER" }],
    [null, true, false, null, { type: "DESABONNER" }],
    ["Rennes", true, true, "Rennes", { type: "RIEN" }],
    ["Rennes", true, true, "Brest", { type: "ENREGISTRER", equipeId: "Rennes" }],
    ["Rennes", true, true, null, { type: "ENREGISTRER", equipeId: "Rennes" }],
    ["Rennes", true, false, "Rennes", { type: "RECREER", equipeId: "Rennes" }],
    ["Rennes", true, false, null, { type: "RECREER", equipeId: "Rennes" }],
  ] as const;

  it.each(cas)("suivie=%s, navigateur=%s, même clé=%s, serveur=%s", (equipeSuivie, abonnementNavigateur, cleIdentique, equipeServeur, attendu) => {
    expect(planifierSynchro({ equipeSuivie, abonnementNavigateur, suppressionDemandee: false, cleIdentique, equipeServeur })).toEqual(attendu);
  });

  // Équipe toujours suivie : sans cette règle, l'appareil serait réabonné contre la volonté de l'utilisateur.
  it.each([
    [true, "Rennes"],
    [true, null],
    [false, null],
  ])("suppression demandée (même clé=%s, serveur=%s) : DESABONNER", (cleIdentique, equipeServeur) => {
    const e = { equipeSuivie: "Rennes", suppressionDemandee: true, cleIdentique, equipeServeur };
    expect(planifierSynchro({ ...e, abonnementNavigateur: true })).toEqual({ type: "DESABONNER" });
    expect(planifierSynchro({ ...e, abonnementNavigateur: false })).toEqual({ type: "RIEN" });
  });
});
