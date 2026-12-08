import React from "react";
import { Navigate } from "react-router-dom";
import { useInscriptionSession } from "../hooks/useInscriptionSession";

/**
 * Route réservée au rôle ORGANISATEUR (spec ux-pages-et-liens-selon-formule R3, Arch A3) :
 * pages prototypes `/accueil-2*`, en dev comme en prod. Rien n'est rendu pendant le
 * chargement de la session (aucune requête de la page ne part) ; tout autre visiteur
 * est renvoyé vers l'accueil.
 */
export default function ReserveOrganisateur({ children }: { children: React.ReactNode }) {
  const { role, isLoading } = useInscriptionSession();
  if (isLoading) return null;
  if (role !== "ORGANISATEUR") return <Navigate to="/" replace />;
  return <>{children}</>;
}
