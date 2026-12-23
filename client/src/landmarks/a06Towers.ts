import { fillLot, type OpenBay } from "../parkedCars";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { icon, iconBlocks, ICON_FLOOR, society, societyBlocks, SOCIETY_FLOOR, type Block } from "../a06Site";
import { color, Shell, type Side } from "./a05Shell";
import { addCar, addDrapedStripe, addFlatCap, addRingWalls, type EastBuckets } from "./eastShared";

const masonry = color(0x393e47), graphite = color(0x232833), glass = color(0x446079);
const limestone = color(0xdad8ce), zinc = color(0x666c73), concrete = color(0xb8bab6);
const sides: Side[] = ["N", "E", "S", "W"];

// The local east and south dimensions are independent. Construct the
// walls from the actual four corners so adjoining blocks share a seam.
function drawing(f: typeof icon, buckets: EastBuckets, y: number, obstacles: Obstacle[]) {
  function box([l,t,r,b,lo,hi]: Block, material: keyof EastBuckets, tint: ReturnType<typeof color>, solid = false) {
    const ring = f.rect(l,t,r,b);
    addRingWalls(buckets[material], ring, y+lo, y+hi, tint);
    addFlatCap(buckets[material], ring, y+hi, tint);
    if (lo > 0) addFlatCap(buckets[material], ring, y+lo, tint, [], false);
    if (solid) obstacles.push({ footprint: ring, maxY: y+hi });
  }

  function block(bounds: Block) {
    const [l,t,r,b,lo,hi] = bounds;
    const shell = new Shell(f.rect(l,t,r,b));
    addRingWalls(buckets.brick, shell.ring, y+(lo || -1.3), y+hi, masonry);
    addFlatCap(buckets.roof, shell.ring, y+hi, zinc);
    if (lo) addFlatCap(buckets.panel, shell.ring, y+lo, graphite, [], false);
    return shell;
  }
  function elevation(shell: Shell, side: Side, bays: number, floors: number, bottom: number, top: number,
                     paleEvery = 0, margin = 0.45) {
    const half = shell.half[side === "W" || side === "E" ? "N" : "W"] - margin;
    const step = 2 * half / bays, rise = (top-bottom) / floors;
    for (let i=0; i<bays; i++) {
      const u = i*step-half;
      const pale = paleEvery && i % paleEvery === 0;
      const inset = pale ? 0.54 : 0.19;
      for (let j=0; j<floors; j++) {
        const sill = y + bottom + j*rise;
        shell.window(buckets, side, [u+inset,u+step-0.16], sill+0.29, sill+rise-0.26, glass, graphite);
      }
      shell.box(buckets.trim, side, u+inset/2, 0.09, y+bottom, y+top, inset, 0.23, pale ? limestone : graphite);
    }
  }
  return { box, block, elevation };
}

function vault(b: EastBuckets, y: number) {
  // West to east section through the shop row. The semicircular soffit
  // springs from two runs of piers, with pedestrian aisles outside them.
  type P = [number, number, number];
  const point = (x: number, z: number, height: number): P => {
    const [e,n] = icon.point(x,z);
    return [e,y+height,-n];
  };
  const west = -27, east = -4.8, top = 8.65, radius = 4.15;
  const arc = (x: number, i: number, r = radius) =>
    point(x, -r*Math.cos(i*Math.PI/16), 4.15+r*Math.sin(i*Math.PI/16));
  for (let i=0; i<16; i++) {
    const a = arc(west,i), c = arc(east,i), d = arc(west,i+1), e = arc(east,i+1);
    // Normals into the vault, then outward on the two end walls.
    b.trim.quad(a,c,e,d, i>=6 && i<10 ? graphite : color(0xe3ddc8));
    const high = (p: P): P => [p[0],y+top,p[2]];
    b.brick.quad(a,d,high(d),high(a),masonry);
    b.brick.quad(e,c,high(c),high(e),masonry);
    b.trim.quad(high(a),high(d),high(e),high(c),graphite);
    for (let j=0; j<=10; j++) {
      const x = west+(east-west-0.14)*j/10;
      b.trim.quad(arc(x,i,4.08),arc(x+0.14,i,4.08),arc(x+0.14,i+1,4.08),arc(x,i+1,4.08),graphite);
    }
    if (i) b.trim.quad(arc(west,i-0.055,4.11),arc(east,i-0.055,4.11),arc(east,i+0.055,4.11),arc(west,i+0.055,4.11),graphite);
  }
}

