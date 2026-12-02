import { useEffect, useState } from 'react';

const REQUETE = '(pointer: coarse), (max-width: 767px)';

function evaluer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REQUETE).matches;
}

/**
 * Écran tactile ou étroit (< 768 px) : le glisser-déposer HTML5 y est peu
 * fiable, on propose un menu « Placer dans… » à la place (architecture A11).
 */
export function useModeTactile(): boolean {
  const [tactile, setTactile] = useState(evaluer);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(REQUETE);
    const onChange = () => setTactile(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  return tactile;
}
