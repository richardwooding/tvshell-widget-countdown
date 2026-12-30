import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import manifest from "../tvshell-widget.json";
import widget from "../src/index";

type Cb<T> = (v: T) => void;

/** A minimal stand-in for the shell's WidgetContext. */
function fakeCtx(settings: Record<string, unknown>, size = { w: 6, h: 3, width: 330, height: 150 }) {
  const subs = { settings: new Set<Cb<Record<string, unknown>>>(), visibility: new Set<Cb<boolean>>() };
  const on = <T,>(set: Set<Cb<T>>) => (cb: Cb<T>) => {
    set.add(cb);
    return () => set.delete(cb);
  };
  const noop = () => () => {};
  const ctx = {
    id: "io.github.richardwooding.countdown",
    settings,
    theme: { accent: "#4f9dff" },
    size,
    interactive: false,
    onSettings: on(subs.settings),
    onVisibility: on(subs.visibility),
    onSize: noop,
    onFocus: noop,
    onEnter: noop,
    onExit: noop,
    onKey: noop,
    exit() {},
    fetch: () => Promise.reject(new Error("no network")),
    asset: (p: string) => p,
  };
  return {
    ctx,
    subs,
    setSettings(s: Record<string, unknown>) {
      ctx.settings = s;
      subs.settings.forEach((cb) => cb(s));
    },
    setVisible(v: boolean) {
      subs.visibility.forEach((cb) => cb(v));
    },
  };
}

async function mount(settings: Record<string, unknown>, size?: Parameters<typeof fakeCtx>[1]) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const f = fakeCtx(settings, size);
  const cleanup = (await widget.mount(root, f.ctx as never)) as () => void;
  return { root, cleanup, ...f };
}

const text = (root: HTMLElement, sel: string) => root.querySelector(sel)?.textContent ?? null;

describe("mount", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 30 Dec 2026, 19:00:30 New York time.
    vi.setSystemTime(new Date(2026, 11, 30, 19, 0, 30));
  });
  afterEach(() => vi.useRealTimers());

  it("renders the default countdown with no settings at all", async () => {
    const { root, cleanup } = await mount({});
    expect(text(root, ".title")).toBe("New Year");
    expect(text(root, ".value")).toBe("1");
    expect(text(root, ".unit")).toBe("day");
    expect(text(root, ".sub")).toBe("and 5 hours");
    expect(text(root, ".date")).toContain("2027");
    cleanup();
  });

  it("renders full mode as three labelled blocks", async () => {
    const { root, cleanup } = await mount({ mode: "full", target: "2027-01-01T00:20" });
    const nums = [...root.querySelectorAll(".block .num")].map((e) => e.textContent);
    const lbls = [...root.querySelectorAll(".block .lbl")].map((e) => e.textContent);
    expect(nums).toEqual(["1", "5", "20"]);
    expect(lbls).toEqual(["day", "hours", "mins"]);
    cleanup();
  });

  it("hides the date when showDate is false and omits an empty title", async () => {
    const { root, cleanup } = await mount({ showDate: false, title: "  " });
    expect(root.querySelector(".date")).toBeNull();
    expect(root.querySelector(".title")).toBeNull();
    cleanup();
  });

  it("shows Today! with the accent on the target day", async () => {
    const { root, cleanup } = await mount({ title: "Party", target: "2026-12-30T18:00" });
    expect(text(root, ".today")).toBe("Today!");
    expect(root.querySelector(".cd")!.classList.contains("celebrate")).toBe(true);
    cleanup();
  });

  it("shows days ago after the target day", async () => {
    const { root, cleanup } = await mount({ title: "Moved in", target: "2026-12-01" });
    expect(text(root, ".value")).toBe("29");
    expect(text(root, ".unit")).toBe("days ago");
    cleanup();
  });

  it("asks for a date when the target is invalid", async () => {
    const { root, cleanup } = await mount({ target: "2027-02-30" });
    expect(text(root, ".msg")).toBe("Set a date in the editor");
    expect(root.querySelector(".value")).toBeNull();
    cleanup();
  });

  it("treats user text as text, never HTML", async () => {
    const { root, cleanup } = await mount({ title: "<img src=x onerror=alert(1)>" });
    expect(root.querySelector("img")).toBeNull();
    expect(text(root, ".title")).toBe("<img src=x onerror=alert(1)>");
    cleanup();
  });

  it("re-renders when settings change", async () => {
    const { root, cleanup, setSettings } = await mount({});
    setSettings({ title: "Holiday", target: "2027-01-10" });
    expect(text(root, ".title")).toBe("Holiday");
    expect(text(root, ".value")).toBe("10");
    cleanup();
  });

  it("ticks on the minute boundary and stops while hidden", async () => {
    const { root, cleanup, setVisible } = await mount({ target: "2026-12-30T21:00" });
    expect(text(root, ".value")).toBe("2");
    expect(text(root, ".unit")).toBe("hours");
    // Mounted at 19:00:30; the first tick is at 19:01:00, not a minute after mount.
    vi.advanceTimersByTime(29_000);
    expect(text(root, ".sub")).toBeNull();
    vi.advanceTimersByTime(1_100);
    expect(text(root, ".value")).toBe("1");
    expect(text(root, ".sub")).toBe("and 59 minutes");

    setVisible(false);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10 * 60_000);
    expect(text(root, ".sub")).toBe("and 59 minutes");
    setVisible(true);
    expect(text(root, ".sub")).toBe("and 49 minutes");
    expect(vi.getTimerCount()).toBe(1);

    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  for (const size of manifest.sizes) {
    it(`renders content at ${size.w}×${size.h}`, async () => {
      const px = { w: size.w, h: size.h, width: size.w * 55, height: size.h * 55 };
      for (const mode of ["days", "full"]) {
        const { root, cleanup } = await mount({ mode }, px);
        expect(root.querySelector("style")!.textContent).toContain("cqh");
        expect(root.textContent).toContain("New Year");
        expect(root.querySelector(mode === "full" ? ".blocks" : ".value")).not.toBeNull();
        cleanup();
      }
    });
  }
});

describe("manifest", () => {
  it("has the agreed shape", () => {
    expect(manifest.id).toBe("io.github.richardwooding.countdown");
    expect(manifest.sizes[0]).toEqual({ w: 6, h: 3 });
    expect(manifest.interactive).toBe(false);
    expect(manifest.permissions).toEqual({});
    expect(manifest.settings.properties.target.format).toBe("date-time");
    expect(manifest.settings.required).toContain("target");
  });
});
