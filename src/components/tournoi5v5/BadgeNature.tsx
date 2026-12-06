import type { NatureGroupe } from "../../api/tournoi";

const COULEURS: Partial<Record<NatureGroupe, string>> = {
  FINALE: "bg-amber-500/20 text-amber-200 border-amber-400/60",
  PETITE_FINALE: "bg-orange-500/15 text-orange-200 border-orange-400/50",
  DEMI: "bg-sky-500/15 text-sky-200 border-sky-400/50",
  QUART: "bg-indigo-500/15 text-indigo-200 border-indigo-400/50",
  HUITIEME: "bg-violet-500/15 text-violet-200 border-violet-400/50",
};

/** Badge de nature d'un groupe (« Demi-finale », « Poule »…), spec tournoi-5v5-selon-formule-sportive §3.2. */
export default function BadgeNature({ nature, libelle }: { nature?: NatureGroupe | null; libelle: string }) {
  if (!libelle) return null;
  const couleur = (nature && COULEURS[nature]) ?? "bg-slate-800 text-slate-200 border-slate-600";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${couleur}`}
      data-testid="badge-nature"
    >
      {libelle}
    </span>
  );
}
