import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import type { RoleCarte } from "../../../utils/filDeGlace";
import { heure } from "../../../utils/filDeGlace";
import { statutChrono } from "../../../utils/statutChrono";
import AppelEquipeButton from "../preparation/AppelEquipeButton";
import NomEquipe from "./NomEquipe";

type Props = {
  match: AgendaMatch;
  role: RoleCarte;
  /** Match à venir : boutons « Appeler » (feature 5). */
  aVenir: boolean;
  /** Mode du match ancre, pour son libellé. */
  ancreEnDirect: boolean;
  /** État affiché du match ouvert (le même que le bandeau) : couleur de sa carte en direct. */
  etatAncre: string;
  token: string;
};

const LIBELLE_ROLE: Record<RoleCarte, string> = {
  precedent: "Précédent",
  ancre: "",
  suivant: "À suivre",
};

/** Carte d'un match dans le fil « Sur la glace ». */
export default function CarteFilMatch({ match, role, aVenir, ancreEnDirect, etatAncre, token }: Props) {
  const libelle =
    role === "ancre" ? (ancreEnDirect ? "En cours" : "Prochain") : LIBELLE_ROLE[role];
  const ton = role === "ancre" && ancreEnDirect ? statutChrono(etatAncre).ton : undefined;
  const scoreVisible = role === "precedent" && match.resultatAcquis && match.score1 !== null;

  return (
    <li
      data-testid={`fil-carte-${match.numMatch}`}
      data-role={role}
      data-ton={ton}
      className={`shrink-0 w-56 rounded-lg border px-3 py-2 space-y-1 bg-[var(--tdm-surface)] ${
        role !== "ancre"
          ? "border-[var(--tdm-bord)]"
          : ton === undefined
            ? "border-[var(--tdm-accent)] border-2"
            : ton === "neutre"
              ? "border-[var(--tdm-bord)] border-2"
              : "border-[var(--tdm-ton-trait)] border-2"
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--tdm-attenue)] min-w-0">
        <span className="font-semibold text-[var(--tdm-texte)] shrink-0">N°{match.numMatch}</span>
        <span className="tabular-nums shrink-0">{heure(match.debut)}</span>
        <span className="truncate min-w-0">{match.pouleName ?? ""}</span>
      </div>
      <div className="text-[11px] uppercase tracking-wide text-[var(--tdm-attenue)]">{libelle}</div>

      {[match.equipe1, match.equipe2].map((equipe, i) => {
        const cote = (i + 1) as 1 | 2;
        return (
          <div key={cote} className="flex items-center justify-between gap-2 min-w-0 text-sm">
            <NomEquipe equipe={equipe} />
            {scoreVisible && (
              <span className="font-bold tabular-nums shrink-0">
                {cote === 1 ? match.score1 : match.score2}
              </span>
            )}
            {aVenir && (
              <span className="shrink-0">
                <AppelEquipeButton
                  numMatch={match.numMatch}
                  cote={cote}
                  token={token}
                  equipeNom={equipe.nom}
                />
              </span>
            )}
          </div>
        );
      })}
    </li>
  );
}