export function buildIcon(b: EastBuckets, pavement: PavementIndex, ground: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const y = ground.isFlat ? ground.parkingLift : ICON_FLOOR;
  const { box, block, elevation } = drawing(icon,b,y,obstacles);
  for (const [i,bounds] of iconBlocks.entries()) {
    const [l,t,r,s,lo,hi] = bounds, shell = block(bounds);
    if (i>=7) {
      const counts = i===7 ? [11,7,10,7] : [10,7,11,7];
      sides.forEach((side,k) => elevation(shell,side,counts[k],19,lo,hi,side==="E" ? 3 : 1));
      shell.band(b.trim,y+hi-0.45,y+hi+0.1,0.12,limestone);
      box([-18,t+4,-3,s-5,hi,80.2],"panel",zinc);
      box([-22,t+6,-18.1,s-6,hi,78.6],"panel",concrete);
      continue;
    }
    const tower = i<2, bridge = i===6;
    for (const side of ["W","E"] as const) {
      elevation(shell,side,tower ? 6 : 5,bridge ? 3 : 4,bridge ? 8.65 : 5.4,hi-0.4,side==="W" ? 2 : 0);
      if (!bridge) {
        const half = (s-t)/2;
        shell.window(b,side,[-half+0.3,half-0.3],y+0.09,y+5.29,glass,graphite);
        for (let u=-half+0.45; u<half; u+=2.16) shell.box(b.trim,side,u,0.15,y,y+5.4,0.1,0.15,graphite);
        shell.box(b.trim,side,0,0.14,y+3.06,y+3.24,2*half,0.13,graphite);
      }
    }
    if (tower) {
      const outside = i===0 ? "N" : "S";
      elevation(shell,outside,19,4,5.4,19.7);
      elevation(shell,outside,17,1,0,5.3,0,2);
      for (let h=5.4; h<20; h+=3.6) shell.ledge(b.trim,outside,[-31,31],y+h,y+h+0.21,0.78,concrete);
      // Only the part of the rear wing beyond the shops is exposed.
      const inner = i===0 ? "S" : "N";
      for (let j=0;j<11;j++) for (let k=0;k<5;k++) {
        const u = (i===0 ? 29 : -29) + (i===0 ? -1 : 1)*j*3.55;
        shell.window(b,inner,[u-1.3,u+1.3],y+0.8+3.87*k,y+3.45+3.87*k,glass);
      }
      box([11,t+2,27,s-2,20,22.1],"panel",zinc);
    }
    if (!bridge) box([l-3.5,t,l+0.1,s,6.9,7.25],"trim",limestone);
  }
  box([-22,-16,-9,15,19,23],"panel",zinc);
  box([-21,-10,-10,9,23,27],"panel",graphite);
  // Paired doors, offset to the measured entrance within each shop bay.
  for (const z of [-57,-39.8,-30.3,-21,-12.3,16.1,22,38,57]) {
    const x = Math.abs(z)>25.8 ? -27.6 : -25.57;
    box([x-0.32,z-1.09,x-0.22,z+1.09,0,2.68],"trim",graphite);
    for (const u of [-1,0.05]) box([x-0.37,z+u,x-0.31,z+u+0.95,0.15,2.52],"glass",glass);
    box([x-0.39,z-2.24,x-0.29,z+2.24,2.75,3.62],"trim",graphite);
  }
  vault(b,y);
  for (const sign of [-1,1]) {
    const z = 5.975*sign;
    box([-27,z-1.825,-4.8,z+1.825,4.15,8.65],"brick",masonry);
    for (const h of [4.85,6.78]) box([-27.09,z-0.75,-26.98,z+0.75,h,h+1.38],"glass",glass);
    for (let i=0;i<6;i++) {
      const x = -26.35+i*4.14, u = sign*4.77;
      box([x-0.56,u-0.56,x+0.56,u+0.56,-0.5,4.15],"brick",graphite,true);
      box([x-0.58,u-0.58,x+0.58,u+0.58,0.92,1.02],"trim",limestone);
    }
    box([-25.55,sign*7.74-0.03,-5,sign*7.74+0.03,0.92,1.02],"trim",limestone);
  }
  pavement.concretePads.push(icon.rect(-37,-64,-25.5,64), icon.rect(-25.6,-8,-2,8));
  for (const z of [-52,-44,-35,-26,-9,9,24,34,43,51]) {
    const x = Math.abs(z)<24 ? -28.5 : -30;
    box([x-0.8,z-1.42,x+0.8,z+1.42,-0.25,0.42],"panel",concrete,true);
    box([x-0.69,z-1.31,x+0.69,z+1.31,0.42,0.47],"trim",color(0x788059));
  }
  // The four double rows flank the service aisles. Leave the east end
  // clear for the continuous turning lane.
  const bays: OpenBay[] = [];
  for (const [z,count] of [[-28,10],[-10,10],[9,10],[27.4,11]]) addDrapedStripe(b.paint,...icon.point(1.6,z),...icon.point(1.6+count*2.8,z),0.045,ground,ground.parkingLift+0.014,limestone,12);
  for (const [z,count] of [[-28,10],[-10,10],[9,10],[27.4,11]]) {
    for (let j=0;j<=count;j++) {
      const x = 1.6+j*2.8;
      addDrapedStripe(b.paint,...icon.point(x,z-5.1),...icon.point(x,z+5.1),0.045,ground,ground.parkingLift+0.014,limestone);
      for (const sign of [-1,1]) if (j<count) {
        const p = icon.point(x+1.4,z+sign*2.58);
        bays.push({ at: p, park: () => addCar(b.car,...p,ground.heightAt(...p)+ground.parkingLift, -1.075, [glass,limestone,graphite,color(0x954744)][j%4]) });
      }
    }
  }
  fillLot("icon", bays);
  return obstacles;
}

