import "@testing-library/jest-dom/vitest";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import LivePage from "../LivePage";
import { fetchLiveStatus } from "../../api/live";

vi.mock("../../api/live", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/live")>();
  return {
    ...actual,
    fetchLiveStatus: vi.fn(),
  };
});

class MockEventSource {
  static instances: MockEventSource[] = [];

  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;

  private listeners = new Map<string, Set<EventListener>>();
  readonly url: string;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)?.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  close() {
    this.closed = true;
  }

  emitOpen() {
    this.onopen?.(new Event("open"));
  }

  emitError() {
    this.onerror?.(new Event("error"));
  }

  emitLiveStatus(payload: unknown) {
    const event = { data: JSON.stringify(payload) } as MessageEvent<string>;
    this.listeners.get("live_status")?.forEach((listener) => listener(event as unknown as Event));
  }

  emitMessage(payload: unknown) {
    const event = { data: JSON.stringify(payload) } as MessageEvent<string>;
    this.onmessage?.(event);
  }
}

const mockFetchLiveStatus = vi.mocked(fetchLiveStatus);
const CHAINE_URL = "https://www.youtube.com/@rchc-tournoi";

beforeEach(() => {
  mockFetchLiveStatus.mockReset();
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource as unknown as typeof EventSource);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("LivePage", () => {
  it("affiche le badge LIVE et l'iframe live au bootstrap quand un live est actif", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: true,
      liveEmbedUrl: "https://www.youtube.com/embed/live-id",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    expect(await screen.findByTestId("live-badge")).toBeInTheDocument();
    const iframe = (await screen.findByTestId("live-iframe")) as HTMLIFrameElement;
    expect(iframe.src).toContain("live-id");
  });

  it("n'affiche pas d'iframe live quand aucun live n'est actif", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/at3v7WepbDg",
    });

    render(<LivePage />);

    await screen.findByTestId("youtube-channel-link");
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
  });

  it("applique un fallback silencieux quand /live/status est en erreur", async () => {
    mockFetchLiveStatus.mockRejectedValue(new Error("Network error"));

    render(<LivePage />);

    await waitFor(() => expect(mockFetchLiveStatus).toHaveBeenCalled());
    await screen.findByTestId("reel-iframe");
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
    expect(screen.queryByTestId("live-error")).not.toBeInTheDocument();
    // R4 : sans statut, aucune chaîne connue → lien YouTube masqué.
    expect(screen.queryByTestId("youtube-channel-link")).not.toBeInTheDocument();
  });

  it("applique un fallback silencieux quand sourceState=quota_exceeded", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      mode: "fallback",
      sourceState: "quota_exceeded",
      fallbackEmbedUrl: "https://www.youtube.com/embed/quota-fallback-id",
    });

    render(<LivePage />);

    await screen.findByTestId("youtube-channel-link");
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
    expect(screen.queryByTestId("live-error")).not.toBeInTheDocument();
  });

  it("bascule fallback -> live sur event SSE enveloppe", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    await screen.findByTestId("youtube-channel-link");
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();

    const stream = MockEventSource.instances[0];
    await act(async () => {
      stream.emitLiveStatus({
        type: "live_status",
        status: {
          isLive: true,
          liveEmbedUrl: "https://www.youtube.com/embed/live-id",
          fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
        },
      });
    });

    await waitFor(() => expect(screen.getByTestId("live-badge")).toBeInTheDocument());
    const liveIframe = screen.getByTestId("live-iframe") as HTMLIFrameElement;
    expect(liveIframe.src).toContain("live-id");
  });

  it("bascule live -> fallback sur event SSE direct", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: true,
      liveEmbedUrl: "https://www.youtube.com/embed/live-id",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    const liveIframe = (await screen.findByTestId("live-iframe")) as HTMLIFrameElement;
    expect(liveIframe.src).toContain("live-id");

    const stream = MockEventSource.instances[0];
    await act(async () => {
      stream.emitMessage({
        isLive: false,
        fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
      });
    });

    await waitFor(() => expect(screen.queryByTestId("live-badge")).not.toBeInTheDocument());
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
  });

  it("active le polling apres erreur SSE puis le stoppe a la reconnexion", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");
    vi.useFakeTimers();

    const firstStream = MockEventSource.instances[0];
    await act(async () => {
      firstStream.emitError();
    });

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(mockFetchLiveStatus).toHaveBeenCalledTimes(2);

    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });

    expect(MockEventSource.instances).toHaveLength(2);
    const secondStream = MockEventSource.instances[1];
    secondStream.emitOpen();

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    expect(mockFetchLiveStatus).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("ignore un payload SSE invalide sans casser l'affichage courant", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    const stream = MockEventSource.instances[0];
    await screen.findByTestId("youtube-channel-link");
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();

    await act(async () => {
      stream.emitMessage("{not-json");
    });

    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
    expect(screen.queryByTestId("live-error")).not.toBeInTheDocument();
  });

  it("accepte aussi un payload direct sur l'event live_status", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");

    const stream = MockEventSource.instances[0];
    await act(async () => {
      stream.emitLiveStatus({
        isLive: true,
        liveEmbedUrl: "https://www.youtube.com/embed/live-id",
        fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
      });
    });

    await waitFor(() => expect(screen.getByTestId("live-badge")).toBeInTheDocument());
  });

  it("bascule live -> fallback via event live_status", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: true,
      mode: "live",
      liveVideoId: "live-id",
      liveEmbedUrl: "https://www.youtube.com/embed/live-id",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("live-badge");

    const stream = MockEventSource.instances[0];
    await act(async () => {
      stream.emitLiveStatus({
        type: "live_status",
        status: {
          isLive: false,
          mode: "fallback",
          sourceState: "ok",
          fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
        },
      });
    });

    await waitFor(() => expect(screen.queryByTestId("live-badge")).not.toBeInTheDocument());
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
  });

  it("affiche le bloc reel avec l'iframe pointant vers le bon embed Facebook", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/at3v7WepbDg",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");

    const reelIframe = screen.getByTestId("reel-iframe") as HTMLIFrameElement;
    expect(reelIframe).toBeInTheDocument();
    expect(reelIframe.getAttribute("src")).toContain("1291499379546221");
    expect(reelIframe.getAttribute("src")).toContain("autoplay=true");
  });

  it("affiche le lien 'Voir sur Facebook' pointant vers le reel", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/at3v7WepbDg",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");

    const reelLink = screen.getByTestId("reel-link") as HTMLAnchorElement;
    expect(reelLink).toBeInTheDocument();
    expect(reelLink.href).toBe("https://www.facebook.com/reel/1291499379546221");
    expect(reelLink).toHaveAttribute("target", "_blank");
    expect(reelLink).toHaveAttribute("rel", "noreferrer");
  });

  it("affiche un live force comme un live normal", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: true,
      mode: "live",
      liveVideoId: "forced-live-id",
      liveEmbedUrl: "https://www.youtube.com/embed/forced-live-id",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
      sourceState: "ok",
    });

    render(<LivePage />);

    expect(await screen.findByTestId("live-badge")).toBeInTheDocument();
    const iframe = (await screen.findByTestId("live-iframe")) as HTMLIFrameElement;
    expect(iframe.src).toContain("forced-live-id");
  });

  it("reconnecte le stream apres timeout et garde une seule connexion active", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      channelUrl: CHAINE_URL,
      isLive: false,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");
    vi.useFakeTimers();

    const firstStream = MockEventSource.instances[0];
    await act(async () => {
      firstStream.emitError();
      vi.advanceTimersByTime(5_000);
    });

    expect(MockEventSource.instances).toHaveLength(2);
    expect(firstStream.closed).toBe(true);
    const activeStreams = MockEventSource.instances.filter((instance) => !instance.closed);
    expect(activeStreams).toHaveLength(1);
  });
});

