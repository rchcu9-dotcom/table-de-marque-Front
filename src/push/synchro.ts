export type ActionSynchro =
  | { type: "RIEN" }
  | { type: "ENREGISTRER"; equipeId: string }
  /** Clé VAPID changée : l'abonnement du navigateur ne recevra plus rien. */
  | { type: "RECREER"; equipeId: string }
  | { type: "DESABONNER" };

/** Compare équipe suivie, navigateur et serveur. Ne crée jamais un abonnement que l'utilisateur n'a pas demandé. */
export function planifierSynchro(e: {
  equipeSuivie: string | null;
  abonnementNavigateur: boolean;
  /** L'adresse actuelle figure dans les suppressions en attente. */
  suppressionDemandee: boolean;
  cleIdentique: boolean;
  equipeServeur: string | null;
}): ActionSynchro {
  if (!e.abonnementNavigateur) return { type: "RIEN" };
  if (e.equipeSuivie === null || e.suppressionDemandee) return { type: "DESABONNER" };
  if (!e.cleIdentique) return { type: "RECREER", equipeId: e.equipeSuivie };
  if (e.equipeServeur !== e.equipeSuivie) return { type: "ENREGISTRER", equipeId: e.equipeSuivie };
  return { type: "RIEN" };
}
