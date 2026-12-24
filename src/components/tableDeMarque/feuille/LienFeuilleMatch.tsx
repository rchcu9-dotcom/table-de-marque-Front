import { lienFeuilleMatch, type VersionFeuille } from "../../../utils/lienFeuilleMatch";

type Props = {
  numMatch: number;
  /** Absente : la page choisit selon l'état du match. */
  version?: VersionFeuille;
  libelle: string;
  className?: string;
};

/**
 * Lien vers la feuille de match imprimable, dans un NOUVEL ONGLET : l'écran opérateur
 * n'est jamais quitté ni démonté pendant un match (spec §2.1, CA10).
 */
export default function LienFeuilleMatch({ numMatch, version, libelle, className = "" }: Props) {
  return (
    <a
      href={lienFeuilleMatch(numMatch, version)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`lien-feuille-${numMatch}${version ? `-${version}` : ""}`}
      className={`inline-flex items-center gap-1 rounded border border-[var(--tdm-bord)] px-3 py-1 text-sm underline-offset-2 hover:underline print:hidden ${className}`}
    >
      {libelle}
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}
