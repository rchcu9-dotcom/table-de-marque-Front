import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMatches } from "../hooks/useMatches";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import ScoreBoard from "../components/tableDeMarque/ScoreBoard";
import Spinner from "../components/ds/Spinner";
import EcranOperateur from "../components/tableDeMarque/ecran/EcranOperateur";
import { estOperateur } from "../utils/rolesOperateur";
import { lireMatchDemande } from "../utils/lienTableDeMarque";

function MatchPicker({
  onSelect,
}: {
  onSelect: (numMatch: number, label: string) => void;
}) {
  const { data: matches, isLoading } = useMatches();

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-300 text-sm">
        <Spinner />
        <span>Chargement des matchs…</span>
      </div>
    );
  }

  const list = (matches ?? []).filter((m) => m.competitionType === "5v5" || m.competitionType === "3v3");

  return (
    <div className="space-y-2">
      <p className="text-slate-300 text-sm font-medium">Sélectionner un match</p>
      <select
        defaultValue=""
        onChange={(e) => {
          const val = e.target.value;
          if (!val) return;
          const [id, label] = val.split("|");
          onSelect(parseInt(id, 10), label);
        }}
        className="w-full px-3 py-2 rounded bg-slate-800 border border-slate-600 text-slate-100 text-sm"
      >
        <option value="">— Choisir un match —</option>
        {list.map((m) => (
          <option key={m.id} value={`${m.id}|${m.teamA} vs ${m.teamB}`}>
            #{m.id} — {m.teamA} vs {m.teamB}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Vue lecture seule (visiteur, rôle sans droit opérateur) : inchangée. */
function VueLectureSeule() {
  const [selectedMatch, setSelectedMatch] = useState<{ numMatch: number; label: string } | null>(
    null,
  );

  return (
    <div className="max-w-lg mx-auto px-4 py-8 space-y-4">
      {!selectedMatch && (
        <MatchPicker onSelect={(numMatch, label) => setSelectedMatch({ numMatch, label })} />
      )}
      {selectedMatch && (
        <>
          <ScoreBoard
            numMatch={selectedMatch.numMatch}
            equipe1Nom={selectedMatch.label.split(" vs ")[0]}
            equipe2Nom={selectedMatch.label.split(" vs ")[1]}
          />
          <p className="text-slate-400 text-xs text-center">Vue lecture seule</p>
          <button
            onClick={() => setSelectedMatch(null)}
            className="text-slate-400 hover:text-slate-200 text-xs"
          >
            ← Changer de match
          </button>
        </>
      )}
    </div>
  );
}

export default function TableDeMarqueOperatorPage() {
  const { role, token, isLoading } = useInscriptionSession();
  const [params] = useSearchParams();
  const isOperator = estOperateur(role);
  const matchDemande = lireMatchDemande(params);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (!isOperator) return <VueLectureSeule />;

  // Écran opérateur à deux modes et fil de la glace : il s'ouvre sur le match
  // demandé (?match=N), sinon sur le match en cours, sinon sur le prochain non
  // acquis. La clé remonte l'écran quand l'URL change alors que la page est déjà
  // affichée (onglet « Table » sans paramètre, autre lien ?match=).
  return (
    <EcranOperateur
      key={matchDemande ?? "auto"}
      token={token ?? ""}
      matchInitial={matchDemande}
    />
  );
}
