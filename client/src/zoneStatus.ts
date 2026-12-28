import readme from "../../README.md?raw";
import type { ZoneStatus } from "./zones";

/**
 * Verification progress, read from the project so it never needs updating by hand:
 * verified areas are ticked in README.md, and areas in work have an aNNSite.ts but no tick yet.
 * Loaded only by the test server.
 */
const started = Object.keys(import.meta.glob("./a*Site.ts")).map(file => file.slice(2, 5).toUpperCase());
const ticked = [...readme.matchAll(/^- \[x\] \*\*(A\d\d)/gim)].map(row => row[1]);

export const zoneStatus = new Map<string, ZoneStatus>([
  ...started.map(id => [id, "active"] as const),
  ...ticked.map(id => [id, "done"] as const),
]);
