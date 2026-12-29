// Browser side of the 4-byte-aligned zero-copy binary grade cache used by dev:test.
import type { CampusGrade } from "./terrainCache";

const RAW_CTORS = {
  Float32Array,
  Uint32Array,
  Int32Array,
  Uint16Array,
  Uint8Array,
} as const;

interface RawSliceRef {
  $raw: keyof typeof RAW_CTORS;
  o: number;
  n: number;
}

export async function fetchDevGrade(url: string): Promise<CampusGrade | undefined> {
  const res = await fetch(url);
  if (!res.ok) return undefined;
  const buf = await res.arrayBuffer();
  const hlen = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen)));
  const base = 4 + hlen;
  const read = (ref: RawSliceRef | null | undefined) => {
    if (!ref?.$raw) return ref ?? null;
    const Ctor = RAW_CTORS[ref.$raw];
    return new Ctor(buf, base + ref.o, ref.n);
  };
  const t = header.terrain;
  for (const key of ["heights", "walkway", "cells", "samples", "designed", "waterBedMask"]) {
    t[key] = read(t[key]);
  }
  return {
    terrain: t,
    lotHeights: new Map<string, number>(header.lotHeights),
    lakeHeights: new Map<string, number>(header.lakeHeights),
    preCarveHeights: (read(header.preCarveHeights) as Float32Array | null) ?? undefined,
  };
}
