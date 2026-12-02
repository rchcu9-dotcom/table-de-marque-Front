import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import { heure } from "../../../utils/filDeGlace";
import type { ModeOperateur } from "../../../utils/modeOperateur";

type Props = {
  mode: ModeOperateur;
  /** En direct : le match ouvert. Entre-deux : le prochain match (null s'il n'y en a plus). */
  match: AgendaMatch | null;
  etat: string;
  chronoEnCours: boolean;
};

function etatChrono(etat: string, chronoEnCours: boolean): string {
  if (etat === "ANNONCE") return "chrono à 0";
  if (etat === "TERMINE") return "match terminé · à valider";
  if (etat === "VALIDE") return "résultat validé";
  return chronoEnCours ? "chrono en marche" : "chrono arrêté";
}

/** Coupure visuelle franche entre les deux modes de l'écran. */
export default function BandeauMode({ mode, match, etat, chronoEnCours }: Props) {
  if (mode === "en-direct" && match) {
    return (
      <div
        role="status"
        data-testid="bandeau-en-direct"
        className="rounded-lg px-3 py-2 font-semibold bg-[var(--tdm-direct)] text-[var(--tdm-direct-texte)] min-w-0 truncate"
      >
        <span aria-hidden="true">● </span>
        En direct · N°{match.numMatch}
        {match.pouleName ? ` · ${match.pouleName}` : ""} · {match.equipe1.nom} – {match.equipe2.nom} ·{" "}
        {etatChrono(etat, chronoEnCours)}
      </div>
    );
  }

  return (
    <div
      role="status"
      data-testid="bandeau-entre-deux"
      className="rounded-lg px-3 py-2 border-2 border-dashed border-[var(--tdm-bord)] text-[var(--tdm-attenue)] min-w-0 truncate"
    >
      {match
        ? `Prochain sur la glace : N°${match.numMatch} à ${heure(match.debut)}`
        : "Plus aucun match à venir sur cette glace"}
    </div>
  );
}
