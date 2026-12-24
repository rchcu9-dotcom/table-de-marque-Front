import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import Spinner from "../components/ds/Spinner";
import FeuilleMatch from "../components/tableDeMarque/feuille/FeuilleMatch";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useFeuilleMatchDonnees } from "../hooks/useFeuilleMatchDonnees";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import { construireFeuilleMatch, titreFeuille } from "../utils/feuilleMatch";
import {
  apresDisponible,
  lireNumMatchFeuille,
  lireVersionFeuille,
  PARAM_VERSION,
  versionParDefaut,
  type VersionFeuille,
} from "../utils/lienFeuilleMatch";
import { estOperateur } from "../utils/rolesOperateur";
import "../styles/feuille-match.css";

function Message({ titre, children, testId }: { titre: string; children?: ReactNode; testId: string }) {
  return (
    <div className="fm-message" data-testid={testId} role="status">
      <p className="fm-message-titre">{titre}</p>
      {children}
    </div>
  );
}

/** Date d'édition : ouverture / dernière relecture, puis recalculée au moment d'imprimer. */
function useDateEdition(misAJourA: number): Date {
  const [date, setDate] = useState(() => new Date());
  // Nouvelle relecture (ouverture, SSE) : la date suit, ajustée au rendu (pas d'effet).
  const [vuA, setVuA] = useState(misAJourA);
  if (misAJourA !== vuA) {
    setVuA(misAJourA);
    setDate(new Date());
  }
  useEffect(() => {
    const avantImpression = () => setDate(new Date());
    window.addEventListener("beforeprint", avantImpression);
    return () => window.removeEventListener("beforeprint", avantImpression);
  }, []);
  return date;
}

function ContenuFeuille({ numMatch, token }: { numMatch: number | null; token: string | null }) {
  const [params, setParams] = useSearchParams();
  const donnees = useFeuilleMatchDonnees(numMatch, token, true);
  const { match, etat, pret, erreur, introuvable } = donnees;
  const editeLe = useDateEdition(donnees.misAJourA);

  const versionDemandee = lireVersionFeuille(params);
  const apresPossible = !!match && apresDisponible(etat, match.resultatAcquis);
  const version: VersionFeuille | null = versionDemandee ?? (pret && match ? versionParDefaut(etat, match.resultatAcquis) : null);
  const versionBloquee = pret && version === "apres" && !apresPossible;

  const modele = useMemo(() => {
    if (!pret || !version || versionBloquee || !match || !donnees.effectifs || !donnees.live || !donnees.regles) {
      return null;
    }
    return construireFeuilleMatch(
      {
        match,
        effectifs: donnees.effectifs,
        live: donnees.live,
        regles: donnees.regles,
        validation: donnees.validation ?? null,
        editeLe,
      },
      version,
    );
  }, [pret, version, versionBloquee, match, donnees.effectifs, donnees.live, donnees.regles, donnees.validation, editeLe]);

  useDocumentTitle(modele ? modele.titreDocument : titreFeuille(numMatch ?? 0, match, null));

  const choisir = (v: VersionFeuille) => {
    const suivants = new URLSearchParams(params);
    suivants.set(PARAM_VERSION, v);
    setParams(suivants, { replace: true });
  };

  let corps: ReactNode;
  if (introuvable) {
    corps = <Message titre="Match introuvable" testId="feuille-introuvable" />;
  } else if (erreur) {
    corps = (
      <Message titre="Impossible de charger la feuille de match." testId="feuille-erreur">
        <button type="button" className="fm-bouton fm-bouton--secondaire" onClick={donnees.reessayer}>
          Réessayer
        </button>
      </Message>
    );
  } else if (!pret) {
    corps = (
      <div className="fm-message" data-testid="feuille-chargement" aria-busy="true">
        <Spinner />
        <p>Chargement de la feuille de match…</p>
      </div>
    );
  } else if (versionBloquee) {
    corps = (
      <Message titre="Match non terminé" testId="feuille-non-terminee">
        <p>La version « après match » sera disponible quand le match sera terminé.</p>
        <button type="button" className="fm-bouton" onClick={() => choisir("avant")}>
          Voir la version avant match
        </button>
      </Message>
    );
  } else if (modele) {
    corps = <FeuilleMatch modele={modele} />;
  }

  const imprimable = !!modele;

  return (
    <div className="fm-page">
      <div className="fm-actions" data-testid="feuille-actions">
        <div className="fm-actions-groupe">
          <div className="fm-choix" role="group" aria-label="Version de la feuille">
            <button
              type="button"
              aria-pressed={version === "avant"}
              onClick={() => choisir("avant")}
              disabled={introuvable}
            >
              Avant match
            </button>
            <button
              type="button"
              aria-pressed={version === "apres"}
              onClick={() => choisir("apres")}
              disabled={introuvable || !pret || !apresPossible}
              title={pret && !apresPossible ? "Disponible quand le match est terminé" : undefined}
            >
              Après match
            </button>
          </div>
        </div>
        <button
          type="button"
          className="fm-bouton"
          data-testid="feuille-imprimer"
          onClick={() => window.print()}
          disabled={!imprimable}
        >
          Imprimer
        </button>
      </div>
      {corps}
    </div>
  );
}

/**
 * /table-de-marque/feuille/:numMatch?version=avant|apres — feuille de match imprimable,
 * réservée aux opérateurs (TABLE_DE_MARQUE, ORGANISATEUR). Pour tout autre visiteur, aucun
 * appel de données : le contenu n'est même pas monté (CA7).
 */
export default function FeuilleMatchPage() {
  const { numMatch: brut } = useParams();
  const { role, token, isLoading } = useInscriptionSession();
  const numMatch = lireNumMatchFeuille(brut);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (!estOperateur(role)) {
    return (
      <div className="fm-page">
        <Message titre="Réservé à la table de marque" testId="feuille-reservee" />
      </div>
    );
  }

  return <ContenuFeuille numMatch={numMatch} token={token} />;
}
