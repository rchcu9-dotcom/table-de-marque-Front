const COULEUR = { rouge: "bg-red-500", orange: "bg-amber-500", vert: "bg-emerald-500" } as const;
const LIBELLE = { rouge: "contrôle bloquant", orange: "alerte", vert: "aucun contrôle" } as const;

/** Pastille de l'onglet « Contrôles » : rouge (bloquant), orange (alerte), verte. */
export default function PastilleControles({ niveau, nombre }: { niveau: keyof typeof COULEUR; nombre: number }) {
  return (
    <span
      data-testid="pastille-controles"
      data-niveau={niveau}
      aria-label={nombre > 0 ? `${nombre} ${LIBELLE[niveau]}${nombre > 1 ? "s" : ""}` : LIBELLE.vert}
      className={`inline-block h-2.5 w-2.5 rounded-full ${COULEUR[niveau]}`}
    />
  );
}
