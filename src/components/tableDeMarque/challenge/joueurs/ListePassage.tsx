import type { AtelierSaisieChamp, FicheJoueur } from "../../../../api/challengeSaisie";
import { useMarquerPresenceChamp } from "../../../../hooks/useChallengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";

type Props = {
  joueurs: FicheJoueur[];
  atelier: AtelierSaisieChamp;
  enPiste: number | null;
  saisieOuverte: boolean;
  token: string;
  onCorriger: (taJoueurId: number) => void;
};

function cellule(j: FicheJoueur, a: AtelierSaisieChamp): string {
  const etat = j[a];
  if (etat.statut === "ABSENT") return "absent";
  if (etat.statut !== "SAISI") return "—";
  if (a === "vitesse") return `${formatSecondes(j.vitesse.tempsMs)} s`;
  if (a === "tir") return `${j.tir.total ?? 0} pts`;
  return `${formatSecondes(j.glisse.resultatMs)} s`;
}

/** Liste de passage de l'équipe : valeurs retenues, statuts, « Repasser / corriger ». */
export default function ListePassage({ joueurs, atelier, enPiste, saisieOuverte, token, onCorriger }: Props) {
  const presence = useMarquerPresenceChamp(token);
  return (
    <table data-testid="liste-passage" className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-[var(--tdm-attenue)]">
          <th className="py-1">N°</th>
          <th>Joueur</th>
          <th className="text-right">Vitesse</th>
          <th className="text-right">Tir</th>
          <th className="text-right">Glisse</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {joueurs.map((j) => {
          const enCours = j.taJoueurId === enPiste;
          const absent = j[atelier].statut === "ABSENT";
          return (
            <tr
              key={j.taJoueurId}
              data-testid={`ligne-passage-${j.taJoueurId}`}
              data-en-piste={enCours || undefined}
              onClick={() => onCorriger(j.taJoueurId)}
              title="Repasser / corriger"
              className={`cursor-pointer border-t border-[var(--tdm-bord)] ${enCours ? "font-semibold text-amber-500" : ""}`}
            >
              <td className="py-1 font-mono">{j.numero}</td>
              <td className="truncate">
                {j.prenom} {j.nom.toUpperCase()}
                {enCours && <span className="ml-1 text-xs">· en piste</span>}
              </td>
              <td className="text-right font-mono">{cellule(j, "vitesse")}</td>
              <td className="text-right font-mono">{cellule(j, "tir")}</td>
              <td className="text-right font-mono">{cellule(j, "glisse")}</td>
              <td className="text-right">
                {absent && (
                  <button
                    type="button"
                    data-testid={`faire-passer-${j.taJoueurId}`}
                    disabled={!saisieOuverte || presence.isPending}
                    onClick={(e) => {
                      e.stopPropagation();
                      presence.mutate({ taJoueurId: j.taJoueurId, atelier, absent: false });
                    }}
                    className="rounded border border-[var(--tdm-bord)] px-2 py-0.5 text-xs disabled:opacity-50"
                  >
                    Le faire passer
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
