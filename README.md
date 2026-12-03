# Waterloo Campus

A walkable, stylised University of Waterloo campus in the browser. Three.js + TypeScript.

Inspired by [Stanford Simulator](https://stanfordsimulator.com).

```
client/   Vite + Three.js game (runs in the browser)
server/   Node WebSocket game server (multiplayer, not wired to the client yet)
shared/   Types shared by both (world data, network messages)
tools/    Python data pipeline (OpenStreetMap -> client/public/data/world.json)
```

## Run

```
npm install
npm run dev          # client at http://localhost:5173
npm run dev:server   # game server at ws://localhost:8787
npm run data         # re-fetch campus data from OpenStreetMap (needs Python + requests)
```

Controls: click to walk, WASD to move, Shift to run, Space to jump, Esc to release the mouse.

Map data © OpenStreetMap contributors, ODbL.
