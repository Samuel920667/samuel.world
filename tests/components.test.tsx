import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Header from "@/components/Header";
import Note from "@/components/Note";
import ChatModal, { anchorPosition } from "@/components/ChatModal";
import SmokeCloud from "@/components/SmokeCloud";
import Sound from "@/components/Sound";
import type { Message } from "@/lib/types";

describe("Header", () => {
  it("shows both social links as icons with accessible names and no visible labels", () => {
    render(<Header />);
    const nav = screen.getByRole("navigation", { name: /social media/i });
    const linkedin = within(nav).getByRole("link", { name: /linkedin/i });
    const instagram = within(nav).getByRole("link", { name: /instagram/i });
    expect(linkedin.textContent).toBe("");
    expect(instagram.textContent).toBe("");
    expect(linkedin.querySelector("svg")).not.toBeNull();
    expect(instagram).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});

describe("Note", () => {
  it("See more / See less toggles the full note", async () => {
    render(<Note />);
    const btn = screen.getByRole("button", { name: "See more" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    const body = document.getElementById(btn.getAttribute("aria-controls")!);
    expect(body).not.toBeNull();
    expect(body!.textContent).toContain("I own the world, by faith.");
    expect(body!.textContent).toContain("everyone who became part of my 2026 story");
    await userEvent.click(btn);
    expect(screen.getByRole("button", { name: "See less" })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "See less" }));
    expect(screen.getByRole("button", { name: "See more" })).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the verse", () => {
    render(<Note />);
    expect(screen.getByText(/You crown the year with Your goodness/)).toBeInTheDocument();
    expect(screen.getByText(/Psalm 65:11/)).toBeInTheDocument();
  });
});

const msg = (over: Partial<Message> = {}): Message => ({
  id: "m1",
  name: "Ada",
  message: "Happy birthday!",
  memorable: "His laugh fills a room.",
  imageUrl: null,
  thumbUrl: null,
  lat: 0,
  lng: 0,
  createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
  reactions: { "❤️": 3 },
  mine: ["❤️"],
  ...over,
});

describe("Sound", () => {
  it("starts the music on the first tap anywhere, and stays muted once the visitor mutes it", async () => {
    // Like a real browser: playing is blocked until the visitor has interacted with the page.
    let interacted = false;
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() =>
      interacted ? Promise.resolve() : Promise.reject(new DOMException("blocked", "NotAllowedError"))
    );
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    render(<Sound />);
    const speaker = screen.getByRole("button", { name: "Unmute the music" });
    expect(speaker).toHaveAttribute("aria-pressed", "false");

    // a tap somewhere on the page (e.g. Begin) starts it
    interacted = true;
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(await screen.findByRole("button", { name: "Mute the music" })).toHaveAttribute("aria-pressed", "true");

    // muting with the speaker works, and later taps don't restart it
    await userEvent.click(screen.getByRole("button", { name: "Mute the music" }));
    expect(screen.getByRole("button", { name: "Unmute the music" })).toHaveAttribute("aria-pressed", "false");
    const callsAfterMute = play.mock.calls.length;
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(play.mock.calls.length).toBe(callsAfterMute);
    expect(screen.getByRole("button", { name: "Unmute the music" })).toBeInTheDocument();

    vi.restoreAllMocks();
  });
});

describe("SmokeCloud", () => {
  it("shows the message, announces it, and clears itself after it drifts away", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<SmokeCloud onDone={onDone} />);
    expect(screen.getByRole("status")).toHaveTextContent("Spot yourself on Sammy’s globe…*giggles*");
    vi.advanceTimersByTime(4000);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(700);
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("ChatModal", () => {
  it("opens with the message, reactions and position, and closes", async () => {
    const onClose = vi.fn();
    const onReact = vi.fn();
    const { rerender } = render(
      <ChatModal message={msg()} anchor={null} position={{ index: 0, total: 2 }} onClose={onClose} onStep={vi.fn()} onReact={onReact} />
    );
    const dialog = document.querySelector("dialog")!;
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText("Happy birthday!")).toBeInTheDocument();
    expect(screen.getByText("2h")).toBeInTheDocument();
    expect(screen.getByText(/His laugh fills a room/)).toBeInTheDocument();
    expect(screen.getByText("1/2")).toBeInTheDocument();

    const heart = screen.getByRole("button", { name: /remove ❤️, 3/i });
    expect(heart).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /react with 🎉/i }));
    expect(onReact).toHaveBeenCalledWith("m1", "🎉");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();

    rerender(<ChatModal message={null} anchor={null} position={{ index: 0, total: 0 }} onClose={onClose} onStep={vi.fn()} onReact={onReact} />);
    expect(dialog).not.toHaveAttribute("open");
  });

  it("steps with the arrows and arrow keys", async () => {
    const onStep = vi.fn();
    render(<ChatModal message={msg()} anchor={null} position={{ index: 0, total: 3 }} onClose={vi.fn()} onStep={onStep} onReact={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Next message" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous message" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(onStep.mock.calls).toEqual([[1], [-1], [1]]);
  });

  it("anchors beside the avatar without leaving the viewport", () => {
    const rect = (x: number, y: number) => ({ left: x, right: x + 40, top: y, bottom: y + 40, width: 40, height: 40 }) as DOMRect;
    expect(anchorPosition(rect(100, 300), 1440, 900)).toEqual({ left: 158, top: 130 });
    const nearRight = anchorPosition(rect(1380, 300), 1440, 900);
    expect(nearRight.left).toBe(1380 - 18 - 380);
    const nearTop = anchorPosition(rect(100, 0), 1440, 900);
    expect(nearTop.top).toBe(16);
  });
});
