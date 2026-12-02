import { useState } from "react";
import { formatMmSs, parseMmSs } from "../../../../utils/saisie";

type Props = {
  /** Valeur initiale (s), pré-remplie avec le chrono. */
  initial: number;
  /** Temps réglementaire (s), pour le message de dépassement. */
  max: number | null;
  onChange: (secondes: number | null) => void;
  libelle?: string;
};

/** Temps de jeu en mm:ss, pré-rempli avec le chrono et modifiable (spec §2.2). */
export default function ChampTempsJeu({ initial, max, onChange, libelle = "Temps de jeu" }: Props) {
  const [texte, setTexte] = useState(() => formatMmSs(initial));
  const valeur = parseMmSs(texte);
  const erreur =
    valeur === null
      ? "Format attendu : mm:ss (ex. 12:05)."
      : max !== null && valeur > max
        ? `Après la fin du temps réglementaire (${formatMmSs(max)}).`
        : null;

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm min-w-0">
      <span className="text-[var(--tdm-attenue)]">{libelle}</span>
      <input
        value={texte}
        inputMode="numeric"
        aria-label={libelle}
        aria-invalid={!!erreur}
        onChange={(e) => {
          setTexte(e.target.value);
          onChange(parseMmSs(e.target.value));
        }}
        className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 font-mono tabular-nums text-[var(--tdm-texte)]"
      />
      {erreur && <span className="text-red-500">{erreur}</span>}
    </label>
  );
}
