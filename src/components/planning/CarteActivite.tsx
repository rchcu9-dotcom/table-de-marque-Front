import React from "react";
import { Link } from "react-router-dom";
import type { CreneauActivitePublic } from "../../api/tournoi";
import iconChallenge from "../../assets/icons/nav/challenge.png";
import iconActivite from "../../assets/icons/nav/planning.png";
import { estActiviteChallenge } from "../../utils/structureTournoi";
import { MENTION_HORAIRE_INCERTAIN, plageHoraire } from "../../utils/planningItems";
import { libelleEquipe } from "../../utils/libelles";

const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

type Props = {
  creneau: CreneauActivitePublic;
  /** Classe Tailwind de couleur de l'activité (pastille), cf. `couleurActivite`. */
  couleur?: string;
};

/**
 * Carte d'un créneau d'activité dans la liste du planning (spec §2.3) :
 * icône, libellé, équipe, horaire. Lien vers la fiche équipe si l'équipe est
 * connue, texte simple pour un placeholder. Ni score ni statut live.
 */
export default function CarteActivite({ creneau, couleur }: Props) {
  const challenge = estActiviteChallenge(creneau.activiteLabel);
  const contenu = (
    <>
      <div className="flex items-center justify-between text-xs text-slate-400 mb-1 pr-8">
        <span className="flex items-center gap-2">
          {couleur && <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${couleur}`} />}
          {creneau.activiteLabel}
        </span>
        <span>{DATE_COURTE.format(new Date(creneau.debut))}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-slate-100 truncate">{libelleEquipe(creneau.equipeNom)}</div>
        <div className="w-28 flex-shrink-0 text-center text-xs text-slate-300">
          {plageHoraire(creneau.debut, creneau.fin)}
        </div>
      </div>
      {creneau.horaireIncertain && (
        <div className="mt-1 text-xs text-amber-300/90" data-testid="horaire-incertain">
          {MENTION_HORAIRE_INCERTAIN}
        </div>
      )}
      <div className="absolute top-2 right-2">
        <img
          src={challenge ? iconChallenge : iconActivite}
          alt={challenge ? "Challenge" : "Activité"}
          className="h-6 w-6 rounded-md bg-slate-800 object-cover"
        />
      </div>
    </>
  );
  const classes =
    "relative block overflow-hidden rounded-lg px-3 py-2 border border-slate-800 border-dashed bg-slate-950/50";
  if (creneau.equipeId != null) {
    return (
      <Link
        to={`/teams/${encodeURIComponent(creneau.equipeNom)}`}
        className={`${classes} hover:bg-slate-900`}
        data-testid="carte-activite"
      >
        {contenu}
      </Link>
    );
  }
  return (
    <div className={classes} data-testid="carte-activite">
      {contenu}
    </div>
  );
}
