import { useNotifications } from "../../../providers/NotificationsProvider";
import AideInstallationIos from "./AideInstallationIos";

const TEXTE = "text-sm text-slate-300";
const BOUTON_PRINCIPAL =
  "min-h-[40px] w-full rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-amber-400";
const BOUTON_SECONDAIRE =
  "min-h-[40px] w-full rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-800/70";

/** Un affichage par état (spec front du lot 1, partie 4). */
function Contenu() {
  const { notifications, activer, desactiver } = useNotifications();

  switch (notifications.etat) {
    case "MASQUE":
      return null;
    case "IOS_A_INSTALLER":
      return <AideInstallationIos />;
    case "IOS_TROP_ANCIEN":
      return (
        <p className={TEXTE}>
          Les notifications demandent iOS 16.4 ou plus. Mettez votre appareil à jour, puis revenez ici.
        </p>
      );
    case "INCOMPATIBLE":
      return (
        <p className={TEXTE}>
          Ce navigateur ne permet pas les notifications. Essayez avec Chrome ou Firefox.
        </p>
      );
    case "REFUSE":
      return (
        <p className={TEXTE}>
          Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis
          revenez ici.
        </p>
      );
    case "ABONNE":
      return (
        <>
          <p className={TEXTE}>Notifications activées pour {notifications.equipe}</p>
          <button type="button" className={BOUTON_SECONDAIRE} onClick={() => void desactiver()}>
            Désactiver
          </button>
        </>
      );
    case "ERREUR":
      return (
        <>
          <p className={TEXTE}>
            {notifications.motif === "DEBIT"
              ? "Trop de demandes. Réessayez dans une minute."
              : "L'activation a échoué."}
          </p>
          <button type="button" className={BOUTON_PRINCIPAL} onClick={() => void activer()}>
            Réessayer
          </button>
        </>
      );
    case "PROPOSE":
    case "EN_COURS": {
      const enCours = notifications.etat === "EN_COURS";
      return (
        <>
          <p className={TEXTE}>
            Recevez une notification quand l'équipe est appelée, 15 minutes avant son repas et à chaque but de
            ses matchs.
          </p>
          {/* `aria-disabled` et non `disabled`, qui ferait perdre le focus au clavier. */}
          <button
            type="button"
            className={BOUTON_PRINCIPAL}
            aria-disabled={enCours}
            onClick={() => {
              if (!enCours) void activer();
            }}
          >
            {enCours ? "Activation…" : "Me prévenir"}
          </button>
        </>
      );
    }
  }
}

export default function BlocNotifications() {
  const { notifications } = useNotifications();
  if (notifications.etat === "MASQUE") return null;
  return (
    <section
      aria-label="Notifications"
      data-testid="bloc-notifications"
      data-etat={notifications.etat}
      className="space-y-2 border-y border-slate-800 py-3"
    >
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notifications</h2>
      <div className="space-y-2" aria-live="polite">
        <Contenu />
      </div>
    </section>
  );
}
