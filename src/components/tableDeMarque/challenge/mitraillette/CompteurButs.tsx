import { BUTS_MAX, BUTS_MIN } from "../../../../utils/challengeSaisie/controlesMitraillette";

type Props = {
  buts: number;
  desactive: boolean;
  onChanger: (buts: number) => void;
};

const BOUTON =
  "h-14 w-14 rounded-lg border border-[var(--tdm-bord)] text-2xl font-bold disabled:opacity-40";

/** Compteur − / + des buts encaissés. */
export default function CompteurButs({ buts, desactive, onChanger }: Props) {
  return (
    <div role="group" aria-label="Buts encaissés" className="flex items-center gap-4">
      <button
        type="button"
        data-testid="buts-moins"
        aria-label="Un but de moins"
        disabled={desactive || buts <= BUTS_MIN}
        onClick={() => onChanger(buts - 1)}
        className={BOUTON}
      >
        −
      </button>
      <output data-testid="buts-valeur" aria-live="polite" className="min-w-16 text-center font-mono text-4xl font-bold">
        {buts}
      </output>
      <button
        type="button"
        data-testid="buts-plus"
        aria-label="Un but de plus"
        disabled={desactive || buts >= BUTS_MAX}
        onClick={() => onChanger(buts + 1)}
        className={BOUTON}
      >
        +
      </button>
    </div>
  );
}
