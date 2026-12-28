/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  enregistrerAbonnement,
  fetchConfigurationNotifications,
  fetchEquipeAbonnee,
  supprimerAbonnement,
  type LangueNotifications,
} from "../api/notifications";
import { ServerError } from "../api/errors";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import {
  cleIdentique,
  creerAbonnementNavigateur,
  lireAbonnementNavigateur,
  versAbonnementPush,
} from "../push/abonnementNavigateur";
import { detecterSupport } from "../push/support";
import { ajouterSuppression, lireSuppressions, retirerSuppression } from "../push/suppressionsEnAttente";
import { planifierSynchro } from "../push/synchro";
import { useSelectedTeam } from "./SelectedTeamProvider";

export type EtatNotifications =
  /** Fonction inactive ou configuration injoignable. */
  | { etat: "MASQUE" }
  | { etat: "IOS_A_INSTALLER" | "IOS_TROP_ANCIEN" | "INCOMPATIBLE" | "REFUSE" }
  | { etat: "PROPOSE" | "EN_COURS" }
  | { etat: "ABONNE"; equipe: string }
  | { etat: "ERREUR"; motif: "DEBIT" | "AUTRE" };

export type NotificationsContexte = {
  notifications: EtatNotifications;
  /** À appeler directement depuis un clic : Safari refuse sinon la demande d'autorisation. */
  activer: () => Promise<void>;
  desactiver: () => Promise<void>;
};

const HORS_PROVIDER: NotificationsContexte = {
  notifications: { etat: "MASQUE" },
  activer: async () => {},
  desactiver: async () => {},
};

const Contexte = createContext<NotificationsContexte>(HORS_PROVIDER);

/** Première clé exclue de la persistance (queryPersist.ts) : une ancienne clé VAPID ne doit pas resservir. */
export const NOTIFICATIONS_QUERY_KEY = ["notifications", "configuration"] as const;

type Phase = "REPOS" | "EN_COURS" | "ERREUR_DEBIT" | "ERREUR_AUTRE";

function lireAutorisation(): NotificationPermission {
  return typeof Notification === "undefined" ? "default" : Notification.permission;
}

function langueNavigateur(): LangueNotifications {
  return navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en";
}

/** Vrai si le navigateur n'a plus cet abonnement. Ne lève jamais. */
async function desabonnerNavigateur(abonnement: PushSubscription): Promise<boolean> {
  try {
    if (await abonnement.unsubscribe()) return true;
  } catch (e) {
    console.warn("Notifications : désabonnement du navigateur impossible", e);
  }
  try {
    return (await lireAbonnementNavigateur())?.endpoint !== abonnement.endpoint;
  } catch {
    return false;
  }
}

/** Nouvel abonnement pour une nouvelle clé VAPID. L'ancienne adresse sera supprimée du serveur à la reprise. */
async function remplacerAbonnement(ancien: PushSubscription, cle: string): Promise<PushSubscription> {
  if (!(await desabonnerNavigateur(ancien))) throw new Error("Ancien abonnement impossible à retirer");
  ajouterSuppression(ancien.endpoint);
  return creerAbonnementNavigateur(cle);
}

/**
 * Supprime du serveur les adresses en attente. L'abonnement actuel du navigateur n'est pas concerné :
 * c'est la synchronisation qui le retire. Ne lève jamais : ce qui échoue sera repris.
 */
async function reprendreSuppressions(): Promise<void> {
  if (lireSuppressions().length === 0) return;
  try {
    const actuel = (await lireAbonnementNavigateur())?.endpoint;
    // La plus récente d'abord : c'est celle que l'utilisateur vient de demander.
    for (const endpoint of lireSuppressions().reverse()) {
      if (endpoint === actuel) continue;
      try {
        await supprimerAbonnement(endpoint);
      } catch (e) {
        // 400 : adresse refusée, un nouvel essai n'y changerait rien.
        if (!(e instanceof ServerError && e.status === 400)) throw e;
      }
      retirerSuppression(endpoint);
    }
  } catch (e) {
    console.warn("Notifications : suppression reportée", e);
  }
}

