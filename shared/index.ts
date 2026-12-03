// Types shared by the client and the game server.

/** Local campus coordinates in metres: x = east, y = north, origin at the campus centre. */
export type Vec2 = [number, number];

export type BuildingKind = "academic" | "residence" | "athletic" | "service" | "other";

export interface Building {
  id: string;
  name: string | null;
  kind: BuildingKind;
  /** Height of the walls in metres. */
  height: number;
  /** Outer ring, counter-clockwise, first point not repeated. */
  footprint: Vec2[];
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
