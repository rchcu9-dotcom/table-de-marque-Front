import type { ClasseMitraillette } from "../../../../api/challengeSaisie";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import { libelleButs, libelleResultatMs } from "../../../../utils/challengeSaisie/controlesMitraillette";

type Props = { classement: ClasseMitraillette[] };

/** Classement en direct : plus petit temps d'abord, puis meilleur temps aux gammes. */
export default function ClassementMitraillette({ classement }: Props) {
  return (
    <section data-testid="classement-mitraillette" className="space-y-1">
      <h2 className="text-sm font-semibold">Classement de la mitraillette</h2>
      {classement.length === 0 && (
        <p className="text-xs text-[var(--tdm-attenue)]">Aucun résultat pour l'instant.</p>
      )}
      <ol className="text-sm">
        {classement.map((c) => (
          <li key={c.taJoueurId} data-testid={`classe-${c.taJoueurId}`} className="flex gap-2">
            <span className="w-6 font-mono">{c.rang}.</span>
            <span className="min-w-0 flex-1 truncate">
              {nomJoueur(c)} <span className="text-[var(--tdm-attenue)]">· {c.equipeNom}</span>
            </span>
            <span className="text-[var(--tdm-attenue)]">{libelleButs(c.buts)}</span>
            <span className="w-14 text-right font-mono">{libelleResultatMs(c.resultatMs)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
