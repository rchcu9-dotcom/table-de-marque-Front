import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import { heure } from "../../../utils/filDeGlace";
import type { ModeOperateur } from "../../../utils/modeOperateur";
import { statutChrono } from "../../../utils/statutChrono";

type Props = {
  mode: ModeOperateur;
  /** En direct : le match ouvert. Entre-deux : le prochain match (null s'il n'y en a plus). */
  match: AgendaMatch | null;
  etat: string;
};

/** Coupure visuelle franche entre les deux modes ; en direct, couleur et texte du statut du chrono. */
export default function BandeauMode({ mode, match, etat }: Props) {
  if (mode === "en-direct" && match) {
    const { ton, texte } = statutChrono(etat);
    return (
      <div
        role="status"
        data-testid="bandeau-en-direct"
        data-ton={ton}
        className={`flex rounded-lg px-3 py-2 border font-semibold bg-[var(--tdm-ton-fond)] text-[var(--tdm-ton-texte)] min-w-0 ${
          ton === "neutre" ? "border-[var(--tdm-bord)]" : "border-transparent"
        }`}
      >
        {/* Écran étroit : les équipes sont tronquées, jamais l'état du chrono. */}
        <span className="min-w-0 truncate">
          <span aria-hidden="true">● </span>
          En direct · N°{match.numMatch}
          {match.pouleName ? ` · ${match.pouleName}` : ""} · {match.equipe1.nom} – {match.equipe2.nom}
        </span>
        <span className="shrink-0 whitespace-pre">{` · ${texte}`}</span>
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
