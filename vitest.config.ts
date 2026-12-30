import { defineConfig } from "vitest/config";

// Fix the time zone so the DST tests mean the same thing on every machine:
// New York springs forward on 2027-03-14 and falls back on 2027-11-07.
process.env.TZ = "America/New_York";

export default defineConfig({
  test: {
    environment: "happy-dom",
    env: { TZ: "America/New_York" },
  },
});
