import { defineWidget } from "@richardwooding/tvshell-widget-sdk";
import {
  countdown,
  daysText,
  formatTarget,
  msToNextMinute,
  parseTarget,
  readSettings,
  type Countdown,
  type Settings,
} from "./countdown";

// Static styles only; every piece of user text goes in through textContent.
// Sizes use container units: the frame's body is a size container.
const CSS = `
.cd{box-sizing:border-box;height:100%;width:100%;padding:var(--tv-gap);display:flex;flex-direction:column;
  justify-content:center;gap:min(3cqh,2cqw);color:var(--tv-text);font-family:var(--tv-font);overflow:hidden}
.cd *{box-sizing:border-box}
.cd .line{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.cd .title{font-size:min(13cqh,9cqw);color:var(--tv-muted);line-height:1.2}
.cd .main{display:flex;align-items:baseline;gap:.25em;line-height:1;min-width:0}
.cd .value{font-size:min(36cqh,20cqw);font-weight:300;font-variant-numeric:tabular-nums;flex:none}
.cd .unit{font-size:min(16cqh,9.5cqw);font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.cd .sub{font-size:min(13cqh,9cqw);color:var(--tv-muted);line-height:1.2}
.cd .date{font-size:min(11.5cqh,7.5cqw);color:var(--tv-muted);line-height:1.2}
.cd .msg{font-size:min(13cqh,8.5cqw);line-height:1.25;white-space:normal}
.cd .blocks{display:flex;gap:min(3cqh,2.5cqw)}
.cd .block{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;
  padding:min(2.5cqh,2cqw) 0;border-radius:min(4cqh,3cqw);background:rgb(255 255 255 / 8%)}
.cd .block .num{font-size:min(30cqh,13cqw);font-weight:300;line-height:1;font-variant-numeric:tabular-nums}
.cd .block .lbl{font-size:min(10cqh,6.5cqw);color:var(--tv-muted);line-height:1.3;text-transform:uppercase;letter-spacing:.04em}
.cd .today{font-size:min(38cqh,22cqw);font-weight:500;line-height:1;color:var(--tv-accent);
  text-shadow:0 0 .35em color-mix(in srgb,var(--tv-accent) 55%,transparent)}
.cd.celebrate .title{color:var(--tv-text)}
.cd.celebrate::after{content:"";display:block;height:min(1.6cqh,1.2cqw);width:30%;border-radius:999px;
  background:linear-gradient(90deg,var(--tv-accent),transparent)}
`;

function el(tag: string, className: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Build the widget's content for one moment. Exported for tests. */
export function renderInto(box: HTMLElement, s: Settings, now: Date): Countdown {
  const target = parseTarget(s.target);
  const c = countdown(now, target);
  box.className = "cd";
  const kids: HTMLElement[] = [];
  if (s.title.trim()) kids.push(el("div", "line title", s.title.trim()));

  if (c.kind === "invalid" || !target) {
    kids.push(el("div", "msg", "Set a date in the editor"));
    box.replaceChildren(...kids);
    return c;
  }

  if (c.kind === "today") {
    box.classList.add("celebrate");
    kids.push(el("div", "line today", "Today!"));
  } else if (c.kind === "future" && s.mode === "full") {
    const blocks = el("div", "blocks");
    const parts: [number, string, string][] = [
      [c.days, "day", "days"],
      [c.hours, "hour", "hours"],
      [c.minutes, "min", "mins"],
    ];
    for (const [n, one, many] of parts) {
      const b = el("div", "block");
      b.append(el("div", "num", String(n)), el("div", "lbl", n === 1 ? one : many));
      blocks.append(b);
    }
    kids.push(blocks);
  } else {
    const t = daysText(c)!;
    const main = el("div", "main");
    main.append(el("span", "value", t.value), el("span", "unit", t.unit));
    kids.push(main);
    if (t.sub) kids.push(el("div", "line sub", t.sub));
  }

  if (s.showDate) kids.push(el("div", "line date", formatTarget(target)));
  box.replaceChildren(...kids);
  return c;
}

export default defineWidget({
  mount(root, ctx) {
    const style = document.createElement("style");
    style.textContent = CSS;
    const box = document.createElement("div");
    root.replaceChildren(style, box);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let visible = true;

    const render = () => {
      try {
        renderInto(box, readSettings(ctx.settings), new Date());
      } catch {
        box.className = "cd";
        box.replaceChildren(el("div", "msg", "Couldn't show the countdown"));
      }
    };

    // Re-render on each minute boundary; stop entirely while hidden.
    const stop = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };
    const schedule = () => {
      stop();
      if (!visible) return;
      timer = setTimeout(() => {
        render();
        schedule();
      }, msToNextMinute(Date.now()));
    };

    render();
    schedule();
    const offs = [
      ctx.onSettings(() => render()),
      ctx.onVisibility((v) => {
        visible = v;
        if (v) render();
        schedule();
      }),
    ];
    return () => {
      stop();
      offs.forEach((off) => off());
    };
  },
});
