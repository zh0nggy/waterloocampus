// Minimal game server: relays player positions to everyone at a fixed tick rate.
// The client doesn't connect to it yet; this is the starting point for multiplayer.
import { randomUUID } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { TICK_RATE_HZ, type ClientMessage, type PlayerState, type ServerMessage } from "@wc/shared";

const PORT = Number(process.env.PORT ?? 8787);
const MAX_NAME = 24;

const wss = new WebSocketServer({ port: PORT, maxPayload: 4 * 1024 });
const players = new Map<WebSocket, PlayerState>();

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
function broadcast(msg: ServerMessage, except?: WebSocket): void {
  for (const ws of players.keys()) if (ws !== except) send(ws, msg);
}
const finite = (...n: unknown[]) => n.every((v) => typeof v === "number" && Number.isFinite(v));

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let msg: ClientMessage;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === "hello" && !players.has(ws)) {
      const name = String(msg.name ?? "").slice(0, MAX_NAME).trim() || "Goose";
      const player: PlayerState = { id: randomUUID(), name, x: 0, y: 1.7, z: 0, yaw: 0 };
      send(ws, { type: "welcome", id: player.id, players: [...players.values()] });
      players.set(ws, player);
      broadcast({ type: "join", player }, ws);
    } else if (msg.type === "move") {
      const p = players.get(ws);
      if (!p || !finite(msg.x, msg.y, msg.z, msg.yaw)) return;
      Object.assign(p, { x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw });
    }
  });

  ws.on("close", () => {
    const p = players.get(ws);
    players.delete(ws);
    if (p) broadcast({ type: "leave", id: p.id });
  });
});

setInterval(() => {
  if (players.size > 1) broadcast({ type: "state", players: [...players.values()] });
}, 1000 / TICK_RATE_HZ);

console.log(`Game server listening on ws://localhost:${PORT}`);