/**
 * Abonnement de cet appareil aux appels de l'équipe suivie (ADR-010).
 * Réagit à tout changement de `selectedTeam`, quelle qu'en soit la cause : changement d'équipe,
 * « Ne plus suivre », connexion, déconnexion (SelectedTeamAuthSync).
 */
export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { selectedTeam } = useSelectedTeam();
  const { planningPublie } = useInscriptionSession();
  const queryClient = useQueryClient();
  const [support] = useState(detecterSupport);
  const [autorisation, setAutorisation] = useState(lireAutorisation);
  const [phase, setPhase] = useState<Phase>("REPOS");
  /** Équipe confirmée par le serveur pour l'abonnement actuel du navigateur. */
  const [equipeAbonnee, setEquipeAbonnee] = useState<string | null>(null);

  const { data: configuration } = useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: fetchConfigurationNotifications,
    enabled: planningPublie,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
  const clePublique =
    planningPublie && configuration?.active ? configuration.clePublique || null : null;

  const equipeId = selectedTeam?.id ?? null;
  // Les tâches en file lisent les valeurs du moment, pas celles de leur création.
  const courant = useRef({ equipeId, clePublique });
  useEffect(() => {
    courant.current = { equipeId, clePublique };
  }, [equipeId, clePublique]);

  /** Dernière réponse du serveur, pour ne pas la redemander à chaque changement d'équipe. */
  const serveur = useRef<{ endpoint: string; equipeId: string | null } | null>(null);
  const file = useRef<Promise<void>>(Promise.resolve());
  const activationEnCours = useRef(false);
  /** La dernière activation a échoué : son message reste affiché jusqu'à la prochaine action. */
  const activationEnEchec = useRef(false);
  const synchroEnEchec = useRef(false);
  const derniereAutorisation = useRef(autorisation);

  /** Vrai si l'autorisation a changé depuis la dernière lecture. */
  const noterAutorisation = useCallback((lue: NotificationPermission): boolean => {
    const changee = derniereAutorisation.current !== lue;
    derniereAutorisation.current = lue;
    setAutorisation(lue);
    return changee;
  }, []);

  /** Une seule opération à la fois : chacune lit puis modifie l'abonnement du navigateur. */
  const enFile = useCallback((tache: () => Promise<void>): Promise<void> => {
    const suite = file.current.then(tache);
    file.current = suite.catch(() => {});
    return suite;
  }, []);

  const signalerEchec = useCallback(
    (erreur: unknown) => {
      console.warn("Notifications : échec", erreur);
      const statut = erreur instanceof ServerError ? erreur.status : null;
      setEquipeAbonnee(null);
      setPhase(statut === 429 ? "ERREUR_DEBIT" : "ERREUR_AUTRE");
      // 503 : la fonction vient d'être coupée côté serveur, l'entrée doit disparaître.
      if (statut === 503) void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
    [queryClient],
  );

  const enregistrer = useCallback(async (abonnement: PushSubscription, id: string) => {
    // Une demande d'abonnement annule une suppression encore en attente.
    retirerSuppression(abonnement.endpoint);
    await enregistrerAbonnement({
      equipeId: id,
      langue: langueNavigateur(),
      abonnement: versAbonnementPush(abonnement),
    });
    serveur.current = { endpoint: abonnement.endpoint, equipeId: id };
    setEquipeAbonnee(id);
  }, []);

  /**
   * Le navigateur d'abord : même hors ligne, plus rien n'arrive sur l'appareil et l'affichage change
   * aussitôt. À faire suivre de `reprendreSuppressions`, qui prévient le serveur. Si le navigateur
   * échoue, le serveur seul suffit à arrêter les envois. Lève si les deux échouent.
   */
  const supprimer = useCallback(async (abonnement: PushSubscription) => {
    serveur.current = null;
    // Avant tout appel : la demande survit à un onglet fermé en cours de route.
    ajouterSuppression(abonnement.endpoint);
    if (!(await desabonnerNavigateur(abonnement))) await supprimerAbonnement(abonnement.endpoint);
    setEquipeAbonnee(null);
  }, []);

  const synchroniser = useCallback(async () => {
    const abonnement = await lireAbonnementNavigateur();
    const { equipeId: id, clePublique: cle } = courant.current;
    if (!abonnement) {
      setEquipeAbonnee(null);
      return;
    }
    const suppressionDemandee = lireSuppressions().includes(abonnement.endpoint);
    const garder = id !== null && !suppressionDemandee;
    // Fonction inactive ou autorisation retirée : seule la suppression reste utile.
    if (garder && (cle === null || lireAutorisation() !== "granted")) return;

    const memeCle = cle === null || cleIdentique(abonnement, cle);
    let equipeServeur: string | null = null;
    if (garder && memeCle) {
      if (serveur.current?.endpoint !== abonnement.endpoint) {
        setPhase("EN_COURS");
        serveur.current = {
          endpoint: abonnement.endpoint,
          equipeId: await fetchEquipeAbonnee(abonnement.endpoint),
        };
      }
      equipeServeur = serveur.current.equipeId;
    }

    const action = planifierSynchro({
      equipeSuivie: id,
      abonnementNavigateur: true,
      suppressionDemandee,
      cleIdentique: memeCle,
      equipeServeur,
    });
    switch (action.type) {
      case "RIEN":
        setEquipeAbonnee(id);
        break;
      case "ENREGISTRER":
        setPhase("EN_COURS");
        await enregistrer(abonnement, action.equipeId);
        break;
      case "RECREER":
        setPhase("EN_COURS");
        await enregistrer(await remplacerAbonnement(abonnement, cle!), action.equipeId);
        break;
      case "DESABONNER":
        try {
          await supprimer(abonnement);
        } catch (e) {
          // L'utilisateur n'a rien activé : pas de message, l'adresse en attente sera reprise.
          console.warn("Notifications : désabonnement reporté", e);
        }
        break;
    }
  }, [enregistrer, supprimer]);

  const executerSynchro = useCallback(async () => {
    activationEnEchec.current = false;
    setPhase("REPOS");
    try {
      await synchroniser();
      synchroEnEchec.current = false;
      setPhase("REPOS");
    } catch (e) {
      synchroEnEchec.current = true;
      signalerEchec(e);
    }
    // En dernier : un serveur lent ne retarde ni le désabonnement ni l'affichage.
    await reprendreSuppressions();
  }, [synchroniser, signalerEchec]);

  const lancerSynchro = useCallback(() => {
    if (support === "DISPONIBLE") void enFile(executerSynchro);
  }, [support, enFile, executerSynchro]);

  /** Seulement s'il reste quelque chose à corriger. Vérifié dans la file : focus et visibilité arrivent ensemble. */
  const reprendreSynchro = useCallback(() => {
    if (support !== "DISPONIBLE") return;
    void enFile(async () => {
      if (activationEnCours.current) return;
      if (activationEnEchec.current) await reprendreSuppressions();
      else if (synchroEnEchec.current || lireSuppressions().length > 0) await executerSynchro();
    });
  }, [support, enFile, executerSynchro]);

  useEffect(() => {
    lancerSynchro();
  }, [equipeId, clePublique, lancerSynchro]);

  // Au retour sur le site ou du réseau : autorisation relue (réglages du navigateur), corrections reprises.
  // Un site installé est souvent repris sans rechargement.
  useEffect(() => {
    const relire = () => {
      // Pendant une activation, c'est elle qui note la réponse : une synchronisation lancée ici
      // effacerait ensuite son message d'erreur.
      if (document.visibilityState !== "visible" || activationEnCours.current) return;
      if (noterAutorisation(lireAutorisation())) lancerSynchro();
      else reprendreSynchro();
    };
    document.addEventListener("visibilitychange", relire);
    window.addEventListener("focus", relire);
    window.addEventListener("online", relire);
    return () => {
      document.removeEventListener("visibilitychange", relire);
      window.removeEventListener("focus", relire);
      window.removeEventListener("online", relire);
    };
  }, [noterAutorisation, lancerSynchro, reprendreSynchro]);

  const activer = useCallback(async () => {
    if (activationEnCours.current || support !== "DISPONIBLE" || courant.current.clePublique === null) return;
    activationEnCours.current = true;
    activationEnEchec.current = false;
    setPhase("EN_COURS");
    try {
      // Doit rester le premier `await` : Safari exige un lien direct avec l'appui.
      const reponse = await Notification.requestPermission();
      if (reponse === "granted") {
        await enFile(async () => {
          setPhase("EN_COURS");
          const { equipeId: id, clePublique: cle } = courant.current;
          if (id === null || cle === null) return;
          let abonnement = await lireAbonnementNavigateur();
          let existant = abonnement !== null;
          if (abonnement && !cleIdentique(abonnement, cle)) {
            abonnement = await remplacerAbonnement(abonnement, cle);
            existant = false;
          }
          abonnement ??= await creerAbonnementNavigateur(cle);
          try {
            await enregistrer(abonnement, id);
          } catch (e) {
            // Un abonnement inconnu du serveur ne servirait à rien. Si seule la réponse s'est perdue,
            // le serveur le connaît : la reprise l'en supprimera.
            if (!existant) {
              ajouterSuppression(abonnement.endpoint);
              await desabonnerNavigateur(abonnement);
            }
            throw e;
          }
          synchroEnEchec.current = false;
        });
      }
      noterAutorisation(reponse);
      setPhase("REPOS");
      void enFile(reprendreSuppressions);
    } catch (e) {
      noterAutorisation(lireAutorisation());
      activationEnEchec.current = true;
      signalerEchec(e);
    } finally {
      activationEnCours.current = false;
    }
  }, [support, enFile, enregistrer, signalerEchec, noterAutorisation]);

  const desactiver = useCallback(async () => {
    try {
      await enFile(async () => {
        const abonnement = await lireAbonnementNavigateur();
        if (abonnement) await supprimer(abonnement);
        else setEquipeAbonnee(null);
        setPhase("REPOS");
        await reprendreSuppressions();
      });
    } catch (e) {
      // Rien n'a changé : le menu continue d'afficher « activées » et « Désactiver ». La demande reste
      // en attente et sera reprise au retour sur le site.
      console.warn("Notifications : désactivation impossible", e);
    }
  }, [enFile, supprimer]);

  const valeur = useMemo<NotificationsContexte>(() => {
    const lireEtat = (): EtatNotifications => {
      if (clePublique === null) return { etat: "MASQUE" };
      if (support !== "DISPONIBLE") return { etat: support };
      if (autorisation === "denied") return { etat: "REFUSE" };
      if (phase === "EN_COURS") return { etat: "EN_COURS" };
      if (phase === "ERREUR_DEBIT") return { etat: "ERREUR", motif: "DEBIT" };
      if (phase === "ERREUR_AUTRE") return { etat: "ERREUR", motif: "AUTRE" };
      if (selectedTeam && equipeAbonnee === selectedTeam.id) {
        return { etat: "ABONNE", equipe: selectedTeam.name };
      }
      return { etat: "PROPOSE" };
    };
    return { notifications: lireEtat(), activer, desactiver };
  }, [clePublique, support, autorisation, phase, selectedTeam, equipeAbonnee, activer, desactiver]);

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

/** Hors provider : `MASQUE`, l'entrée « Notifications » n'apparaît pas. */
export function useNotifications(): NotificationsContexte {
  return useContext(Contexte);
}
