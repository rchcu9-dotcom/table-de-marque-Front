export type SupportPush = "DISPONIBLE" | "IOS_A_INSTALLER" | "IOS_TROP_ANCIEN" | "INCOMPATIBLE";

function estAppareilIos(): boolean {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return true;
  // Un iPad se présente comme un Mac ; aucun Mac n'a d'écran tactile.
  return /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}

function estInstalle(): boolean {
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  return window.matchMedia?.("(display-mode: standalone)")?.matches === true;
}

/** Ce navigateur peut-il recevoir des notifications ? Sur iPhone et iPad, seulement une fois installé. */
export function detecterSupport(): SupportPush {
  if (typeof window === "undefined") return "INCOMPATIBLE";
  const ios = estAppareilIos();
  if (ios && !estInstalle()) return "IOS_A_INSTALLER";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return "DISPONIBLE";
  }
  return ios ? "IOS_TROP_ANCIEN" : "INCOMPATIBLE";
}
