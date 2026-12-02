import type { ReactNode } from "react";
import { useMatchPreparation, useMettreAJourPreparation } from "../../../hooks/useMatchPreparation";
import { NB_ELEMENTS_PREPARATION, nbElementsFaits } from "../../../utils/preparation";
import AppelEquipeButton from "./AppelEquipeButton";

type Props = {
  numMatch: number;
  token: string;
  equipe1Nom: string;
  equipe2Nom: string;
};

function Ligne({ fait, libelle, children }: { fait: boolean; libelle: string; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 min-w-0 py-1">
      <span className={`text-sm min-w-0 truncate ${fait ? "text-emerald-300" : "text-slate-300"}`}>
        <span aria-hidden="true">{fait ? "✓ " : "○ "}</span>
        {libelle}
      </span>
      <span className="shrink-0">{children}</span>
    </li>
  );
}

/**
 * Encart « Préparation » du prochain match : appel des deux équipes, feuilles
 * de match, arbitres. Conseillé, non bloquant.
 */
export default function PreparationPanel({ numMatch, token, equipe1Nom, equipe2Nom }: Props) {
  const { data: prep, isLoading, isError } = useMatchPreparation(numMatch, token);
  const { mutate, isPending } = useMettreAJourPreparation(numMatch);

  if (isLoading) {
    return <p className="text-slate-400 text-sm">Chargement de la préparation…</p>;
  }
  if (isError || !prep) {
    return <p className="text-red-400 text-sm">Préparation indisponible.</p>;
  }

  const libelleAppel = (nom: string, connue: boolean) =>
    connue ? `${nom} appelée` : `${nom} (équipe non connue)`;

  return (
    <section
      data-testid={`preparation-${numMatch}`}
      className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2 min-w-0"
    >
      <header className="flex items-center justify-between">
        <h3 className="text-slate-200 font-medium text-sm">Préparation</h3>
        <span data-testid="preparation-compteur" className="text-xs text-slate-400 tabular-nums">
          {nbElementsFaits(prep)}/{NB_ELEMENTS_PREPARATION}
        </span>
      </header>
      <ul className="divide-y divide-slate-700">
        <Ligne fait={prep.equipe1.appeleeAt !== null} libelle={libelleAppel(equipe1Nom, prep.equipe1.connue)}>
          <AppelEquipeButton numMatch={numMatch} cote={1} token={token} equipeNom={equipe1Nom} />
        </Ligne>
        <Ligne fait={prep.equipe2.appeleeAt !== null} libelle={libelleAppel(equipe2Nom, prep.equipe2.connue)}>
          <AppelEquipeButton numMatch={numMatch} cote={2} token={token} equipeNom={equipe2Nom} />
        </Ligne>
        <Ligne fait={prep.feuillesVerifiees} libelle="Feuilles de match vérifiées">
          <input
            type="checkbox"
            aria-label="Feuilles de match vérifiées"
            data-testid="preparation-feuilles"
            checked={prep.feuillesVerifiees}
            disabled={isPending}
            onChange={(e) => mutate({ payload: { feuillesVerifiees: e.target.checked }, token })}
            className="h-4 w-4"
          />
        </Ligne>
        <Ligne fait={prep.arbitresPresents} libelle="Arbitres présents">
          <input
            type="checkbox"
            aria-label="Arbitres présents"
            data-testid="preparation-arbitres"
            checked={prep.arbitresPresents}
            disabled={isPending}
            onChange={(e) => mutate({ payload: { arbitresPresents: e.target.checked }, token })}
            className="h-4 w-4"
          />
        </Ligne>
      </ul>
    </section>
  );
}
