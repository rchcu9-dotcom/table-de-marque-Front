import { useState } from "react";
import { Link } from "react-router-dom";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import { useEditionEnPreparation } from "../hooks/useEditionEnPreparation";
import { useUpdateEdition } from "../hooks/useUpdateEdition";
import type { UpdateEditionPayload } from "../api/inscription";
import type { Edition } from "../api/types/inscription.types";
import { validateEditionForm, type EditionValidationError } from "../utils/editionValidation";
import EditionIdentiteForm from "../components/admin/EditionIdentiteForm";
import EditionDatesForm from "../components/admin/EditionDatesForm";
import EtapeEditionBadge from "../components/admin/EtapeEditionBadge";
import BandeauVerrou from "../components/admin/BandeauVerrou";
import { parametresInscriptionModifiables } from "../utils/editionRegles";
import { estConflitEtat } from "../hooks/useChangerEtapeEdition";
import EditionTarifsForm from "../components/admin/EditionTarifsForm";
import EditionAnneesAgeForm from "../components/admin/EditionAnneesAgeForm";
import EditionContactImagesForm from "../components/admin/EditionContactImagesForm";
import ImageRibUploadField from "../components/admin/ImageRibUploadField";
import EditionMessagesAccordion from "../components/admin/EditionMessagesAccordion";
import Spinner from "../components/ds/Spinner";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { ACCUEIL_CRUMB, ADMIN_CRUMB } from "../components/navigation/breadcrumbItems";

function buildPayloadFromEdition(edition: Edition): UpdateEditionPayload {
  return {
    nom: edition.nom,
    categorie: edition.categorie,
    dateDebut: edition.dateDebut,
    dateFinDebut: edition.dateFinDebut,
    fraisInscription: edition.fraisInscription,
    prixRepas: edition.prixRepas,
    nbPlacesMax: edition.nbPlacesMax,
    contactEmail: edition.contactEmail ?? "",
    contactPhone: edition.contactPhone ?? "",
    imageUrl: edition.imageUrl ?? "",
    imageDossierUrl: edition.imageDossierUrl ?? "",
    msgBienvenue: edition.msgBienvenue ?? "",
    msgFaisonsConnaissance: edition.msgFaisonsConnaissance ?? "",
    msgSelectionEquipe: edition.msgSelectionEquipe ?? "",
    msgAjoutEquipe: edition.msgAjoutEquipe ?? "",
    msgInscriptionEnCours: edition.msgInscriptionEnCours ?? "",
    msgInscriptionValidee: edition.msgInscriptionValidee ?? "",
    msgLancerDemande: edition.msgLancerDemande ?? "",
    msgDemandeSoumise: edition.msgDemandeSoumise ?? "",
    msgEquipeRefusee: edition.msgEquipeRefusee ?? "",
    msgListeAttente: edition.msgListeAttente ?? "",
    msgPaiementAttendu: edition.msgPaiementAttendu ?? "",
    msgChequeInfo1: edition.msgChequeInfo1 ?? "",
    msgChequeInfo2: edition.msgChequeInfo2 ?? "",
    msgPaiementAttenduNote: edition.msgPaiementAttenduNote ?? "",
    msgInscriptionConfirmee: edition.msgInscriptionConfirmee ?? "",
    msgRenseigneJoueurs: edition.msgRenseigneJoueurs ?? "",
  };
}

