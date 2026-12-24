import type { EffectifFeuille, EnTeteFeuille, VersionFeuille } from "../../../utils/feuilleMatch";
import { libelleVersion } from "../../../utils/feuilleMatch";

type Props = {
  enTete: EnTeteFeuille;
  version: VersionFeuille;
  provisoire: boolean;
  effectifs: [EffectifFeuille, EffectifFeuille];
};

/** N°, version, mention PROVISOIRE, équipes, date, glace, format, phase et poule, temps réglementaire. */
export default function FeuilleEnTete({ enTete, version, provisoire, effectifs }: Props) {
  const [e1, e2] = effectifs;
  return (
    <header className="fm-entete" data-testid="feuille-entete">
      <h1 className="fm-titre">
        <span>Feuille de match N°{enTete.numMatch}</span>
        <span className="fm-titre-version" data-testid="feuille-version">
          {libelleVersion(version)}
        </span>
      </h1>
      {provisoire && (
        <p className="fm-provisoire" data-testid="feuille-provisoire">
          PROVISOIRE – résultat non validé
        </p>
      )}
      <p className="fm-equipes">
        <span className={e1.connue ? undefined : "fm-non-connue"}>{enTete.equipe1}</span>
        {" – "}
        <span className={e2.connue ? undefined : "fm-non-connue"}>{enTete.equipe2}</span>
      </p>
      <dl className="fm-infos">
        <div>
          <dt>Date</dt>
          <dd>{enTete.dateHeure}</dd>
        </div>
        <div>
          <dt>Glace</dt>
          <dd>{enTete.glace}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>{enTete.format}</dd>
        </div>
        {enTete.phasePoule && (
          <div>
            <dt>Phase</dt>
            <dd>{enTete.phasePoule}</dd>
          </div>
        )}
        <div>
          <dt>Temps réglementaire</dt>
          <dd>{enTete.tempsReglementaire}</dd>
        </div>
      </dl>
    </header>
  );
}
