import type { Coureur } from "../../../../api/challengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import { libellePlace } from "../../../../utils/challengeSaisie/controlesCourse";

/** Choix d'un couloir : place d'arrivée, abandon, ou rien. */
export type ChoixCouloir = number | "AB" | null;

type Props = {
  couloir: number;
  coureur: Coureur;
  nbPlaces: number;
  choix: ChoixCouloir;
  /** Places déjà données aux autres couloirs (signalées, pas bloquées). */
  placesPrises: ReadonlySet<number>;
  lectureSeule: boolean;
  onChoisir: (choix: ChoixCouloir) => void;
};

/** Un coureur et sa place, saisie en un tap ; un nouveau tap retire le choix. */
export default function CouloirCourse({
  couloir,
  coureur,
  nbPlaces,
  choix,
  placesPrises,
  lectureSeule,
  onChoisir,
}: Props) {
  const nom = nomJoueur(coureur);
  const bouton = (valeur: number | "AB", libelle: string) => {
    const actif = choix === valeur;
    const prise = valeur !== "AB" && !actif && placesPrises.has(valeur);
    return (
      <button
        key={valeur}
        type="button"
        data-testid={`couloir-${couloir}-${valeur}`}
        aria-label={`${nom} : ${valeur === "AB" ? "abandon" : libelle}${prise ? " (déjà donnée)" : ""}`}
        aria-pressed={actif}
        disabled={lectureSeule}
        onClick={() => onChoisir(actif ? null : valeur)}
        className={`min-h-11 min-w-11 rounded-lg border px-2 text-sm font-semibold ${
          actif
            ? valeur === "AB"
              ? "border-red-600 bg-red-600 text-white"
              : "border-emerald-600 bg-emerald-600 text-white"
            : `border-[var(--tdm-bord)] ${prise ? "opacity-40" : ""}`
        }`}
      >
        {libelle}
      </button>
    );
  };
  return (
    <li
      data-testid={`couloir-${couloir}`}
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tdm-bord)] p-3"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          <span className="text-[var(--tdm-attenue)]">Couloir {couloir}</span> {nom}
        </p>
        <p className="truncate text-xs text-[var(--tdm-attenue)]">
          {coureur.equipeNom} · J1 : {formatSecondes(coureur.tempsJ1Ms)} s ({libellePlace(coureur.rangJ1)})
        </p>
      </div>
      <div role="group" aria-label={`Arrivée de ${nom}`} className="flex gap-1">
        {Array.from({ length: nbPlaces }, (_, i) => bouton(i + 1, libellePlace(i + 1)))}
        {bouton("AB", "Ab.")}
      </div>
    </li>
  );
}
