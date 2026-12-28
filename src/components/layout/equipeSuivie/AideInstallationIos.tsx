/** iPhone et iPad : les notifications n'existent que pour un site ajouté à l'écran d'accueil. */
export default function AideInstallationIos() {
  return (
    <div className="space-y-2 text-sm text-slate-300" data-testid="notifications-aide-ios">
      <p>Pour recevoir une notification quand l'équipe est appelée, installez d'abord le site :</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Appuyez sur « Partager ».</li>
        <li>Choisissez « Sur l'écran d'accueil ».</li>
        <li>Ouvrez le site depuis la nouvelle icône, choisissez votre équipe, puis « Me prévenir ».</li>
      </ol>
      <p>Pas de « Partager » ou de « Sur l'écran d'accueil » ? Ouvrez le site dans Safari.</p>
      <p className="text-xs text-slate-400">
        Il faut iOS 16.4 ou plus. L'équipe est à choisir de nouveau dans l'application installée.
      </p>
    </div>
  );
}