// Spec ux-etats-vides-et-microcopie — R3 (carte Diffusion vide masquée), R4 (chaîne YouTube configurée).
describe("LivePage — états vides et chaîne YouTube", () => {
  it("R4 : le lien YouTube vient de channelUrl, avec le @handle comme libellé", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: false,
      channelUrl: "https://www.youtube.com/@rchc-officiel",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    const lien = (await screen.findByTestId("youtube-channel-link")) as HTMLAnchorElement;
    expect(lien.href).toBe("https://www.youtube.com/@rchc-officiel");
    expect(lien).toHaveTextContent("@rchc-officiel");
    expect(lien).toHaveAttribute("target", "_blank");
  });

  it("R4 : une URL /channel/… donne le libellé générique", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: false,
      channelUrl: "https://www.youtube.com/channel/UC123",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    const lien = await screen.findByTestId("youtube-channel-link");
    expect(lien).toHaveTextContent("Chaîne YouTube du tournoi");
  });

  it.each([
    ["null", null],
    ["absent", undefined],
    ["vide", "  "],
    ["hors YouTube", "https://evil.example.com/@rchc"],
  ])("R4 : channelUrl %s → lien YouTube masqué", async (_cas, channelUrl) => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: false,
      channelUrl,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    await waitFor(() => expect(mockFetchLiveStatus).toHaveBeenCalled());
    await screen.findByTestId("reel-iframe");
    expect(screen.queryByTestId("youtube-channel-link")).not.toBeInTheDocument();
  });

  it("R4 : aucune trace du handle personnel codé en dur", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: false,
      channelUrl: null,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    const { container } = render(<LivePage />);
    await waitFor(() => expect(mockFetchLiveStatus).toHaveBeenCalled());

    expect(container.innerHTML).not.toContain("titouankerogues");
  });

  it("R3 : hors direct, pas de carte « Diffusion »", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: false,
      channelUrl: CHAINE_URL,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");

    expect(screen.queryByRole("heading", { name: "Diffusion" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("live-iframe")).not.toBeInTheDocument();
  });

  it("R3 : en direct, la carte « Diffusion » apparaît avec l'iframe", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: true,
      channelUrl: CHAINE_URL,
      liveEmbedUrl: "https://www.youtube.com/embed/live-id",
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);

    expect(await screen.findByRole("heading", { name: "Diffusion" })).toBeInTheDocument();
    expect(screen.getByTestId("live-iframe")).toBeInTheDocument();
  });

  it("R3 : isLive sans liveEmbedUrl → pas de carte « Diffusion »", async () => {
    mockFetchLiveStatus.mockResolvedValue({
      isLive: true,
      channelUrl: CHAINE_URL,
      fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
    });

    render(<LivePage />);
    await screen.findByTestId("youtube-channel-link");

    expect(screen.queryByRole("heading", { name: "Diffusion" })).not.toBeInTheDocument();
  });
});
