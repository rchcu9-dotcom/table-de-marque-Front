import type { AtelierSaisieChamp } from "../../../../api/challengeSaisie";
import { useClassementProvisoire } from "../../../../hooks/useChallengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { LIBELLE_ATELIER_CHAMP } from "../../../../utils/challengeSaisie/controlesChamp";

type Props = { atelier: AtelierSaisieChamp; token: string };

/** Top 5 provisoire de l'atelier, toutes équipes confondues (même règle que le public). */
export default function ClassementProvisoire({ atelier, token }: Props) {
  const classement = useClassementProvisoire(atelier, token);
  const lignes = classement.data ?? [];
  return (
    <section data-testid={`classement-provisoire-${atelier}`} className="space-y-1">
      <h2 className="text-sm font-semibold">Classement provisoire · {LIBELLE_ATELIER_CHAMP[atelier]}</h2>
      {classement.isError && <p className="text-xs text-red-500">Classement indisponible.</p>}
      {!classement.isError && lignes.length === 0 && (
        <p className="text-xs text-[var(--tdm-attenue)]">Aucun résultat pour l'instant.</p>
      )}
      <ol className="text-sm">
        {lignes.map((l) => (
          <li key={l.taJoueurId} className="flex gap-2">
            <span className="w-5 font-mono">{l.rang}.</span>
            <span className="min-w-0 flex-1 truncate">
              {l.prenom} {l.nom.toUpperCase()} <span className="text-[var(--tdm-attenue)]">· {l.equipe}</span>
            </span>
            <span className="font-mono">
              {atelier === "tir" ? `${l.score} pts` : `${formatSecondes(l.score)} s`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
