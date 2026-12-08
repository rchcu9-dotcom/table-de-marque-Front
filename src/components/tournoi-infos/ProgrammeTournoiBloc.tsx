import { useId } from "react";
import type { ProgrammeTournoi } from "../../utils/programmeTournoi";

type Props = {
  programme: ProgrammeTournoi;
  titre: string;
  /** « document » : /tournoi/infos (imprimable) ; « presentation » : premier chapitre plein écran. */
  variante: "document" | "presentation";
};

/**
 * Bloc « Programme » non éditable, tiré de la formule du tournoi
 * (spec ux-infos-coherence-avec-formule R1, Arch D3). Composant pur.
 */
export default function ProgrammeTournoiBloc({
  programme,
  titre,
  variante,
}: Props) {
  const titreId = useId();
  return (
    <section
      aria-labelledby={titreId}
      className={`programme-tournoi programme-tournoi--${variante}`}
      data-testid="programme-tournoi"
    >
      <h2 id={titreId} className="programme-tournoi-titre">
        {titre}
      </h2>
      <p className="programme-tournoi-jours" data-testid="programme-jours">
        {programme.jours}
      </p>
      {programme.lignes.length > 0 && (
        <dl className="programme-tournoi-lignes">
          {programme.lignes.map((ligne) => (
            <div
              key={ligne.cle}
              className="programme-tournoi-ligne"
              data-testid={`programme-ligne-${ligne.cle}`}
            >
              <dt>{ligne.libelle}</dt>
              <dd>{ligne.valeur}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
