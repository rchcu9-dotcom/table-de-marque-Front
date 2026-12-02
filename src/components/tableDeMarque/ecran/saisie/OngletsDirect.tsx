import type { ReactNode } from "react";

export type OngletDirect = "saisie" | "controles" | "impact";

/**
 * Onglets du mode « En direct ». « Impact » n'apparaît qu'après la validation du
 * résultat sur ce poste (feature 4, tdm-validation-resultat-et-impact).
 */
export default function OngletsDirect({
  onglet,
  onChange,
  pastille,
  avecImpact = false,
}: {
  onglet: OngletDirect;
  onChange: (o: OngletDirect) => void;
  pastille: ReactNode;
  avecImpact?: boolean;
}) {
  const onglets: Array<{ id: OngletDirect; libelle: string }> = [
    { id: "saisie", libelle: "Saisie" },
    { id: "controles", libelle: "Contrôles" },
    ...(avecImpact ? [{ id: "impact" as const, libelle: "Impact" }] : []),
  ];
  return (
    <div role="tablist" aria-label="Mode en direct" className="flex gap-1 border-b border-[var(--tdm-bord)]">
      {onglets.map((o) => (
        <button
          key={o.id}
          role="tab"
          type="button"
          id={`onglet-${o.id}`}
          aria-selected={onglet === o.id}
          aria-controls={`panneau-${o.id}`}
          onClick={() => onChange(o.id)}
          className={`flex items-center gap-2 px-3 py-2 text-sm font-semibold ${
            onglet === o.id ? "border-b-2 border-[var(--tdm-accent)]" : "text-[var(--tdm-attenue)]"
          }`}
        >
          {o.libelle}
          {o.id === "controles" && pastille}
        </button>
      ))}
    </div>
  );
}
