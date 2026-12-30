# tvshell countdown widget

Days until a date you pick, for the [tvshell](https://github.com/richardwooding/tvshell)
TV home screen. Once the date has passed it shows **Today!** for the rest of
that day, then how many days ago it was.

- **Days** mode: "12 days", plus "and 5 hours" when it is under 30 days away.
  On the last day it counts hours, then minutes.
- **Full** mode: days, hours and minutes in three labelled blocks.

It updates on each minute boundary and stops while the home screen is
hidden. Days are counted in calendar days on the TV's local clock, so a day
that includes a daylight-saving change still counts as one day.

## Install

On the TV's admin page (`http://tvshell.local/admin/`), go to **Widgets** and
install:

```
richardwooding/tvshell-widget-countdown
```

Add `@v0.1.0` to pin a version. Then add it to the layout; sizes are 6×3
(default), 4×3, 8×4 and 6×6.

## Settings

| Setting | Default | |
| --- | --- | --- |
| Title | `New Year` | Shown above the countdown. Leave empty to hide it. |
| Date and time | `2027-01-01T00:00` | Local time on the TV. A date on its own (`2027-01-01`) means midnight. |
| Show | `days` | `days` or `full` (see above). |
| Show the date | on | Shows the target date in a smaller line. |

If the date can't be read, the widget says "Set a date in the editor".

## Privacy

The widget makes no network requests at all (`permissions` is empty). It
reads only its own settings and the TV's clock.

## Develop

`npm install`, then:

- `npm test` runs the unit and rendering tests (fixed clocks, New York time
  zone for the DST cases);
- `npm run pack` builds `widget.zip` and its checksum;
- `preview/index.html` mounts the built widget at every size: run
  `npm run build`, serve the repo root (for example
  `python3 -m http.server`), and open `/preview/`.

Releases are published by pushing a tag that matches `version` in
`tvshell-widget.json` (for example `v0.1.0`).

This repo started from
[tvshell-widget-template](https://github.com/richardwooding/tvshell-widget-template);
see [docs/widgets.md](https://github.com/richardwooding/tvshell/blob/main/docs/widgets.md)
for the manifest reference and the sandbox rules.

MIT licence.
