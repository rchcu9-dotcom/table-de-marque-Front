import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import { heure } from "../../../utils/filDeGlace";
import AppelEquipeButton from "../preparation/AppelEquipeButton";
import LienFeuilleMatch from "../feuille/LienFeuilleMatch";
import NomEquipe from "./NomEquipe";

type Props = {
  match: AgendaMatch;
  surfacage: { debut: string; fin: string } | null;
  token: string;
};

/** Grande carte du prochain match : heure, surfaçage qui le précède, équipes. */
export default function ProchainMatchCard({ match, surfacage, token }: Props) {
  return (
    <section
      aria-label="Prochain match"
      data-testid={`prochain-match-${match.numMatch}`}
      className="rounded-xl border-2 border-[var(--tdm-accent)] bg-[var(--tdm-surface)] p-4 space-y-3 min-w-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 min-w-0">
        <span className="text-[clamp(1.5rem,8cqi,3rem)] font-bold tabular-nums leading-none">
          {heure(match.debut)}
        </span>
        <span className="text-sm text-[var(--tdm-attenue)] min-w-0 truncate">
          N°{match.numMatch}
          {match.pouleName ? ` · ${match.pouleName}` : ""}
        </span>
      </div>

      {surfacage && (
        <p data-testid="prochain-surfacage" className="text-sm text-[var(--tdm-attenue)]">
          Après le surfaçage de {heure(surfacage.debut)} (glace fermée jusqu'à {heure(surfacage.fin)})
        </p>
      )}

      <ul className="space-y-2">
        {[match.equipe1, match.equipe2].map((equipe, i) => {
          const cote = (i + 1) as 1 | 2;
          return (
            <li key={cote} className="flex items-center justify-between gap-3 min-w-0">
              <NomEquipe equipe={equipe} className="text-[clamp(1rem,4.5cqi,1.75rem)] font-semibold" />
              <span className="shrink-0">
                <AppelEquipeButton numMatch={match.numMatch} cote={cote} token={token} equipeNom={equipe.nom} />
              </span>
            </li>
          );
        })}
      </ul>

      <LienFeuilleMatch numMatch={match.numMatch} version="avant" libelle="Imprimer la feuille (avant match)" />
    </section>
  );
}
