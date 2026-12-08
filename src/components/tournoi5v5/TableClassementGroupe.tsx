import { Link } from "react-router-dom";
import type { ClassementGroupe } from "../../api/tournoi";
import { Logo } from "./PetiteCarteMatch";
import { libellePlaceholder } from "../../utils/libelles";
import { estClassementVierge, ordonnerClassementVierge } from "../../utils/classementVierge";

type Props = {
  classement: ClassementGroupe;
  /** Équipe de la fiche (spec ux-fiche-equipe-selon-formule) : ligne surlignée. */
  equipeFocus?: string;
  /** Équipes dont le score vient de changer (page 5v5) : ligne clignotante. */
  highlightTeams?: Set<string>;
  testId?: string;
  /**
   * Aucun match du groupe terminé (spec ux-page-tournoi-5v5-ergonomie R4) : « – » en
   * colonne #, ordre alphabétique, mention. Par défaut : déduit des matchs joués.
   */
  vierge?: boolean;
};

const normaliser = (v?: string | null) => (v ?? "").trim().toLowerCase();

/** Table de classement d'un groupe du graphe, partagée par la page 5v5 et la fiche équipe. */
export default function TableClassementGroupe({ classement, equipeFocus, highlightTeams, testId, vierge }: Props) {
  const focus = normaliser(equipeFocus);
  const estVierge = vierge ?? estClassementVierge(classement);
  const lignes = estVierge ? ordonnerClassementVierge(classement.equipes) : classement.equipes;
  return (
    <div className="overflow-x-auto" data-testid={testId ?? `groupe-classement-${classement.groupeId}`}>
      <table className="min-w-full text-sm">
        <thead className="sticky top-0 bg-slate-900/80 backdrop-blur">
          <tr className="text-left text-slate-300">
            <th className="py-1 pr-2">#</th>
            <th className="py-1 pr-2">Équipe</th>
            <th className="py-1 pr-2 text-right">Pts</th>
            <th className="py-1 pr-2 text-right">V</th>
            <th className="py-1 pr-2 text-right">N</th>
            <th className="py-1 pr-2 text-right">P</th>
            <th className="py-1 pr-2 text-right">Diff.</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {lignes.map((eq) => {
            const highlight = highlightTeams?.has(eq.nom);
            const estFocus = focus !== "" && normaliser(eq.nom) === focus;
            return (
              <tr
                key={`${eq.equipeId ?? "attente"}-${eq.nom}`}
                aria-current={estFocus ? "true" : undefined}
                className={`${eq.enAttente ? "text-slate-400 italic" : "text-slate-100"} ${
                  highlight ? "bg-amber-500/10 animate-pulse" : ""
                } ${estFocus ? "bg-emerald-500/10 font-semibold" : ""}`}
              >
                <td className="py-1 pr-2">{eq.enAttente || estVierge ? "–" : eq.rang}</td>
                <td className="py-1 pr-2">
                  {eq.enAttente ? (
                    <span>{libellePlaceholder(eq.nom)}</span>
                  ) : (
                    <Link to={`/teams/${encodeURIComponent(eq.nom)}`} className="flex items-center gap-2 hover:underline">
                      <Logo name={eq.nom} url={eq.logoUrl} size={28} />
                      <span>{eq.nom}</span>
                    </Link>
                  )}
                </td>
                <td className="py-1 pr-2 text-right font-semibold">{eq.points}</td>
                <td className="py-1 pr-2 text-right">{eq.victoires}</td>
                <td className="py-1 pr-2 text-right">{eq.nuls}</td>
                <td className="py-1 pr-2 text-right">{eq.defaites}</td>
                <td className="py-1 pr-2 text-right">{eq.diff}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {estVierge && (
        <p className="mt-1 text-xs text-slate-400" data-testid="classement-vierge-mention">
          Classement après le premier match
        </p>
      )}
    </div>
  );
}
