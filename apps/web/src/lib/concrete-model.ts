import type { ConcreteCalculatorInput, UnitSystem } from "@kerfkit/core";
import { dimensionLabel } from "./concrete-label";

type Point = [number, number];
type Face = [Point, Point, Point, Point];
type Context = CanvasRenderingContext2D;

interface ProjectedPoint {
  x: number;
  y: number;
}

function createPerspectiveProjector(fovDeg: number, eye: [number, number, number]): (x: number, y: number, z: number) => ProjectedPoint {
  const [ex, ey, ez] = eye;
  const fLen = Math.hypot(ex, ey, ez) || 1;
  const fx = ex / fLen;
  const fy = ey / fLen;
  const fz = ez / fLen;

  // right = normalize(cross([0, 1, 0], f)) = normalize([fz, 0, -fx])
  const rLen = Math.hypot(fz, fx) || 1;
  const rx = fz / rLen;
  const ry = 0;
  const rz = -fx / rLen;

  // up = cross(f, r)
  const ux = fy * rz - fz * ry;
  const uy = fz * rx - fx * rz;
  const uz = fx * ry - fy * rx;

  const scale = 1 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);

  return (px: number, py: number, pz: number) => {
    const dx = px - ex;
    const dy = py - ey;
    const dz = pz - ez;
    const vx = dx * rx + dy * ry + dz * rz;
    const vy = dx * ux + dy * uy + dz * uz;
    const depth = Math.max(0.01, -(dx * fx + dy * fy + dz * fz));
    return {
      x: (vx * scale) / depth,
      y: (vy * scale) / depth,
    };
  };
}

