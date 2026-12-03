// Types shared by the client and the game server.

/** Local campus coordinates in metres: x = east, y = north, origin at the campus centre. */
export type Vec2 = [number, number];

export type BuildingKind = "academic" | "residence" | "athletic" | "service" | "other";

export type RoofShape =
  | "flat"
  | "gabled"
  | "hipped"
  | "pyramidal"
  | "skillion"
  | "dome"
  | "round";

export interface BuildingStyle {
  /** OSM building:material (normalized lowercase, e.g. "brick", "concrete", "glass"). */
  material?: string;
  /** Wall color as a CSS color / hex string (from OSM building:colour or overrides). */
  colour?: string;
  /** Roof shape from OSM roof:shape. */
  roofShape?: RoofShape;
  /** Roof height in metres (when distinct from flat roof). */
  roofHeight?: number;
  /** Roof color as a CSS color / hex string. */
  roofColour?: string;
}

export interface BuildingPart extends BuildingStyle {
  /** Outer ring, counter-clockwise, first point not repeated. */
  footprint: Vec2[];
  /** Courtyard / cutout rings, clockwise, first point not repeated. */
  holes?: Vec2[][];
  /** Top elevation above ground in metres. */
  height: number;
  /** Bottom elevation above ground in metres (e.g. >0 for skybridges or cantilevers). */
  minHeight?: number;
  /** Floor count if known. */
  levels?: number;
}

export interface Building extends BuildingStyle {
  id: string;
  name: string | null;
  kind: BuildingKind;
  /** Overall top height of the building in metres. */
  height: number;
  /** Bottom elevation above ground in metres (>0 for standalone skybridges/overpasses). */
  minHeight?: number;
  /** Floor count if known. */
  levels?: number;
  /** Outer ring, counter-clockwise, first point not repeated. */
  footprint: Vec2[];
  /** Courtyard / cutout rings, clockwise, first point not repeated. */
  holes?: Vec2[][];
  /**
   * Optional multi-massing breakdown (from OSM building:part or overrides).
   * When present and non-empty, 3D rendering extrudes these parts instead of a single flat prism.
   */
  parts?: BuildingPart[];
}

export interface Path {
  kind: "footway" | "road";
  points: Vec2[];
}

export interface WorldData {
  origin: { lat: number; lon: number };
  buildings: Building[];
  paths: Path[];
}

/** What a player broadcasts each network tick. x/z are Three.js world coords (z = -north). */
export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type ClientMessage =
  | { type: "hello"; name: string }
  | { type: "move"; x: number; y: number; z: number; yaw: number };

export type ServerMessage =
  | { type: "welcome"; id: string; players: PlayerState[] }
  | { type: "join"; player: PlayerState }
  | { type: "leave"; id: string }
  | { type: "state"; players: PlayerState[] };

export const TICK_RATE_HZ = 15;
