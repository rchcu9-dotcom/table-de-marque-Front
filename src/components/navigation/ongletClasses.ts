/** Classes partagées par les onglets et le bouton « Plus » (spec ux-nav-onglets-debordement-vers-plus). */
export const CLASSES_ACTIF = "bg-slate-800 text-white border border-slate-700";
export const CLASSES_INACTIF = "text-slate-200 hover:bg-slate-800/60 border border-transparent";

export const CLASSES_ONGLET: Record<"top" | "bottom", string> = {
  top: "flex shrink-0 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
  // Arch D4 : 64 px fixes, la barre du bas ne défile jamais.
  bottom: "flex w-16 h-12 shrink-0 flex-col items-center justify-center gap-1 rounded-md transition-colors",
};
