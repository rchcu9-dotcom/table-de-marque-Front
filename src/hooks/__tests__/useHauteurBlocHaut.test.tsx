import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useHauteurBlocHaut } from "../useHauteurBlocHaut";

// Spec ux-page-tournoi-5v5-ergonomie — R1 (Arch A1).

const hauteurs = { header: 60, bloc: 150 };

function Sonde({ ecart }: { ecart?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { topOffset, paddingTop } = useHauteurBlocHaut(ref, ecart == null ? undefined : { ecart });
  return (
    <>
      <header data-testid="header" />
      <div ref={ref} data-testid="bloc" />
      <output data-testid="layout">{`${topOffset}/${paddingTop}`}</output>
    </>
  );
}

let observateurs: { cb: ResizeObserverCallback; cibles: Element[]; deconnecte: boolean }[] = [];
const rectOriginal = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  hauteurs.header = 60;
  hauteurs.bloc = 150;
  observateurs = [];
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const h = this.tagName === "HEADER" ? hauteurs.header : this.getAttribute("data-testid") === "bloc" ? hauteurs.bloc : 0;
    return { height: h, width: 0, top: 0, left: 0, right: 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  };
});

afterEach(() => {
  Element.prototype.getBoundingClientRect = rectOriginal;
  vi.unstubAllGlobals();
});

function installerResizeObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      entree: { cb: ResizeObserverCallback; cibles: Element[]; deconnecte: boolean };
      constructor(cb: ResizeObserverCallback) {
        this.entree = { cb, cibles: [], deconnecte: false };
        observateurs.push(this.entree);
      }
      observe(el: Element) {
        this.entree.cibles.push(el);
      }
      unobserve() {}
      disconnect() {
        this.entree.deconnecte = true;
      }
    },
  );
}

const layout = () => screen.getByTestId("layout").textContent;

describe("useHauteurBlocHaut (R1)", () => {
  it("mesure au montage : topOffset = header + 8, paddingTop = topOffset + bloc + 8", () => {
    render(<Sonde />);
    expect(layout()).toBe("68/226");
  });

  it("écart personnalisé", () => {
    render(<Sonde ecart={12} />);
    expect(layout()).toBe("72/234");
  });

  it("ResizeObserver : observe header et bloc, recalcule quand le bloc grandit (badges sur 2 lignes)", () => {
    installerResizeObserver();
    render(<Sonde />);
    expect(observateurs).toHaveLength(1);
    expect(observateurs[0].cibles.map((c) => c.tagName)).toEqual(["HEADER", "DIV"]);
    hauteurs.bloc = 210;
    act(() => observateurs[0].cb([], {} as ResizeObserver));
    expect(layout()).toBe("68/286");
  });

  it("ResizeObserver : recalcule quand l'en-tête change de hauteur", () => {
    installerResizeObserver();
    render(<Sonde />);
    hauteurs.header = 100;
    act(() => observateurs[0].cb([], {} as ResizeObserver));
    expect(layout()).toBe("108/266");
  });

  it("variation inférieure au pixel : pas de nouvelle valeur", () => {
    installerResizeObserver();
    render(<Sonde />);
    hauteurs.bloc = 150.4;
    act(() => observateurs[0].cb([], {} as ResizeObserver));
    expect(layout()).toBe("68/226");
  });

  it("démontage : observateur déconnecté, resize n'est plus écouté", () => {
    installerResizeObserver();
    const retirer = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<Sonde />);
    unmount();
    expect(observateurs[0].deconnecte).toBe(true);
    expect(retirer).toHaveBeenCalledWith("resize", expect.any(Function));
  });

  it("sans ResizeObserver (jsdom) : repli sur window.resize", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    render(<Sonde />);
    hauteurs.bloc = 300;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(layout()).toBe("68/376");
  });

  it("recalcule quand les polices sont chargées", async () => {
    let resoudre!: () => void;
    const ready = new Promise<void>((r) => (resoudre = r));
    vi.stubGlobal("ResizeObserver", undefined);
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready } });
    render(<Sonde />);
    hauteurs.bloc = 180;
    await act(async () => {
      resoudre();
      await ready;
    });
    expect(layout()).toBe("68/256");
    Object.defineProperty(document, "fonts", { configurable: true, value: undefined });
  });
});
