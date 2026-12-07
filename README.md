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

## Campus Verification Areas (A01–A28)

The playable campus (`363.1 ha`, `744` buildings, `177` parking lots) is separated into **28 UWP-sized verification areas** (`100%` coverage, zero gaps, median `12.9 ha` vs. UWP's `11.0 ha` road-bounded footprint) for one-by-one verification against Google Maps and Street View.

![University of Waterloo Campus — 28 UWP-Sized Verification Areas](docs/campus_verification_areas.png)

### East of Railway — UWP, Plaza, Engineering & East Campus (`A01–A04`)
- [ ] **A01 — UWP Residences (Benchmark)** (`11.0 ha`, 16 bldgs / 16 lots, `?pos=659,64`) — CMH, Eby, Beck, Grand Commons, Wilmot, Wellesley, Waterloo & Woolwich Courts, WCRI Hammar (`uwp.ts`, `streetscape.ts`)
- [ ] **A02 — University Shops Plaza & E5/E6/E7** (`9.5 ha`, 32 bldgs / 6 lots, `?pos=341,271`) — University Shops Plaza, E5, E6, E7 (Pearl Sullivan), ECH, AVRI, UW ION Station (`plaza.ts`, `engineering.ts`, `streetscape.ts`)
- [ ] **A03 — East Campus South & Bus Terminus** (`7.2 ha`, 9 bldgs / 8 lots, `?pos=181,530`) — GRT Bus Terminus, EC1–EC5, Transit Plaza Rd, Phillip/Columbia SW (`terminus.ts`, `eastCampus.ts`, `streetscape.ts`)
- [ ] **A04 — Columbia North-East (EC North & Tech)** (`11.2 ha`, 12 bldgs / 15 lots, `?pos=174,800`) — FleetComplete, Lakes Software, WIW, RIM 21 (Columbia Place), Batavia Pl (`eastCampus.ts`, `lesterColumbia.ts`, `streetscape.ts`)

### Phillip & Lester Student District (`A05–A08`)
- [ ] **A05 — Phillip–Lester South** (`6.2 ha`, 37 bldgs / 17 lots, `?pos=557,357`) — Blair, Elora, Fergus & Hespeler Houses, WCRI Kershaw/Carver/Clayfield, University Ave shops (`phillipCorridor.ts`, `lesterColumbia.ts`, `streetscape.ts`)
- [ ] **A06 — Phillip–Lester North** (`6.6 ha`, 26 bldgs / 5 lots, `?pos=411,627`) — ICON, Society 145, WCRI Fenwick, A1–A4, U-Haul, Phillip/Columbia SE (`phillipCorridor.ts`, `lesterColumbia.ts`, `streetscape.ts`)
- [ ] **A07 — Lester–Albert South** (`17.7 ha`, 70 bldgs / 19 lots, `?pos=821,440`) — Sunview St, V.I.P. Student Housing, Sage 5 & Sage 6, Ivytowns, Chabad, Waterloo College Hall, Beckett School (`lesterColumbia.ts`, `seagramSouth.ts`, `streetscape.ts`)
- [ ] **A08 — Lester–Albert North** (`10.8 ha`, 51 bldgs / 5 lots, `?pos=699,778`) — Hickory St W (north side), Hemlock St, Albert St north, Lester/Columbia NE (`lesterColumbia.ts`, `streetscape.ts`)

### Seagram & Waterloo Park (`A09–A12`)
- [ ] **A09 — Seagram Lots, New Residence & WP NW** (`12.9 ha`, 2 bldgs / 3 lots, `?pos=432,-256`) — Lot C, Seagram Parking Lot, New Residence Building, Univ/Seagram intersection, Laurel Creek north (`seagramSouth.ts`, `waterlooParkSouth.ts`, `streetscape.ts`)
- [ ] **A10 — Seagram East, KW Granite & WP NE** (`17.4 ha`, 3 bldgs / 5 lots, `?pos=787,-266`) — KW Granite Club, Seagram/ION LRT crossing, Waterloo Park NE fields & trails (`seagramSouth.ts`, `waterlooParkSouth.ts`, `streetscape.ts`)
- [ ] **A11 — Waterloo Park West & Univ–Westmount** (`13.6 ha`, 7 bldgs / 1 lot, `?pos=313,-682`) — Univ/Westmount intersection, EMS station, Gazebo West, west park trails & bridges (`waterlooParkSouth.ts`, `streetscape.ts`)
- [ ] **A12 — Waterloo Park East & WMRC** (`17.9 ha`, 13 bldgs / 12 lots, `?pos=732,-671`) — Waterloo Memorial Recreation Complex, Community Pavilion, Servery, Service Centre, Silver Lake, Laurier–WP ION Station (`waterlooParkSouth.ts`, `streetscape.ts`)

### Ring Road Core Campus (`A13–A16`)
- [ ] **A13 — Main Campus South (Arts, Env & SCH)** (`18.1 ha`, 14 bldgs / 9 lots, `?pos=87,-346`) — SCH, Hagey Hall, PAS, EV1/EV2/EV3, Modern Languages, Arts Lecture Hall, Tatham Centre, Minota Hagey (`ringRoadCore.ts`, `ringRoadCoreSE.ts`, `streetscape.ts`)
- [ ] **A14 — Main Campus Central-East (Eng & Phys)** (`9.0 ha`, 14 bldgs / 2 lots, `?pos=198,28`) — Dana Porter Library, Physics, EIT, E2, E3, CPH, DWE, RCH, Graduate House (`ringRoadCore.ts`, `ringRoadCoreSE.ts`, `streetscape.ts`)
- [ ] **A15 — Main Campus Central-West (SLC/PAC/MC)** (`10.0 ha`, 15 bldgs / 3 lots, `?pos=-109,94`) — SLC, PAC, QNC, MC, Biology 1 & 2, Chemistry 2, ESC, STC, Needles Hall (`ringRoadCore.ts`, `ringRoadCoreNW.ts`, `streetscape.ts`)
- [ ] **A16 — Main Campus North (DC, BMH & Services)** (`12.2 ha`, 12 bldgs / 7 lots, `?pos=-62,362`) — Davis Centre (DC), M3, BMH, AHS Expansion, LHI, GSC, Central Services, Commissary, ERC (`ringRoadCore.ts`, `ringRoadCoreNW.ts`, `streetscape.ts`)

### University Colleges & West Residences (`A17–A19`)
- [ ] **A17 — University Colleges & Health Services** (`16.9 ha`, 13 bldgs / 12 lots, `?pos=-271,-181`) — Conrad Grebel, United College (Green Wing & Grad Apts), St. Jerome's (SJ1/SJ2/Res), Renison, Health Services, Laurel Creek pond (`colleges.ts`, `streetscape.ts`)
- [ ] **A18 — Village 1, Federation Hall & Univ Club** (`16.4 ha`, 48 bldgs / 6 lots, `?pos=-521,130`) — V1 Central Complex + North/South/East/West houses, Federation Hall (SW retaining-wall court), University Club (`westResidences.ts`, `streetscape.ts`)
- [ ] **A19 — REV & MKV Residences** (`11.8 ha`, 8 bldgs / 5 lots, `?pos=-870,17`) — Ron Eydt Village (N/S/Central), Mackenzie King Village, Tutor's Houses, REV Rd Bridge & Laurel Creek west (`westResidences.ts`, `streetscape.ts`)

### North Campus, Columbia Lake & R&T Park (`A20–A23`)
- [ ] **A20 — Columbia Lake & West Shoreline** (`21.4 ha`, 0 bldgs / 0 lots, `?pos=-952,489`) — Columbia Lake, island, north ponds, shoreline trails, Columbia St W west end (`columbiaNorth.ts`, `water.ts`)
- [ ] **A21 — Columbia Icefield & Warrior Field** (`13.5 ha`, 6 bldgs / 4 lots, `?pos=-564,483`) — Columbia Icefield (CIF), Feridun Hamdullahpur Field House, Warrior Field, Brubacher House (`columbiaNorth.ts`, `streetscape.ts`)
- [ ] **A22 — Optometry & East Hagey–Columbia** (`12.9 ha`, 4 bldgs / 7 lots, `?pos=-222,718`) — School of Optometry & Vision Science, Bright Starts ELC, innoTECH Building, Lot X, Hagey/Columbia (`columbiaNorth.ts`, `streetscape.ts`)
- [ ] **A23 — R&T Park North (OpenText & Accelerator)** (`12.8 ha`, 5 bldgs / 5 lots, `?pos=-639,751`) — OpenText Buildings 1 & 2, Accelerator Building, Frank Tompa Dr roundabout & R&T lots (`columbiaNorth.ts`, `streetscape.ts`)

### Westmount South / Beechwood Residential (`A24–A28`)
- [ ] **A24 — Beechwood NW** (`14.6 ha`, 97 bldgs / 0 lots, `?pos=-856,-293`) — Academy Cres, Old Post Rd, Old Post Crossing, Post Horn Pl, Westmount Rd west (`westmountSouth.ts`, `streetscape.ts`)
- [ ] **A25 — Beechwood SW** (`14.5 ha`, 66 bldgs / 2 lots, `?pos=-916,-671`) — Craigleith Dr, Combermere Cres, Braeburn Pl, Browning Pl, Beechwood Park Clubhouse, SW pond (`westmountSouth.ts`, `streetscape.ts`)
- [ ] **A26 — Beechwood Central-North** (`13.7 ha`, 78 bldgs / 2 lots, `?pos=-492,-428`) — Resurrection College, The Lions Gate, Lions Ct, Shakespeare Pl, Tennyson Pl (`westmountSouth.ts`, `streetscape.ts`)
- [ ] **A27 — Beechwood Central-South** (`12.2 ha`, 59 bldgs / 0 lots, `?pos=-515,-704`) — Mohawk Ave, Longfellow Dr west, Shakespeare Dr west/south (`westmountSouth.ts`, `streetscape.ts`)
- [ ] **A28 — Beechwood East** (`10.9 ha`, 27 bldgs / 1 lot, `?pos=-114,-718`) — Algonquin Dr, Iroquois Pl, 200 Shakespeare, Longfellow east, Univ/Westmount NW (`westmountSouth.ts`, `streetscape.ts`)

Map data © OpenStreetMap contributors, ODbL.
