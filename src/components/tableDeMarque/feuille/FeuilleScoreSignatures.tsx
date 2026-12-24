import { MENTION_DOCUMENT, type FeuilleMatchModele } from "../../../utils/feuilleMatch";

type Props = {
  modele: FeuilleMatchModele;
};

/** Score final, validation, signatures, observations et pied de document. */
export default function FeuilleScoreSignatures({ modele }: Props) {
  const { enTete, score, validation } = modele;
  return (
    <>
      <section className="fm-bloc fm-bloc--compact" aria-label="Score final" data-testid="feuille-score">
        <h2 className="fm-bloc-titre">Score final</h2>
        {score ? (
          <div className="fm-score">
            <span>
              {enTete.equipe1}{" "}
              <span className="fm-score-valeur" data-testid="feuille-score-valeur">
                {score.score1} – {score.score2}
              </span>{" "}
              {enTete.equipe2}
            </span>
            {score.vainqueurTab && (
              <span data-testid="feuille-vainqueur-tab">
                Vainqueur aux tirs au but : <strong>{score.vainqueurTab}</strong>
              </span>
            )}
          </div>
        ) : (
          <div className="fm-score">
            <span>
              {enTete.equipe1} <span className="fm-case-vierge" /> – <span className="fm-case-vierge" />{" "}
              {enTete.equipe2}
            </span>
            <span>
              Vainqueur aux tirs au but : <span className="fm-ligne-vierge" />
            </span>
          </div>
        )}
        {validation && (
          <p className="fm-coachs" data-testid="feuille-validation">
            Résultat validé par <strong>{validation.initiales}</strong> le {validation.valideLe}
          </p>
        )}
      </section>

      <section className="fm-bloc fm-bloc--compact" aria-label="Signatures">
        {/* Titres portés par les cases elles-mêmes : réservés aux lecteurs d'écran (budget d'une page). */}
        <h2 className="fm-bloc-titre sr-only">Signatures</h2>
        <div className="fm-signatures">
          <div className="fm-signature">Arbitre</div>
          <div className="fm-signature">Table de marque</div>
          <div className="fm-signature">Coach {enTete.equipe1}</div>
          <div className="fm-signature">Coach {enTete.equipe2}</div>
        </div>
      </section>

      <section className="fm-bloc fm-bloc--compact" aria-label="Observations">
        <h2 className="fm-bloc-titre sr-only">Observations</h2>
        <div className="fm-observations" aria-hidden="true">
          Observations
        </div>
      </section>

      <footer className="fm-pied" data-testid="feuille-pied">
        <span>{MENTION_DOCUMENT}</span>
        <span>Édité le {modele.editeLe}</span>
      </footer>
    </>
  );
}
