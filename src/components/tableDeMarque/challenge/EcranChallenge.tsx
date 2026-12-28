import { useCallback, useState } from "react";
import "../../../styles/table-de-marque.css";
import { useThemeOperateur } from "../../../hooks/useThemeOperateur";
import { useEquipesChallenge, useFilChallenge, usePassageEquipe } from "../../../hooks/useChallengeSaisie";
import type { AtelierSaisieChamp } from "../../../api/challengeSaisie";
import Spinner from "../../ds/Spinner";
import FichesGardiens from "./gardiens/FichesGardiens";
import FilEquipes from "./fil/FilEquipes";
import ParametresChallengeDialog from "./ParametresChallengeDialog";
import IndicateurEtapes from "./joueurs/IndicateurEtapes";
import JoueurEnPiste from "./joueurs/JoueurEnPiste";
import ListePassage from "./joueurs/ListePassage";
import ClassementProvisoire from "./joueurs/ClassementProvisoire";
import EcranFinalesVitesse from "./finales/EcranFinalesVitesse";
import EcranMitraillette from "./mitraillette/EcranMitraillette";
import { VUES, type VueChallenge } from "./vuesChallenge";
import BandeauAnnulation, { type DerniereSaisie } from "./joueurs/BandeauAnnulation";

export type { VueChallenge };

type Props = {
  token: string;
  vue?: VueChallenge;
  /** Absent : pas de sélecteur de vue. */
  onChoisirVue?: (vue: VueChallenge) => void;
};

