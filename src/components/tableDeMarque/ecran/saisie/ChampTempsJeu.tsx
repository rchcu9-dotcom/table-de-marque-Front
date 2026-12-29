import { useState } from "react";
import { formatMmSs, parseMmSs } from "../../../../utils/saisie";

type Props = {
  /** Valeur initiale (s) ; null : champ vide, à remplir (chrono en marche à l'ouverture). */
  initial: number | null;
  /** Temps du chrono figé à l'ouverture (s), repris par le bouton « Reprendre mm:ss ». */
  fige?: number | null;
  /** Temps réglementaire (s), pour le message de dépassement. */
  max: number | null;
  onChange: (secondes: number | null) => void;
  libelle?: string;
};

/** Temps de jeu en mm:ss, obligatoire : pré-rempli, ou vide avec reprise du temps figé (spec §2.2). */
export default function ChampTempsJeu({ initial, fige = null, max, onChange, libelle = "Temps de jeu" }: Props) {
  const [texte, setTexte] = useState(() => (initial === null ? "" : formatMmSs(initial)));
  // Champ laissé vide à l'ouverture : pas d'erreur avant la première frappe.
  const [modifie, setModifie] = useState(false);
  const valeur = parseMmSs(texte);
  const erreur =
    valeur === null
      ? texte === "" && !modifie
        ? null
        : "Format attendu : mm:ss (ex. 12:05)."
      : max !== null && valeur > max
        ? `Après la fin du temps réglementaire (${formatMmSs(max)}).`
        : null;

  const changer = (saisie: string) => {
    setModifie(true);
    setTexte(saisie);
    onChange(parseMmSs(saisie));
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm min-w-0">
      <label className="flex items-center gap-2 min-w-0">
        <span className="text-[var(--tdm-attenue)]">{libelle}</span>
        <input
          value={texte}
          inputMode="numeric"
          placeholder="mm:ss"
          aria-label={libelle}
          aria-required="true"
          aria-invalid={!!erreur}
          onChange={(e) => changer(e.target.value)}
          className="w-20 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 font-mono tabular-nums text-[var(--tdm-texte)]"
        />
      </label>
      {fige !== null && (
        <button
          type="button"
          data-testid="reprendre-temps"
          onClick={() => changer(formatMmSs(fige))}
          className="tdm-bouton-neutre rounded px-3 py-1 font-semibold tabular-nums"
        >
          Reprendre {formatMmSs(fige)}
        </button>
      )}
      {erreur && <span className="text-red-500">{erreur}</span>}
    </div>
  );
}
