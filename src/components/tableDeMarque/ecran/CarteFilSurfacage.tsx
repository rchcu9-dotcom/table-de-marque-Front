import { heure } from "../../../utils/filDeGlace";

type Props = { debut: string; fin: string | null };

/** Carte hachurée « Glace fermée » du fil de la glace. */
export default function CarteFilSurfacage({ debut, fin }: Props) {
  return (
    <li
      data-testid="fil-surfacage"
      className="tdm-hachures shrink-0 w-36 rounded-lg border border-dashed border-[var(--tdm-bord)] px-3 py-2 flex flex-col justify-center"
    >
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)]">
        Glace fermée
      </span>
      <span className="text-sm tabular-nums">
        Surfaçage {heure(debut)}
        {fin ? ` – ${heure(fin)}` : ""}
      </span>
    </li>
  );
}
