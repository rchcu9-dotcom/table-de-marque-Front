import type { Incoherence } from "../../utils/coherencePresentation";

type Props = {
  incoherences: Incoherence[];
  /** Structure du tournoi chargée : sans elle, aucun contrôle n'est possible. */
  structureDisponible: boolean;
  /** Jetons de la structure et leur valeur actuelle (aide repliable). */
  jetons: { jeton: string; valeur: string }[];
};

const LIBELLE_CHAMP: Record<Incoherence["champ"], string> = {
  surtitre: "surtitre",
  titre: "titre",
  titreAccroche: "accroche",
  descriptionCourte: "description courte",
  description: "description",
  faits: "chiffres clés",
  surtitreEn: "surtitre",
  titreEn: "titre",
  titreAccrocheEn: "accroche",
  descriptionCourteEn: "description courte",
  descriptionEn: "description",
  faitsEn: "chiffres clés",
};

/**
 * Bandeau non bloquant de /admin/presentation-tournoi : incohérences entre le texte
 * et la formule du tournoi (spec ux-infos-coherence-avec-formule R2, Arch D4).
 */
export default function AlerteCoherencePresentation({
  incoherences,
  structureDisponible,
  jetons,
}: Props) {
  if (!structureDisponible) return null;

  const aide = jetons.length > 0 && (
    <details
      className="mt-2 text-xs text-slate-400"
      data-testid="alerte-coherence-jetons"
    >
      <summary className="cursor-pointer select-none hover:text-slate-200">
        Jetons disponibles (le texte suit alors la formule)
      </summary>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {jetons.map(({ jeton, valeur }) => (
          <li key={jeton} className="flex flex-wrap gap-x-2">
            <code className="text-slate-200">{jeton}</code>
            <span>{valeur || "—"}</span>
          </li>
        ))}
      </ul>
    </details>
  );

  if (incoherences.length === 0) {
    return (
      <div
        role="status"
        className="text-sm text-emerald-300"
        data-testid="alerte-coherence-ok"
      >
        <p>Texte cohérent avec la formule du tournoi.</p>
        {aide}
      </div>
    );
  }

  const n = incoherences.length;
  return (
    <div
      role="status"
      className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-sm"
      data-testid="alerte-coherence"
    >
      <p className="font-semibold text-amber-200">
        {n} incohérence{n > 1 ? "s" : ""} avec la formule du tournoi
      </p>
      <p className="mt-1 text-xs text-slate-300">
        Rien n'est bloqué : corrigez le texte ou utilisez un jeton pour qu'il
        suive la formule.
      </p>
      <ul className="mt-3 space-y-2">
        {incoherences.map((inc) => (
          <li
            key={`${inc.articleId}-${inc.champ}-${inc.type}-${inc.message}`}
            className="rounded-lg bg-slate-900/60 px-3 py-2"
            data-testid="alerte-coherence-item"
          >
            <p className="font-semibold text-amber-100">{inc.message}</p>
            <p className="text-xs text-slate-400">
              {inc.articleTitre} · {LIBELLE_CHAMP[inc.champ]} (
              {inc.langue.toUpperCase()})
            </p>
            <p className="mt-1 text-xs italic text-slate-300">
              « {inc.extrait} »
            </p>
          </li>
        ))}
      </ul>
      {aide}
    </div>
  );
}