// UV triangles let the same 3D camera work in a browser without WebGL.
function face(ctx: Context, material: HTMLImageElement, uv: Face, projected: Face) {
  for (const half of [0, 2]) {
    const [a, b, c] = [uv[half]!, uv[1], uv[3]];
    const [p, q, r] = [projected[half]!, projected[1], projected[3]];
    const det = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
    const coeff = (i: 0 | 1): [number, number, number] => {
      const u = ((q[i]-p[i])*(c[1]-a[1]) - (r[i]-p[i])*(b[1]-a[1])) / det;
      const v = ((r[i]-p[i])*(b[0]-a[0]) - (q[i]-p[i])*(c[0]-a[0])) / det;
      return [u, v, p[i]-u*a[0]-v*a[1]];
    };
    const [a1, c1, e1] = coeff(0);
    const [b1, d1, f1] = coeff(1);
    ctx.save();
    ctx.beginPath();
    // Slight overlap prevents a hairline between the two triangles.
    const shift = half === 0 ? 0 : 0.003;
    for (const point of [p,q,r]) {
      ctx.lineTo(point[0]+(point[0]-p[0])*shift,point[1]+(point[1]-p[1])*shift);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(a1,b1,c1,d1,e1,f1);
    ctx.drawImage(material,0,0);
    ctx.restore();
  }
}

export function renderPour(ctx: Context, atlas: HTMLImageElement, model: ConcreteCalculatorInput,
  units: UnitSystem, active: string, dark: boolean, angle: number, width: number, height: number) {
  const {lengthMm, widthMm, thicknessMm} = model;
  const size = Math.max(lengthMm, widthMm);
  const length = lengthMm/size, depth = widthMm/size;
  // Keep the section edge legible for shallow pours. Labels use exact SI dimensions.
  const slab = Math.max(.067, Math.min(1, thicknessMm/size * 1.8));
  const az = angle * Math.PI / 180;
  const project = createPerspectiveProjector(32, [Math.sin(az) * 2.65, 1.24, Math.cos(az) * 2.65]);
  const quad = (y: number, pad = 0) => {
    const l = length / 2 + pad;
    const d = depth / 2 + pad;
    return [project(-l, y, -d), project(l, y, -d), project(l, y, d), project(-l, y, d)] as const;
  };
  const top = quad(slab), bottom = quad(0), ground = quad(-.075, .026);
  const pts = [...top, ...ground];
  const xMin = Math.min(...pts.map((p) => p.x)), xMax = Math.max(...pts.map((p) => p.x));
  const yMin = Math.min(...pts.map((p) => p.y)), yMax = Math.max(...pts.map((p) => p.y));
  const scale = Math.min(width * .946 / (xMax - xMin), height * .785 / (yMax - yMin));
  const screen = (v: ProjectedPoint): Point => [
    width / 2 - (v.x - (xMin + xMax) / 2) * scale,
    height * .575 - (v.y - (yMin + yMax) / 2) * scale,
  ];
  const [rear,left,front,right]=top.map(screen) as Face;
  const [,l,f,r]=bottom.map(screen) as Face;
  const [gRear,gl,gf,gr]=ground.map(screen) as Face;

  ctx.clearRect(0,0,width,height);
  // Studio lighting and the tuft of grass come from the unmarked backdrop.
  // Feather the tabletop light into the stage. No canvas edge should be visible.
  ctx.save();
  ctx.globalAlpha=dark ? .89 : .66;
  ctx.drawImage(lighting(atlas),0,0,width,height);
  ctx.restore();
  const grassH = Math.min(rear[1],width*.185);
  const grassW = grassH*1.62;
  ctx.drawImage(tuft(atlas,dark),rear[0]-grassW*.68,rear[1]-grassH+3,grassW,grassH);

  ctx.save();
  ctx.beginPath();
  for (const point of [gRear,gl,gf,gr]) ctx.lineTo(...point);
  ctx.closePath();
  ctx.shadowColor=dark?"#000d":"#482a1877";
  ctx.shadowBlur=width*.045;
  ctx.shadowOffsetX=width*.018;
  ctx.shadowOffsetY=height*.018;
  ctx.fillStyle=dark?"#30211a":"#937c60";
  ctx.fill();
  ctx.restore();

  // Each quadrilateral maps a different clean material patch of the same atlas.
  const dy=dark?0:2;
  const material = (uv:Face, corners:Face) =>
    face(ctx,atlas,uv.map(([x,y]):Point=>[x,y+dy]) as Face,corners);
  material([[48,338],[318,574],[312,654],[19,389]], [l,f,gf,gl]);
  material([[316,576],[698,434],[698,493],[312,655]], [f,r,gr,gf]);
  material([[52,307],[314,531],[314,580],[52,349]], [left,front,f,l]);
  material([[316,532],[708,386],[708,428],[316,581]], [front,right,r,f]);
  material([[555,198],[52,306],[315,532],[839,335]], [rear,left,front,right]);
  const font=Math.min(width*.045, height*.072,36);
  ctx.font="bold "+font+"px 'Instrument Sans', Arial, sans-serif";
  ctx.lineCap="round";
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  const mix=(a:Point,b:Point,n:number):Point=>[a[0]+(b[0]-a[0])*n,a[1]+(b[1]-a[1])*n];
  function measure(a:Point,b:Point,field:string,value:number,vertical=false) {
    const text=dimensionLabel(value,units,vertical);
    const color=active===field ? (dark?"#ffab5d":"#ac4200") : (dark?"#fff":"#201d1a");
    const middle=mix(a,b,.5);
    const labelWidth=ctx.measureText(text).width;
    const x=Math.max(labelWidth/2+5,Math.min(width-labelWidth/2-5, middle[0]+(vertical?labelWidth/2+font*.45:0)));
    const y=vertical?middle[1]:Math.max(font*.58,middle[1]-font*1.02);
    ctx.save();
    ctx.strokeStyle=ctx.fillStyle=color;
    ctx.lineWidth=Math.max(1.5,font*.082);
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    for(const point of [a,b]){
      ctx.beginPath();ctx.arc(...point,font*.14,0,Math.PI*2);ctx.fill();
    }
    ctx.shadowColor=dark?"#160f09":"#ffffff";
    ctx.shadowBlur=font*.27;
    if (vertical) {
      ctx.strokeStyle=dark?"rgba(38,28,22,.86)":"rgba(255,250,240,.9)";
      ctx.lineWidth=font*.17;
      ctx.lineJoin="round";
      ctx.strokeText(text,x,y);
    }
    ctx.fillText(text,x,y);
    ctx.restore();
  }
  const lift=(a:Point):Point=>[a[0],a[1]-font*.5];
  const lengths = [lift(left),lift(rear),lift(right)] as const;
  const gap=lengths[2][0]-lengths[0][0];
  if (gap > width*.47 && right[0]-rear[0]>font*2.6 && rear[0]-left[0]>font*2.6) {
    measure(lengths[0],lengths[1],"Length",lengthMm);
    measure(lengths[1],lengths[2],"Width",widthMm);
  } else {
    measure([width*.08,font*1.8],[width*.42,font*1.8],"Length",lengthMm);
    measure([width*.58,font*1.8],[width*.92,font*1.8],"Width",widthMm);
  }
  const clearance = ctx.measureText(dimensionLabel(thicknessMm,units,true)).width + font*.75;
  const t=Math.max(0,Math.min(.83,(width-clearance-front[0])/(right[0]-front[0])));
  measure(mix(front,right,t),mix(f,r,t),"Thickness",thicknessMm,true);
}


// Cache the two static texture layers once per theme, outside the drag loop.
const lights = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
const grasses = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function lighting(atlas: HTMLImageElement) {
  const cached = lights.get(atlas);
  if (cached) return cached;
  const plane=document.createElement("canvas");
  plane.width=640;
  plane.height=480;
  const ctx=plane.getContext("2d")!;
  ctx.drawImage(atlas,0,0,380,172,0,0,520,300);
  ctx.globalCompositeOperation="destination-in";
  const falloff=ctx.createRadialGradient(0,174,10,0,174,290);
  falloff.addColorStop(0,"white");
  falloff.addColorStop(.55,"#ffffff44");
  falloff.addColorStop(1,"transparent");
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,640,480);
  // Blend near the rails and the bottom of the original light sample.
  const edge=ctx.createLinearGradient(0,0,0,300);
  edge.addColorStop(0,"transparent");
  edge.addColorStop(.34,"white");
  edge.addColorStop(.66,"white");
  edge.addColorStop(1,"transparent");
  ctx.fillStyle=edge;
  ctx.fillRect(0,0,640,480);
  lights.set(atlas,plane);
  return plane;
}

function tuft(atlas: HTMLImageElement,dark: boolean) {
  const cached = grasses.get(atlas);
  if (cached) return cached;
  const plane=document.createElement("canvas");
  plane.width=270;
  plane.height=170;
  const ctx=plane.getContext("2d")!;
  ctx.drawImage(atlas,360,8,270,170,0,0,270,170);
  const data=ctx.getImageData(0,0,270,170);
  const pixels=data.data;
  for(let i=0;i<pixels.length;i+=4){
    const contrast=dark ? pixels[i]!-53 : 226-pixels[i+2]!;
    pixels[i+3]=Math.min(255,Math.max(0,contrast*5));
  }
  ctx.putImageData(data,0,0);
  grasses.set(atlas,plane);
  return plane;
}