function heureCourte(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

/** Onglet « Challenge » de la table de marque : ateliers du J1, finales et mitraillette du J2. */
export default function EcranChallenge({ token, vue = "j1", onChoisirVue }: Props) {
  const { theme } = useThemeOperateur();
  return (
    <div
      data-testid="ecran-challenge"
      data-theme={theme}
      className="tdm-ecran w-full max-w-5xl mx-auto px-3 py-4 space-y-4 rounded-xl"
    >
      {onChoisirVue && (
        <nav aria-label="Vues du challenge" className="flex flex-wrap gap-2">
          {VUES.map((v) => (
            <button
              key={v.id}
              type="button"
              data-testid={`vue-challenge-${v.id}`}
              aria-current={vue === v.id ? "page" : undefined}
              onClick={() => onChoisirVue(v.id)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                vue === v.id
                  ? "bg-[var(--tdm-accent,#2563eb)] text-white"
                  : "border border-[var(--tdm-bord)] text-[var(--tdm-texte)]"
              }`}
            >
              {v.label}
            </button>
          ))}
        </nav>
      )}
      {vue === "j1" && <AteliersJ1 token={token} />}
      {vue === "finales-vitesse" && <EcranFinalesVitesse token={token} />}
      {vue === "finales-vitesse-gardiens" && <EcranFinalesVitesse token={token} discipline="vitesse_gardiens" />}
      {vue === "mitraillette" && <EcranMitraillette token={token} />}
    </div>
  );
}

/**
 * Ateliers du J1.
 *
 * Feature 1 (joueurs J1) : fil des équipes (équipe en cours ouverte par
 * défaut), étapes Vitesse → Tir → Glisse, joueur en piste et sa saisie,
 * liste de passage, classement provisoire, bandeau « Annuler » 8 s,
 * « Terminer le passage ». Feature 2 : fiches des gardiens en dessous.
 * Le sélecteur d'équipe reste disponible pour les corrections.
 */
function AteliersJ1({ token }: { token: string }) {
  const equipes = useEquipesChallenge(token);
  const fil = useFilChallenge(token);
  const [equipeChoisie, setEquipeChoisie] = useState<number | null>(null);
  const taEquipeId = equipeChoisie ?? fil.data?.enCours?.taEquipeId ?? null;
  const passage = usePassageEquipe(taEquipeId, token);
  const [atelierChoisi, setAtelierChoisi] = useState<AtelierSaisieChamp | null>(null);
  const [joueurCorrige, setJoueurCorrige] = useState<number | null>(null);
  const [derniereSaisie, setDerniereSaisie] = useState<DerniereSaisie | null>(null);
  const [parametresOuverts, setParametresOuverts] = useState(false);
  const fermerBandeau = useCallback(() => setDerniereSaisie(null), []);

  const ouvrirEquipe = (id: number | null) => {
    setEquipeChoisie(id);
    setAtelierChoisi(null);
    setJoueurCorrige(null);
  };

  const renderJoueurs = () => {
    const p = passage.data;
    if (!p?.joueurs || !p.files || p.joueurs.length === 0) return null;
    const atelier = atelierChoisi ?? p.atelierSuggere ?? "vitesse";
    const file = p.files[atelier];
    const parId = (id: number | null) => p.joueurs!.find((j) => j.taJoueurId === id) ?? null;
    const joueur = parId(joueurCorrige ?? file.enPiste);
    return (
      <section data-testid="challenge-joueurs" className="space-y-3">
        <IndicateurEtapes
          files={p.files}
          atelier={atelier}
          onChoisir={(a) => {
            setAtelierChoisi(a);
            setJoueurCorrige(null);
          }}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <JoueurEnPiste
            atelier={atelier}
            joueur={joueur}
            suivant={joueurCorrige === null ? parId(file.suivant) : null}
            correction={joueurCorrige !== null}
            penalitePorteS={p.parametres?.penalitePorteS ?? 5}
            saisieOuverte={p.saisieOuverte}
            token={token}
            onSaisie={(saisieId, libelle) =>
              setDerniereSaisie(saisieId === null ? null : { saisieId, libelle, a: Date.now() })
            }
            onFinCorrection={() => setJoueurCorrige(null)}
          />
          <div className="space-y-4 min-w-0">
            <ListePassage
              joueurs={p.joueurs}
              atelier={atelier}
              enPiste={file.enPiste}
              saisieOuverte={p.saisieOuverte}
              token={token}
              onCorriger={setJoueurCorrige}
            />
            <ClassementProvisoire atelier={atelier} token={token} />
          </div>
        </div>
      </section>
    );
  };

  let contenu;
  if (equipes.isLoading) {
    contenu = (
      <div className="flex items-center gap-2 text-sm">
        <Spinner />
        <span>Chargement des équipes…</span>
      </div>
    );
  } else if (equipes.isError) {
    contenu = (
      <p className="text-red-500">
        {equipes.error instanceof Error ? equipes.error.message : "Équipes indisponibles."}
      </p>
    );
  } else {
    contenu = (
      <>
        {fil.data && (
          <FilEquipes
            fil={fil.data}
            taEquipeId={taEquipeId}
            passage={passage.data}
            saisieOuverte={passage.data?.saisieOuverte ?? true}
            token={token}
            onOuvrir={ouvrirEquipe}
          />
        )}
        <label className="flex items-center gap-2 min-w-0 text-sm">
          <span className="shrink-0 text-[var(--tdm-attenue)]">Équipe</span>
          <select
            aria-label="Équipe au challenge"
            data-testid="challenge-choix-equipe"
            value={taEquipeId ?? ""}
            onChange={(e) => ouvrirEquipe(e.target.value ? Number(e.target.value) : null)}
            className="min-w-0 flex-1 truncate rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-[var(--tdm-texte)]"
          >
            <option value="">— Choisir une équipe —</option>
            {(equipes.data ?? []).map((e) => (
              <option key={e.taEquipeId} value={e.taEquipeId}>
                {[heureCourte(e.challengeA), e.nom, `${e.nbGardiens} gardien(s)`]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </select>
        </label>
        {taEquipeId !== null && passage.isLoading && (
          <div className="flex items-center gap-2 text-sm">
            <Spinner />
            <span>Chargement du passage…</span>
          </div>
        )}
        {passage.isError && (
          <p className="text-red-500">
            {passage.error instanceof Error ? passage.error.message : "Passage indisponible."}
          </p>
        )}
        {passage.data && (
          <>
            {!passage.data.saisieOuverte && (
              <p data-testid="challenge-saisie-fermee" className="text-sm text-amber-500">
                Le tournoi n'est pas démarré : la saisie du challenge n'est pas ouverte.
              </p>
            )}
            {renderJoueurs()}
            {passage.data.gardiens.length === 0 ? (
              <p className="text-sm text-[var(--tdm-attenue)]">Aucun gardien dans cette équipe.</p>
            ) : (
              <FichesGardiens passage={passage.data} token={token} />
            )}
          </>
        )}
      </>
    );
  }

  return (
    <>
      <header className="flex items-center justify-between gap-3 min-w-0">
        <h1 className="text-xl font-bold min-w-0 truncate">Challenge</h1>
        {passage.data && (
          <button
            type="button"
            data-testid="challenge-parametres"
            aria-label="Pénalités du challenge"
            onClick={() => setParametresOuverts(true)}
            className="shrink-0 rounded border border-[var(--tdm-bord)] px-2 py-1 text-sm"
          >
            ⚙
          </button>
        )}
      </header>
      {contenu}
      <BandeauAnnulation saisie={derniereSaisie} token={token} onFermer={fermerBandeau} />
      {parametresOuverts && passage.data && (
        <ParametresChallengeDialog
          editionId={passage.data.editionId}
          token={token}
          onFermer={() => setParametresOuverts(false)}
        />
      )}
    </>
  );
}
