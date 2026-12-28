import type { GardienMitraillette } from "../../../../api/challengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";

type Props = {
  gardiens: GardienMitraillette[];
  /** Gardien affiché dans la fiche de saisie. */
  affiche: number | null;
  desactive: boolean;
  onRepasser: (taJoueurId: number) => void;
  onFairePasser: (taJoueurId: number) => void;
};

const BOUTON = "rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs disabled:opacity-50";

function resultat(g: GardienMitraillette): string {
  if (g.statut === "ABSENT") return "absent";
  return g.buts === null ? "—" : String(g.buts);
}

/** Ordre de passage (du dernier au premier des gammes du J1), avec les buts saisis. */
export default function OrdrePassage({ gardiens, affiche, desactive, onRepasser, onFairePasser }: Props) {
  return (
    <section className="space-y-1">
      <h2 className="text-sm font-semibold">Ordre de passage</h2>
      <table data-testid="ordre-mitraillette" className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-[var(--tdm-attenue)]">
            <th className="py-1 pr-2">Ordre</th>
            <th className="pr-2">Gardien</th>
            <th className="pr-2 text-right">Gammes</th>
            <th className="pr-2 text-right">Buts</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {gardiens.map((g, i) => {
            const actif = g.taJoueurId === affiche;
            return (
              <tr
                key={g.taJoueurId}
                data-testid={`ordre-${g.taJoueurId}`}
                data-en-piste={actif || undefined}
                className={`border-t border-[var(--tdm-bord)] ${actif ? "font-semibold text-amber-500" : ""}`}
              >
                <td className="py-1 pr-2 font-mono">{i + 1}</td>
                <td className="pr-2">
                  {nomJoueur(g)} <span className="font-normal text-[var(--tdm-attenue)]">· {g.equipeNom}</span>
                </td>
                <td className="whitespace-nowrap pr-2 text-right font-mono">
                  {g.tempsGammesMs === null ? "—" : `${formatSecondes(g.tempsGammesMs)} s`}
                </td>
                <td className="pr-2 text-right font-mono">{resultat(g)}</td>
                <td className="py-1 text-right">
                  {g.statut === "SAISI" && (
                    <button
                      type="button"
                      data-testid={`repasser-${g.taJoueurId}`}
                      aria-label={`Repasser ${nomJoueur(g)}`}
                      disabled={desactive}
                      onClick={() => onRepasser(g.taJoueurId)}
                      className={BOUTON}
                    >
                      Repasser
                    </button>
                  )}
                  {g.statut === "ABSENT" && (
                    <button
                      type="button"
                      data-testid={`faire-passer-${g.taJoueurId}`}
                      aria-label={`Faire passer ${nomJoueur(g)}`}
                      disabled={desactive}
                      onClick={() => onFairePasser(g.taJoueurId)}
                      className={BOUTON}
                    >
                      Le faire passer
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
