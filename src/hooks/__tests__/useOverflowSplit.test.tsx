import "@testing-library/jest-dom/vitest";
import React from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { useOverflowSplit } from "../useOverflowSplit";

/**
 * Spec ux-nav-onglets-debordement-vers-plus — R2 (Arch D2-D3) : largeurs simulées.
 * Chaque élément `[data-w]` déclare sa largeur ; le conteneur `[data-dispo]` sa largeur intérieure.
 */
type Item = { id: string; w: number };

function Harnais({ items, secondaires, gap, plusW = 80 }: { items: Item[]; secondaires: number; gap?: number; plusW?: number }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const { visibles, debordants, plus, mesureRef } = useOverflowSplit(items, ref, { secondaires, gap });
  return (
    <>
      <div ref={ref} data-testid="conteneur" data-dispo="">
        <span data-testid="visibles">{visibles.map((i) => i.id).join(",")}</span>
        <span data-testid="debordants">{debordants.map((i) => i.id).join(",")}</span>
        <span data-testid="plus">{String(plus)}</span>
      </div>
      {createPortal(
        <div ref={mesureRef} data-testid="mesure">
          {items.map((i) => (
            <span key={i.id} data-onglet-id={i.id} data-w={i.w} />
          ))}
          <span data-onglet-plus="" data-w={plusW} />
        </div>,
        document.body,
      )}
    </>
  );
}

let disponible = 300;
let paddingX = 0;
const lire = (id: string) => screen.getByTestId(id).textContent;
const A = (n: number, w = 100): Item[] => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, w }));

beforeEach(() => {
  disponible = 300;
  paddingX = 0;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const w = Number(this.dataset.w ?? 0);
    return { width: w, height: 0, x: 0, y: 0, top: 0, left: 0, right: w, bottom: 0, toJSON: () => ({}) } as DOMRect;
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset?.testid === "conteneur" ? disponible + paddingX * 2 : 0;
    },
  });
  const getComputedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element) => {
    const style = getComputedStyle(el);
    if ((el as HTMLElement).dataset?.testid !== "conteneur") return style;
    return { ...style, paddingLeft: `${paddingX}px`, paddingRight: `${paddingX}px` } as CSSStyleDeclaration;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as unknown as { clientWidth?: number }).clientWidth;
});

const redimensionner = (l: number) =>
  act(() => {
    disponible = l;
    window.dispatchEvent(new Event("resize"));
  });

describe("useOverflowSplit", () => {
  it("répartit selon les largeurs mesurées : visibles dans l'ordre, débordants ensuite", () => {
    // 300 - 80 - 4 = 216 → 100 + 4 + 100 = 204 : 2 onglets
    render(<Harnais items={A(4)} secondaires={0} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2");
    expect(lire("debordants")).toBe("t3,t4");
    expect(lire("plus")).toBe("true");
  });

  it("tout tient, sans secondaire : pas de « Plus »", () => {
    disponible = 204;
    render(<Harnais items={A(2)} secondaires={0} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2");
    expect(lire("plus")).toBe("false");
  });

  it("gap par défaut 4 px", () => {
    disponible = 204; // 100 + 4 + 100
    render(<Harnais items={A(2)} secondaires={0} />);
    expect(lire("plus")).toBe("false");
    redimensionner(203);
    expect(lire("visibles")).toBe("t1");
  });

  it("le padding du conteneur est retiré de la largeur disponible", () => {
    disponible = 204;
    paddingX = 10; // clientWidth = 224, intérieur = 204
    render(<Harnais items={A(2)} secondaires={0} gap={4} />);
    expect(lire("plus")).toBe("false");
  });

  it("recalcul au redimensionnement de la fenêtre (sans ResizeObserver)", () => {
    render(<Harnais items={A(4)} secondaires={1} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2");
    redimensionner(1000);
    expect(lire("visibles")).toBe("t1,t2,t3,t4");
    expect(lire("plus")).toBe("true"); // secondaires
    redimensionner(50);
    expect(lire("visibles")).toBe("");
    expect(lire("debordants")).toBe("t1,t2,t3,t4");
  });

  it("recalcul au changement de liste", () => {
    const { rerender } = render(<Harnais items={A(2)} secondaires={0} gap={4} />);
    expect(lire("plus")).toBe("false");
    rerender(<Harnais items={A(5)} secondaires={0} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2");
    expect(lire("debordants")).toBe("t3,t4,t5");
  });

  it("recalcul quand la largeur des onglets change (ex. polices chargées)", () => {
    const { rerender } = render(<Harnais items={A(3, 60)} secondaires={0} gap={4} />);
    expect(lire("plus")).toBe("false"); // 60 × 3 + 8 = 188
    rerender(<Harnais items={A(3, 120)} secondaires={0} gap={4} />);
    redimensionner(300);
    expect(lire("visibles")).toBe("t1");
  });

  it("avec ResizeObserver : observe le conteneur et la rangée de mesure, recalcule à la notification", () => {
    const observes: Element[] = [];
    let rappel: (() => void) | null = null;
    const deconnecter = vi.fn();
    class FauxRO {
      constructor(cb: () => void) {
        rappel = cb;
      }
      observe(el: Element) {
        observes.push(el);
      }
      disconnect() {
        deconnecter();
      }
      unobserve() {}
    }
    vi.stubGlobal("ResizeObserver", FauxRO);
    const { unmount } = render(<Harnais items={A(4)} secondaires={0} gap={4} />);
    expect(observes).toContain(screen.getByTestId("conteneur"));
    expect(observes).toContain(screen.getByTestId("mesure"));

    disponible = 1000;
    act(() => rappel?.());
    expect(lire("visibles")).toBe("t1,t2,t3,t4");
    unmount();
    expect(deconnecter).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("recalcul au chargement des polices (document.fonts.ready)", async () => {
    let resoudre: () => void = () => {};
    const ready = new Promise<void>((r) => {
      resoudre = r;
    });
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready } });
    render(<Harnais items={A(4)} secondaires={0} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2");
    disponible = 1000; // pas d'événement resize : seule la promesse des polices déclenche la mesure
    await act(async () => {
      resoudre();
      await ready;
    });
    expect(lire("visibles")).toBe("t1,t2,t3,t4");
    delete (document as unknown as { fonts?: unknown }).fonts;
  });

  it("sans mesure exploitable (largeur nulle, barre masquée) : tout visible, « Plus » si secondaires", () => {
    disponible = 0;
    render(<Harnais items={A(3)} secondaires={2} gap={4} />);
    expect(lire("visibles")).toBe("t1,t2,t3");
    expect(lire("debordants")).toBe("");
    expect(lire("plus")).toBe("true");
  });

  it("onglet non mesuré (largeur 0) : repli « tout visible » plutôt qu'une répartition fausse", () => {
    render(<Harnais items={[{ id: "a", w: 100 }, { id: "b", w: 0 }]} secondaires={0} gap={4} />);
    expect(lire("visibles")).toBe("a,b");
    expect(lire("plus")).toBe("false");
  });
});
