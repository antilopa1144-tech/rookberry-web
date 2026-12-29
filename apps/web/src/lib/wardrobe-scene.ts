import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Wardrobe, WardrobePlan, Wall } from "@kerfkit/core";

type Options = { input: Wardrobe; plan: WardrobePlan; wall: Wall; selected: number; filled: boolean; opened: boolean; isolated: boolean };

function texture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fffbf6";
  ctx.fillRect(0,0,256,512);
  for (let i=0; i<360; i++) {
    ctx.strokeStyle = "rgba(110,64,28," + (0.03 + 0.06 * Math.sin(i*37)**2) + ")";
    ctx.beginPath();
    for (let y=0; y<=512; y+=8) ctx.lineTo((i*73)%256 + 2*Math.sin(y/93 + i*0.02) + Math.cos(y/35+i), y);
    ctx.stroke();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function createWardrobeScene(host: HTMLElement, pick: (wall: Wall, index: number) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "Rotatable closet. Select a section or use the controls below.");
  host.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1,1,1,-1,1,100000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.005;
  controls.maxPolarAngle = Math.PI / 2;
  controls.minZoom = 0.6;
  controls.maxZoom = 4;
  const sunlight = new T.DirectionalLight(0xfff0db, 2.15);
  sunlight.position.set(3, 6, 4);
  const rim = new T.DirectionalLight(0xe4efff, 0.8);
  rim.position.set(-5, 2, -3);
  scene.add(sunlight, rim, new T.HemisphereLight(0xfff8ec, 0xc3b7ac, 1.65));
  const root = new T.Group();
  scene.add(root);
  const cube = new T.BoxGeometry();
  const rounded = new RoundedBoxGeometry(1,1,1,2,0.12);
  const edge = new T.EdgesGeometry(cube);
  const cylinder = new T.CylinderGeometry(1,1,1,20).rotateZ(Math.PI / 2);
  const plane = new T.PlaneGeometry();
  const grain = texture();
  const wood = new T.MeshStandardMaterial({ map: grain, roughness: 0.8 });
  const outline = new T.LineBasicMaterial({ color:0x492c1c, opacity:0.36, transparent:true });
  const steel = new T.MeshStandardMaterial({ color:0xc2cbd0, metalness:0.5, roughness:0.32 });
  const ink = new T.MeshStandardMaterial({color:0x433833});
  const brass = new T.MeshStandardMaterial({color:0xe6ae62,metalness:0.3});
  const amber = new T.MeshBasicMaterial({color:0xff9b43});
  const shadow = new T.MeshBasicMaterial({ color:0x492c1c, transparent:true, opacity:0.14, depthWrite:false });
  const invisible = new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
  const fabric = [0xf6e7d0,0x446366,0xb6754f,0x989880,0x364359,0xd3c3a9].map(color=>new T.MeshStandardMaterial({color}));
  const shirtShape = new T.Shape();
  shirtShape.moveTo(-0.15,0); shirtShape.lineTo(-0.42,-0.07); shirtShape.lineTo(-0.5,-0.49);
  shirtShape.lineTo(-0.38,-0.52); shirtShape.lineTo(-0.35,-0.33); shirtShape.lineTo(-0.34,-1);
  shirtShape.lineTo(0.34,-1); shirtShape.lineTo(0.35,-0.33); shirtShape.lineTo(0.38,-0.52);
  shirtShape.lineTo(0.5,-0.49); shirtShape.lineTo(0.42,-0.07); shirtShape.lineTo(0.15,0);
  shirtShape.quadraticCurveTo(0,-0.12,-0.15,0);
  const shirt = new T.ExtrudeGeometry(shirtShape,{ depth:1, bevelSegments:2, bevelSize:0.014, bevelThickness:0.05 }).center().rotateY(Math.PI/2);
  const targets: T.Mesh[] = [];
  let extent = 2500, lastShape = "", current: Options | undefined;
  let frame = 0;
  function draw() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera); });
  }
  function fit() {
    const w=host.clientWidth, h=host.clientHeight;
    if (!w || !h) return;
    const half = extent * 0.62;
    camera.top = half * Math.max(1,h/w);
    camera.right = half * Math.max(1,w/h);
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h);
    draw();
  }
  function view(mode: "home" | "top" | "front" | "in" | "out") {
    if (mode === "in" || mode === "out") {
      camera.zoom = T.MathUtils.clamp(camera.zoom * (mode === "in" ? 1.22 : 1/1.22),0.6,4);
    } else {
      camera.zoom = 1;
      controls.target.set(0,0,0);
      if (mode==="top") camera.position.set(0,17000,90);
      else if (mode==="front") camera.position.set(0,0,17000);
      else if (current?.input.shape==="Straight" || current?.isolated) camera.position.set(5800,3600,17000);
      else camera.position.set(current?.plan.left && !current.plan.right ? 7000 : -5300,12600,16000);
    }
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function update(o: Options) {
    current=o;
    root.clear(); targets.length=0;
    const {plan, input, filled} = o;
    const p=input.main, t=p.thickness, depth=p.depth, height=plan.runs[0]!.plan.height;
    const isolated = o.isolated && plan.runs.length > 1;
    const length=isolated || input.shape === "Straight" ? depth : input.length;
    const width=isolated ? plan.runs.find(r=>r.wall===o.wall)!.input.width : p.width;
    extent = Math.max(height, width, length) * (isolated || input.shape === "Straight" ? 1 : 1.38);
    wood.color.set(input.finish==="Oak" ? 0xe7b682 : input.finish==="Walnut" ? 0x915c40 : 0xf8f5eb);
    root.position.set(-width/2,-height/2,-length/2);
    for (const run of plan.runs) {
      if (isolated && run.wall !== o.wall) continue;
      const wall = new T.Group();
      root.add(wall);
      if (!isolated) {
        if (run.wall==="Left") {wall.position.z=length;wall.rotation.y=Math.PI/2;}
        else if (run.wall==="Right") {wall.position.set(p.width,0,depth);wall.rotation.y=-Math.PI/2;}
        else wall.position.x=plan.left ? depth : 0;
      }
      function piece(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material=wood,geo:T.BufferGeometry=cube) {
        const m=new T.Mesh(geo,mat);
        m.scale.set(w,h,d);
        m.position.set(x+w/2,y+h/2,z+d/2);
        if(mat===wood) m.add(new T.LineSegments(edge,outline));
        wall.add(m);
        return m;
      }
      piece(p.sideGap,0,0,t,height,depth);
      piece(p.sideGap,-6,0,run.input.width-2*p.sideGap,5,depth,shadow);
      for(const [i,b] of run.plan.bays.entries()){
        const {x,width:w}=b;
        const active=run.wall===o.wall && i===o.selected;
        const hit = piece(x,0,depth,w,height,1,invisible,plane);
        hit.userData={wall:run.wall,index:i};targets.push(hit);
        piece(x+w,0,0,t,height,depth);
        for(const y of [0,...b.shelves,height-t]) {
          piece(x,y,0,w,t,depth);
          if(y>0) piece(x,y-Math.min(10,b.gap/3),0,w,Math.min(10,b.gap/3),depth-1,shadow);
        }
        if(active) {
          piece(x,0,depth+1,w,Math.min(16,t),3,amber);
          piece(x,height-t,depth+1,w,Math.min(16,t),3,amber);
        }
        for(const [j,y] of b.rods.entries()) {
          piece(x+p.socket,y-12,depth/2-12,b.rodLength,24,24,steel,cylinder);
          for (const side of [x,x+w-p.socket]) if(p.socket) piece(side,y-17,depth/2-17,p.socket,34,34,ink,cylinder);
          if(!filled) continue;
          const count=Math.min(8,Math.floor(w/74));
          const fall=Math.min(j===0 && b.rods.length===1 ? 1170 : 780, y-(b.rods[j+1]??t)-120);
          if(fall<90)continue;
          for(let a=0;a<count;a++){
            const cx=x+w*(a+1)/(count+1), h=fall*(0.78+0.07*(a%4)), d=Math.min(depth*0.86,440);
            piece(cx-3,y-78,depth/2-3,6,78,6,steel);
            piece(cx-22,y-h-75,(depth-d)/2,44,h,d,fabric[(a+j*3)%6]!,shirt);
          }
        }
        if(b.drawer) {
          const dr=b.drawer;
          for(const [j,mark] of dr.marks.entries()) {
            const travel = active && o.opened && j===0 ? dr.setup.boxDepth*0.66 : 0;
            const y=t+dr.setup.height-mark.end, z=depth+travel;
            piece(x+dr.setup.reveal,y,z-t,dr.w,dr.h,t);
            piece(x+w*0.34,y+dr.h*0.72,z,w*0.32,10,16,brass);
            if(travel) {
              const bx=x+dr.setup.clearance, by=t+dr.setup.height-p.drawerHeight+dr.setup.vertical/2;
              const start=z-t-dr.setup.boxDepth, s=dr.setup.thickness;
              piece(bx,by,start,dr.box.width,dr.setup.bottom,dr.setup.boxDepth);
              for(const x0 of [bx,bx+dr.box.width-s])piece(x0,by+dr.setup.bottom,start,s,dr.box.side,dr.setup.boxDepth);
              for(const z0 of [start,z-t-s])piece(bx+s,by+dr.setup.bottom,z0,dr.box.between,dr.box.side,s);
            }
          }
        }
        const levels = [0,...b.shelves];
        for(const [j,y0] of levels.entries()){
          const y=y0+t;
          if(b.baskets) {
            const h=Math.min(b.gap*0.7,240);
            piece(x+16,y,15,w-32,h,depth-30,fabric[5],rounded);
            for(let k=1;k<7;k++)piece(x+20,y+h*k/7,depth-15,w-40,3,2,ink);
            piece(x+w*0.35,y+h*0.58,depth-14,w*0.3,h*0.14,6,ink,rounded);
          } else if(filled && b.kind==="shoes" && w>130) {
            const pairs=Math.max(1,Math.floor(w/245));
            const shoeW=Math.min(94,w/(pairs*2.7)),h=Math.min(95,b.gap*0.65),d=Math.min(290,depth*0.85);
            for(let k=0;k<pairs*2;k++){
              const sx=x+w*(k+0.5)/(pairs*2)-shoeW/2;
              piece(sx,y,depth-d-8,shoeW,h*0.22,d,fabric[0],rounded);
              piece(sx,y+h*0.2,depth-d-8,shoeW,h*0.47,d,fabric[(j%4)+1],rounded);
              piece(sx,y+h*0.4,depth-d,shoeW,h*0.6,d*0.5,fabric[(j%4)+1],rounded);
            }
          } else if(filled && b.kind==="shelves" && j%3!==2 && b.gap>80) {
            const h=Math.min(65,b.gap*0.24);
            for(let a=0;a<2+j%2;a++)piece(x+w*0.14,y+a*h,depth*0.24,w*0.72,h,depth*0.69,fabric[(a+j)%6],rounded);
          }
        }
      }
    }
    const shapeKey = input.shape + (isolated ? o.wall : "");
    if(lastShape!==shapeKey) {lastShape=shapeKey;view("home");}
    fit();
  }
  const ray = new T.Raycaster();
  let pointer: {id:number; x:number; y:number} | null = null;
  function down(e:PointerEvent) {pointer=e.isPrimary && e.button===0 ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;}
  function move(e:PointerEvent) {
    if(pointer && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>6) pointer=null;
  }
  function up(e:PointerEvent) {
    if(!pointer || e.pointerId!==pointer.id || Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>6)return;
    pointer=null;
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera);
    const hit=ray.intersectObjects(targets,false)[0];
    if(hit)pick(hit.object.userData.wall,hit.object.userData.index);
  }
  canvas.addEventListener("pointerdown",down);
  canvas.addEventListener("pointermove",move);
  canvas.addEventListener("pointerup",up);
  controls.addEventListener("change",draw);
  const observer=new ResizeObserver(fit);
  observer.observe(host);
  return {update,view,dispose(){
    observer.disconnect();controls.dispose();cancelAnimationFrame(frame);
    canvas.removeEventListener("pointerdown",down);canvas.removeEventListener("pointerup",up);
    canvas.removeEventListener("pointermove",move);
    for(const item of [cube,rounded,edge,cylinder,plane,shirt,grain,wood,outline,steel,ink,brass,amber,shadow,invisible,...fabric])item.dispose();
    renderer.dispose(); canvas.remove();
  }};
}
