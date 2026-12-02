import type { EquipeEffectifs } from "../../../../api/tableDeMarque";
import type { PenaliteEnCours } from "../../../../utils/penalitesEnCours";
import { formatMmSs } from "../../../../utils/saisie";

/** Comptes à rebours des pénalités en cours d'une équipe (spec §2.5). */
export default function PenalitesEnCours({
  equipe,
  enCours,
}: {
  equipe: EquipeEffectifs;
  enCours: PenaliteEnCours[];
}) {
  const siennes = enCours.filter((p) => p.equipeId === equipe.equipeId);
  if (siennes.length === 0) return null;
  return (
    <ul data-testid={`penalites-en-cours-${equipe.equipeId}`} className="flex flex-wrap justify-center gap-1 text-xs">
      {siennes.map((p) => (
        <li key={p.id} className="rounded bg-amber-600/20 px-1.5 py-0.5 font-mono tabular-nums text-amber-500">
          n°{equipe.joueurs.find((j) => j.id === p.joueurId)?.numero ?? "?"} {formatMmSs(p.restantSecondes)}
        </li>
      ))}
    </ul>
  );
}