export default function ParametresInscriptionPage() {
  const { role, token, edition: editionActive, isLoading: sessionLoading } = useInscriptionSession();
  const { data: editionEnPreparation } = useEditionEnPreparation(token);
  // Cycle annuel de l'édition (spec §3) : pendant CREATION_NOUVEAU_TOURNOI,
  // ces paramètres ciblent l'édition en préparation, jamais l'édition
  // sortante toujours affichée au public.
  const edition = editionEnPreparation ?? editionActive;
  const updateEdition = useUpdateEdition(edition?.id ?? 0, token ?? "");

  const [form, setForm] = useState<UpdateEditionPayload | null>(null);
  const [errors, setErrors] = useState<EditionValidationError[]>([]);
  const [saveMessage, setSaveMessage] = useState<
    { type: "success" | "error"; text: string } | null
  >(null);
  // Édition dont le formulaire local a été initialisé — évite un useEffect
  // pour dériver `form` de `edition` (setState synchrone en effet non
  // recommandé, cf. react-hooks/set-state-in-effect). Ajustement pendant le
  // rendu, pattern recommandé par React pour resynchroniser un state local
  // quand une prop/donnée externe change.
  const [formEditionId, setFormEditionId] = useState<number | null>(null);
  if (edition && edition.id !== formEditionId) {
    setFormEditionId(edition.id);
    setForm(buildPayloadFromEdition(edition));
  }

  const handleChange = <K extends keyof UpdateEditionPayload>(
    field: K,
    value: UpdateEditionPayload[K],
  ) => {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
    setSaveMessage(null);
  };

  // Paramètres figés dès l'ouverture des inscriptions (règle appliquée aussi
  // côté back, 409) : lecture seule, retour en Préparation depuis l'accueil admin.
  const figee = edition ? !parametresInscriptionModifiables(edition.etape) : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !edition || figee) return;

    const validationErrors = validateEditionForm(form);
    setErrors(validationErrors);
    if (validationErrors.length > 0) {
      setSaveMessage(null);
      return;
    }

    updateEdition.mutate(form, {
      onSuccess: () => {
        setSaveMessage({ type: "success", text: "Paramètres d'inscription enregistrés." });
      },
      onError: (error) => {
        setSaveMessage({
          type: "error",
          text: estConflitEtat(error)
            ? error.message
            : "Impossible d'enregistrer les paramètres d'inscription.",
        });
      },
    });
  };

  if (sessionLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (role !== "ORGANISATEUR") {
    return (
      <div className="max-w-lg mx-auto px-4 py-8 text-slate-400 text-sm text-center">
        Réservé à l'organisateur.
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <Breadcrumbs items={[ACCUEIL_CRUMB, ADMIN_CRUMB, { label: "Paramètres d'inscription" }]} />
      <h1 className="text-slate-100 text-xl font-bold">Paramètres d'inscription</h1>

      {!edition || !form ? (
        <div className="flex items-center gap-2 text-slate-300 text-sm">
          <Spinner />
          <span>Chargement…</span>
        </div>
      ) : (
        <>
        {/* Les changements d'étape se font uniquement depuis l'accueil admin (bloc « Pilotage du tournoi »). */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-300">Étape de l'édition :</span>
          <EtapeEditionBadge etape={edition.etape} />
          <Link to="/admin" className="text-sm text-emerald-400 hover:text-emerald-300 underline">
            Changer d'étape depuis l'accueil admin
          </Link>
        </div>
        {figee && (
          <BandeauVerrou
            message={
              edition.etape === "INSCRIPTIONS_OUVERTES"
                ? "Inscriptions ouvertes : les paramètres d'inscription sont figés, car les équipes candidatent sur cette base."
                : "Les paramètres d'inscription sont figés depuis l'ouverture des inscriptions, car les équipes ont candidaté sur cette base."
            }
            lien={
              edition.etape === "INSCRIPTIONS_OUVERTES"
                ? { to: "/admin", label: "Revenir en préparation depuis l'accueil admin" }
                : { to: "/admin", label: "Accueil admin" }
            }
          />
        )}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* fieldset désactivé : gèle nativement tous les champs des blocs simples. */}
          <fieldset disabled={figee} className="space-y-4">
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionIdentiteForm values={form} errors={errors} onChange={handleChange} />
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionDatesForm values={form} errors={errors} onChange={handleChange} />
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionTarifsForm values={form} errors={errors} onChange={handleChange} />
          </div>
          </fieldset>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionAnneesAgeForm
              editionId={edition.id}
              anneesAge={edition.anneesAge}
              token={token ?? ""}
              readOnly={figee}
            />
          </div>

          <fieldset disabled={figee} className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionContactImagesForm values={form} onChange={handleChange} />
          </fieldset>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <ImageRibUploadField
              editionId={edition.id}
              token={token ?? ""}
              hasImageRib={edition.hasImageRib}
              imageRibUpdatedAt={edition.imageRibUpdatedAt}
              imageRibUrlFallback={edition.imageRibUrl ?? null}
              readOnly={figee}
            />
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <EditionMessagesAccordion values={form} onChange={handleChange} readOnly={figee} />
          </div>

          {saveMessage && (
            <div
              className={
                saveMessage.type === "success"
                  ? "text-emerald-400 text-sm px-3 py-2 rounded bg-emerald-900/30 border border-emerald-700"
                  : "text-red-400 text-sm px-3 py-2 rounded bg-red-900/30 border border-red-700"
              }
            >
              {saveMessage.text}
            </div>
          )}

          {!figee && (
          <button
            type="submit"
            disabled={updateEdition.isPending}
            className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 rounded-lg px-4 py-3 text-sm font-semibold text-slate-950 transition"
          >
            {updateEdition.isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
          )}
        </form>
        </>
      )}
    </div>
  );
}
