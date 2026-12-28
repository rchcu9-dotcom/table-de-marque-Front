import { ATELIERS_SAISIE_CHAMP, type AtelierSaisieChamp, type FileAtelier } from "../../../../api/challengeSaisie";
import { LIBELLE_ATELIER_CHAMP } from "../../../../utils/challengeSaisie/controlesChamp";

type Props = {
  files: Record<AtelierSaisieChamp, FileAtelier>;
  atelier: AtelierSaisieChamp;
  onChoisir: (a: AtelierSaisieChamp) => void;
};

/** « 1. Vitesse → 2. Tir → 3. Glisse & crosse », avec le nombre de joueurs restants. */
export default function IndicateurEtapes({ files, atelier, onChoisir }: Props) {
  return (
    <nav aria-label="Ateliers des joueurs" className="flex flex-wrap items-center gap-2">
      {ATELIERS_SAISIE_CHAMP.map((a, i) => {
        const restants = files[a].restants;
        const actif = a === atelier;
        return (
          <button
            key={a}
            type="button"
            data-testid={`etape-${a}`}
            aria-current={actif ? "step" : undefined}
            onClick={() => onChoisir(a)}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${
              actif
                ? "bg-[var(--tdm-accent,#2563eb)] text-white"
                : restants === 0
                  ? "bg-emerald-500/20 text-emerald-500"
                  : "border border-[var(--tdm-bord)] text-[var(--tdm-texte)]"
            }`}
          >
            {i + 1}. {LIBELLE_ATELIER_CHAMP[a]}{" "}
            <span className="font-normal">{restants === 0 ? "✓" : `(${restants})`}</span>
          </button>
        );
      })}
    </nav>
  );
}
