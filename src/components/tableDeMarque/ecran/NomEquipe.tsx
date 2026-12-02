import type { AgendaEquipe } from "../../../api/tableDeMarqueAgenda";

/** Nom d'équipe, ou libellé de place en italique tant qu'elle n'est pas résolue. */
export default function NomEquipe({ equipe, className = "" }: { equipe: AgendaEquipe; className?: string }) {
  return (
    <span
      className={`min-w-0 truncate ${equipe.connue ? "" : "italic text-[var(--tdm-attenue)]"} ${className}`}
      title={equipe.connue ? equipe.nom : `Place non résolue : ${equipe.nom}`}
    >
      {equipe.nom}
    </span>
  );
}
