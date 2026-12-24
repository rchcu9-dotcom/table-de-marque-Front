import "../../../styles/feuille-match.css";
import type { FeuilleMatchModele } from "../../../utils/feuilleMatch";
import FeuilleButs from "./FeuilleButs";
import FeuilleEffectifs from "./FeuilleEffectifs";
import FeuilleEnTete from "./FeuilleEnTete";
import FeuillePenalites from "./FeuillePenalites";
import FeuilleScoreSignatures from "./FeuilleScoreSignatures";

type Props = {
  modele: FeuilleMatchModele;
};

/**
 * Feuille de match A4 (avant / après). Purement présentationnelle : tout est préparé par
 * `construireFeuilleMatch`, ce qui permettra une impression groupée (plusieurs feuilles).
 * À l'impression, `.fm-feuille` utilise la page nommée `feuille-match` (feuille-match.css).
 */
export default function FeuilleMatch({ modele }: Props) {
  const equipes: [string, string] = [modele.enTete.equipe1, modele.enTete.equipe2];
  return (
    <article
      className="fm-feuille"
      data-testid="feuille-match"
      data-version={modele.version}
      aria-label={modele.titreDocument}
    >
      <FeuilleEnTete
        enTete={modele.enTete}
        version={modele.version}
        provisoire={modele.provisoire}
        effectifs={modele.effectifs}
      />
      <FeuilleEffectifs effectifs={modele.effectifs} version={modele.version} />
      <FeuilleButs buts={modele.buts} equipes={equipes} />
      <FeuillePenalites penalites={modele.penalites} equipes={equipes} />
      <FeuilleScoreSignatures modele={modele} />
    </article>
  );
}
