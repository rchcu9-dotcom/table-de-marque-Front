import type { AgendaGlaceItem } from "../../../api/tableDeMarqueAgenda";
import { construireFilDeGlace } from "../../../utils/filDeGlace";
import type { ModeOperateur } from "../../../utils/modeOperateur";
import CarteFilMatch from "./CarteFilMatch";
import CarteFilSurfacage from "./CarteFilSurfacage";

type Props = {
  agenda: AgendaGlaceItem[];
  numMatchAncre: number;
  mode: ModeOperateur;
  /** État affiché du match ouvert : l'agenda peut être en retard sur le live. */
  etatAncre: string;
  token: string;
};

/**
 * Bandeau « Sur la glace », toujours visible : précédent, ancre, 2 suivants,
 * surfaçages intercalés. Défile horizontalement À L'INTÉRIEUR de l'écran
 * (min-w-0 + overflow-x-auto) sans jamais élargir la page.
 */
export default function FilDeGlace({ agenda, numMatchAncre, mode, etatAncre, token }: Props) {
  const fil = construireFilDeGlace(agenda, numMatchAncre);
  if (fil.length === 0) return null;

  return (
    <section aria-label="Sur la glace" className="min-w-0 space-y-1">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)]">
        Sur la glace
      </h2>
      <ol data-testid="fil-de-glace" className="flex gap-2 overflow-x-auto min-w-0 pb-1">
        {fil.map((carte) =>
          carte.kind === "surfacage" ? (
            <CarteFilSurfacage key={`s-${carte.numLigne}`} debut={carte.debut} fin={carte.fin} />
          ) : (
            <CarteFilMatch
              key={`m-${carte.match.numMatch}`}
              match={carte.match}
              role={carte.role}
              ancreEnDirect={mode === "en-direct"}
              etatAncre={etatAncre}
              aVenir={
                !carte.match.resultatAcquis &&
                (carte.role === "suivant" || (carte.role === "ancre" && mode === "entre-deux"))
              }
              token={token}
            />
          ),
        )}
      </ol>
    </section>
  );
}
