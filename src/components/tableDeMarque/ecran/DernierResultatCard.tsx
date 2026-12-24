import { useState } from "react";
import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import { heure } from "../../../utils/filDeGlace";
import RouvrirDialog from "./validation/RouvrirDialog";
import NomEquipe from "./NomEquipe";
import LienFeuilleMatch from "../feuille/LienFeuilleMatch";

type Props = {
  match: AgendaMatch;
  /** Token opérateur : sans lui, pas de bouton « Rouvrir ». */
  token?: string;
  /** Réouverture réussie : l'écran rouvre ce match (TERMINE, donc « En direct »). */
  onRouvert?: (numMatch: number) => void;
};

/**
 * Dernier résultat acquis de la glace, avec « Rouvrir pour correction » pour un
 * résultat validé (feature 4, spec §2.4).
 */
export default function DernierResultatCard({ match, token, onRouvert }: Props) {
  const [dialogue, setDialogue] = useState(false);
  const rouvrable = match.etat === "VALIDE" && !!token && !!onRouvert;

  return (
    <section
      aria-label="Dernier résultat"
      data-testid={`dernier-resultat-${match.numMatch}`}
      className="rounded-xl border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3 space-y-2 min-w-0"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)]">
        Dernier résultat · N°{match.numMatch} · {heure(match.debut)}
      </h3>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <NomEquipe equipe={match.equipe1} className="text-right" />
        <span className="font-bold tabular-nums text-lg">
          {match.score1 ?? "–"} – {match.score2 ?? "–"}
        </span>
        <NomEquipe equipe={match.equipe2} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {rouvrable && (
          <button
            type="button"
            onClick={() => setDialogue(true)}
            className="rounded border border-[var(--tdm-bord)] px-3 py-1 text-sm"
          >
            Rouvrir pour correction
          </button>
        )}
        <LienFeuilleMatch numMatch={match.numMatch} version="apres" libelle="Imprimer la feuille (après match)" />
      </div>
      {dialogue && token && (
        <RouvrirDialog
          numMatch={match.numMatch}
          token={token}
          onFerme={() => setDialogue(false)}
          onRouvert={() => {
            setDialogue(false);
            onRouvert?.(match.numMatch);
          }}
        />
      )}
    </section>
  );
}