export function buildSociety(b: EastBuckets, pavement: PavementIndex, ground: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const y = ground.isFlat ? ground.parkingLift : SOCIETY_FLOOR;
  const { box, block, elevation } = drawing(society,b,y,obstacles);
  for (const [i,bounds] of societyBlocks.entries()) {
    const [,t,,s,lo,hi] = bounds, shell = block(bounds);
    if (i<2) {
      elevation(shell,"E",9,1,0,4.9);
      elevation(shell,"W",8,1,0,4.9);
      if (i===0) {
        shell.window(b,"N",[-10,10],y+0.1,y+4.7,glass,graphite);
        for (let j=-5;j<=5;j++) shell.box(b.trim,"N",j*1.98,0.12,y,y+4.8,0.105,0.16,graphite);
        shell.box(b.trim,"N",0,0.13,y+2.55,y+2.67,20,0.16,graphite);
        for (const x of [-3.74,3.4]) {
          box([x-1.1,-0.29,x+1.1,-0.18,0,2.63],"trim",graphite);
          for (const a of [-1,0.05]) box([x+a,-0.34,x+a+0.95,-0.28,0.16,2.48],"glass",glass);
        }
        box([-13,-2.45,11,0.1,4.56,5.13],"trim",graphite);
      }
      continue;
    }
    if (i===4) {
      elevation(shell,"E",21,5,lo,hi);
      elevation(shell,"W",18,5,lo,hi);
      shell.band(b.trim,y+hi-0.2,y+hi+0.24,0.14,concrete);
      box([-1,62,8,72,hi,22.5],"panel",zinc);
    } else {
      const floors = i===2 ? 19 : 22;
      for (const side of sides) {
        const end = side==="N" || side==="S";
        const inward = side===(i===2 ? "S" : "N");
        elevation(shell,side,end ? 6 : 9, floors-(inward ? 5 : 0),inward ? 20.4 : lo,hi,0,end ? 3.8 : 1.2);
      }
      shell.band(b.trim,y+hi-0.28,y+hi+0.14,0.14,zinc);
      box([-6,t+7,4,s-7,hi,hi+2.9],"panel",graphite);
    }
  }
  for (let j=0;j<10;j++) {
    const z = 44.33+j*6.03;
    for (const x of [-4.8,1.25]) box([x-0.31,z-0.31,x+0.31,z+0.31,-0.25,5],"panel",concrete,true);
    for (const v of [z,z-3.015]) {
      addDrapedStripe(b.paint,...society.point(-5,v),...society.point(5.3,v),0.047,ground,ground.parkingLift+0.016,limestone);
    }
  }
  pavement.concretePads.push(society.rect(-13,-5.5,11,0.1));
  for (const [x,w] of [[-7,3],[0,4],[8,2]]) {
    box([x-w/2,-2.92,x+w/2,-1.7,-0.16,0.46],"panel",concrete,true);
    box([x-w/2+0.1,-2.82,x+w/2-0.1,-1.8,0.46,0.54],"trim",color(0x73824e));
  }
  return obstacles;
}
