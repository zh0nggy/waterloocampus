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

export type PathKind =
  | "road"
  | "arterial"
  | "service"
  | "footway"
  | "sidewalk"
  | "crossing"
  | "cycleway";

/** Slabs, pavers, planks and herringbone brick are the unit paving of the campus walks. They count as concrete for grading. */
export type PathSurface = "concrete" | "asphalt" | "gravel" | "dirt" | "slabs" | "pavers" | "planks" | "herringbone" | "setts" | "tarmac" | "flags";

export interface Path {
  kind: PathKind;
  /** Full paved width in metres when the surveyed approach differs from the default. */
  width?: number;
  /** Low-speed service lane also used to connect pedestrian approaches. */
  sharedWalk?: boolean;
  points: Vec2[];
  /** Optional street name (e.g. "University Avenue West", "Seagram Drive"). */
  name?: string;
  /** Optional verified trail/walkway surface (used for gravel/dirt/asphalt park trails). */
  surface?: PathSurface;
  /** True when the path segment crosses water/terrain on a bridge structure. */
  bridge?: boolean;
  /** The main trail at its junctions. Side paths end at its edge instead of running across it. */
  through?: boolean;
  /** Crosses a paved court, so it guides walkers without a strip of its own. */
  court?: boolean;
  /** Which way the map border runs where it cuts off the first and the last point. */
  cut?: [first?: "north" | "east", last?: "north" | "east"];
}

export interface ParkingLot {
  id: string;
  /** Outer ring, counter-clockwise, first point not repeated. */
  footprint: Vec2[];
  /** Optional interior curbed islands (clockwise rings). */
  holes?: Vec2[][];
  /** The outline already meets its drives and walks. Keep it exactly as given. */
  surveyed?: boolean;
  /** True when the outline widens a street carriageway rather than forming a parking lot. */
  road?: boolean;
}

export interface Entrance {
  /** Local campus coords [east, north] in metres. */
  pos: Vec2;
  /** OSM entrance value ("main", "yes", "staircase", etc.). */
  kind: string;
}

export interface WaterBody {
  id: string;
  name?: string;
  /** Outer ring, counter-clockwise, first point not repeated. */
  footprint: Vec2[];
  /** Island cutouts, clockwise, first point not repeated. */
  holes?: Vec2[][];
}

export type WaterwayKind = "river" | "stream" | "canal";

export interface Waterway {
  kind: WaterwayKind;
  points: Vec2[];
  name?: string;
  /** True when passing through a culvert/tunnel under a road. */
  tunnel?: boolean;
}

export type RailwayKind = "rail" | "light_rail";

export interface Railway {
  kind: RailwayKind;
  points: Vec2[];
  name?: string;
  bridge?: boolean;
}

export interface TerrainMeta {
  version: number;
  source?: string;
  /** URL of the row-major (south-to-north, west-to-east) little-endian Uint16 heightmap binary. */
  url: string;
  cols: number;
  rows: number;
  /** Local campus bounds in metres (x = east, y = north). */
  minE: number;
  maxE: number;
  minN: number;
  maxN: number;
  /** Relative elevation range in metres (0 = elevation at campus origin). */
  minY: number;
  maxY: number;
  /** Constant feathered elevation along the outer boundary (for horizon skirt). */
  borderY: number;
  /** Real elevation above sea level (metres ASL) at campus origin. */
  baseElevationM: number;
}

export interface WorldData {
  origin: { lat: number; lon: number };
  buildings: Building[];
  paths: Path[];
  parking?: ParkingLot[];
  /** Interior parking-lot lanes preserved for map rendering when site modules omit 3D aisles. */
  parkingLanes?: Vec2[][];
  entrances?: Entrance[];
  water?: WaterBody[];
  waterways?: Waterway[];
  railways?: Railway[];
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
