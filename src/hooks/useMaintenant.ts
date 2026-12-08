import React from "react";

/**
 * Heure courante, rafraîchie toutes les `periodeMs` (spec ux-accueil-blocs-selon-formule, Arch D11).
 * Les règles pures reçoivent cette date en paramètre ; les tests la figent avec
 * `vi.setSystemTime` / `page.clock`.
 */
export function useMaintenant(periodeMs = 60_000): Date {
  const [maintenant, setMaintenant] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setMaintenant(new Date()), periodeMs);
    return () => window.clearInterval(id);
  }, [periodeMs]);
  return maintenant;
}
