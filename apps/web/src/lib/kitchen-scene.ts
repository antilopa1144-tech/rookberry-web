import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { worktops, type Kitchen, type KitchenPlan } from "@kerfkit/core";
type Options={ k:Kitchen;plan:KitchenPlan;finish:string;selected:string;inside:boolean;open:boolean;bare:boolean };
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

export function createKitchenScene(host: HTMLElement, pick: (key:string) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "Rotatable kitchen. Select a section or use the controls below.");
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
  const grain=texture(), edge=new T.EdgesGeometry(cube);
  const targets:T.Mesh[]=[];
  const oak=new T.MeshStandardMaterial({map:grain,color:0xdfb580});
  const door=new T.MeshStandardMaterial({roughness:.65});
  const speckle=document.createElement("canvas");
  speckle.width=speckle.height=256;
  const ctx=speckle.getContext("2d")!;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);
  for(let i=0;i<4500;i++){
    ctx.fillStyle="rgba(64,58,50,"+(.08+.27*Math.sin(i)**2)+")";
    ctx.fillRect((i*47)%256,128+127*Math.sin(i*.17),1+i%3,1+i%2);
  }
  const flecks=new T.CanvasTexture(speckle);
  flecks.colorSpace=T.SRGBColorSpace;
  const stone=new T.MeshStandardMaterial({color:0xf2eee3,roughness:.36});
  const steel=new T.MeshStandardMaterial({color:0xb1bdc3,metalness:.35,roughness:.3});
  const glass=new T.MeshStandardMaterial({color:0x17181c,roughness:.13});
  const rimGeo=new T.TorusGeometry(.5,.018,6,40).rotateX(Math.PI/2);
  const brass=new T.MeshStandardMaterial({color:0xcfa45c,metalness:.26});
  const dark=new T.MeshStandardMaterial({color:0x34312e});
  const hot=new T.MeshBasicMaterial({color:0xff9b35});
  const outline=new T.LineBasicMaterial({color:0x413526,transparent:true,opacity:.38});
  const floor=new T.MeshStandardMaterial({color:0x857a70});
  const tile=new T.MeshStandardMaterial({color:0xb6b0a4});
  const pot=new T.MeshStandardMaterial({color:0xad6449});
  const plant=new T.MeshStandardMaterial({color:0x5b8253});
  const round=new T.CylinderGeometry(.5,.46,1,24);
  const ball=new T.SphereGeometry(.5,12,8);
  let extent=3000,lastShape="",current:Options|undefined;
  let frame=0;
  function draw() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera); });
  }
  function fit() {
    const w=host.clientWidth, h=host.clientHeight;
    if (!w || !h) return;
    const base=current?.plan;
    const half = base ? Math.max((base.totalHeight*.54+base.length*.35)*Math.min(1,w/h), Math.hypot(base.width,base.length)*.545*Math.min(1,h/w)) : extent*.62;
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
      else if (current?.k.shape==="Straight") camera.position.set(5800,3600,17000);
      else camera.position.set(current?.plan.left && !current.plan.right ? 7500 : -5300,10300,16000);
    }
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function update(o:Options) {
    current=o;
    root.clear();targets.length=0;
    const {plan:p,k}=o;
    const {width:w,length:l,totalHeight:h,t,r}=p;
    const L=Math.max(l,p.topDepth);
    extent=Math.max(w*1.04,L,h*1.12);
    root.position.set(-w/2,-h/2,-L/2);
    door.color.set(o.finish);
    stone.color.setHex(worktops[p.material].color);
    stone.map=p.material==="Oak"?grain:p.material==="Granite"||p.material==="Quartz"?flecks:null;
    stone.needsUpdate=true;
    function group(row:string){
      const g=new T.Group();
      if(row==="Left")g.rotation.y=Math.PI/2;
      if(row==="Right"){g.rotation.y=-Math.PI/2;g.position.x=w;}
      root.add(g);return g;
    }
    function box(g:T.Group,x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material,key="",geometry:T.BufferGeometry=cube,stroke=false){
      const m=new T.Mesh(geometry,mat);
      m.scale.set(a,b,c);m.position.set(x+a/2,y+b/2,z+c/2);g.add(m);
      if(stroke)m.add(new T.LineSegments(edge,outline));
      if(key){m.userData.key=key;targets.push(m);}
      return m;
    }
    box(root,0,-12,0,w,12,L,floor);
    for(let i=0;i<w;i+=300) box(root,i,0,0,1.8,1,L,dark);
    if(!o.inside){
      const y=k.height+k.top;
      for(let x=0;x<w;x+=200)for(let j=0;j<4;j++)box(root,x,y+j*k.gap/4,-9,Math.min(w-x,200)-2,k.gap/4-2,9,tile,"",cube,true);
      for(const top of p.tops){
        const g=group(top.row);
        const x=top.row==="Left"?-top.x-top.length:top.x;
        const dir=top.row==="Left"?-1:1;
        const holes=p.holes.filter(v=>v.partId===top.key&&v.valid)
          .map(v=>({...v,s:dir===1?v.along:top.length-v.along-v.width})).sort((a,b)=>a.s-b.s);
        let cursor=0;
        for(const v of holes){
          const X=x+v.s,Z=v.back,A=v.width,B=v.depth;
          box(g,x+cursor,k.height,0,v.s-cursor,k.top,top.depth,stone);
          box(g,X,k.height,0,A,k.top,Z,stone);
          box(g,X,k.height,Z+B,A,k.top,top.depth-Z-B,stone);
          cursor=v.s+A;
          if(o.bare||v.kind==="Custom"){
            for(const z of [Z-3,Z+B])box(g,X,y,z,A,2,3,hot,v.module);
            for(const a of [X-3,X+A])box(g,a,y,Z,3,2,B,hot,v.module);
            continue;
          }
          if(v.kind==="Sink"){
            for(const z of [Z-6,Z+B-4])box(g,X-6,y,z,A+12,5,10,steel,v.module);
            for(const a of [X-6,X+A-4])box(g,a,y,Z,10,5,B,steel,v.module);
            box(g,X,y-175,Z,A,4,B,steel,v.module);
            for(const z of [Z,Z+B-3])box(g,X,y-175,z,A,175,3,steel,v.module);
            for(const a of [X,X+A-3])box(g,a,y-175,Z,3,175,B,steel,v.module);
            box(g,X+A/2-23,y-170,Z+B/2-23,46,3,46,dark,v.module,round);
            if(Z>65){
              box(g,X+A/2-15,y,Z-50,30,255,30,steel,v.module,round);
              box(g,X+A/2-12,y+232,Z-35,24,24,155,steel,v.module);
              box(g,X+A/2-12,y+195,Z+96,24,42,24,steel,v.module,round);
            }
          }else{
            box(g,X-6,y,Z-6,A+12,9,B+12,glass,v.module);
            for(const a of [.25,.75])for(const b of [.24,.7]){
              const radius=Math.min(A,B)*(a===.25 && b===.7 ? .19 : .165);
              box(g,X+A*a-radius,y+9,Z+B*b-radius,radius*2,2,radius*2,steel,v.module,rimGeo);
            }
          }
        }
        box(g,x+cursor,k.height,0,top.length-cursor,k.top,top.depth,stone);
        box(g,x,k.height,0,1.5,k.top+1,top.depth,dark);
      }
      if(!p.holes.length){
      const x=p.start+p.span*.55;
      box(root,x,y,93,128,134,128,pot,"",round);
      for(let i=0;i<7;i++){
        const a=i*2.39;
        const leaf=box(root,x+25+60*Math.sin(a),y+105,125+40*Math.cos(a),72,145+i*9,55,plant,"",ball);
        leaf.rotation.z=-Math.sin(a)*.8;
      }
    }
    }
    for(const m of p.items){
      if(o.bare&&!o.inside&&m.row==="Upper")continue;
      const {key,row,unit:u,height:H,depth:D}=m;
      const g=group(row),W=u.width;
      const x=row==="Left"?-m.x-W:m.x;
      g.translateX(x);g.position.y=m.y;
      const kick=row==="Upper"?0:p.kick;
      const active=o.selected===key;
      const part=(x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material=oak)=>box(g,x,y,z,a,b,c,mat,key,cube,true);
      part(0,0,0,t,H,D);part(W-t,0,0,t,H,D);
      part(t,kick,0,W-2*t,t,D);
      part(t,kick+t,0,W-2*t,H-kick-2*t,6);
      if(kick){
        part(t,0,D-65,W-2*t,kick,t,dark);
        const rail=k.market==="us"?101.6:100;
        if(u.opening)for(const z of [0,D-t])part(t,H-rail,z,W-2*t,rail,t);
        else for(const z of [0,D-rail])part(t,H-t,z,W-2*t,t,rail);
      }else part(t,H-t,0,W-2*t,t,D);
      for(let i=1;i<=u.shelves;i++)part(t+1,kick+t/2+(H-kick-2*t)*i/(u.shelves+1),6,W-2*t-2,t,D-18);
      if(m.blind){
        const left=m.blind==="Left";
        part(left?r:W-p.offset,kick+r,D,p.offset-r,m.doorHeight,t,door);
        part(left?k.depth:W-k.depth-t,kick+r,D+t,t,m.doorHeight,p.offset-D-t,door);
      }
      const sliding=u.face==="Sliding";
      for(let i=0;i<m.count&&!o.inside;i++){
        const right=i===1||m.blind==="Left";
        const a=m.blind==="Left"?p.offset+r:i?W-r-m.door:r;
        const z=D+(sliding&&!i?t+4:0);
        const y=kick+(H-kick-m.doorHeight)/2;
        const face=new T.Group();g.add(face);
        face.position.set(a+(right?m.door:0),y,z);
        const dx=right?-m.door:0;
        box(face,dx,0,0,m.door,m.doorHeight,t,door,key,cube,true);
        const px=sliding?(i?m.door-35:25):right?25:m.door-35;
        box(face,dx+px,kick?m.doorHeight-170:50,t,11,120,sliding?1:24,sliding?dark:brass,key);
        if(active&&o.open){
          if(sliding){if(!i)face.position.x+=W-2*r-m.door;}
          else face.rotation.y=right?1.38:-1.38;
        }
      }
      if(active){
        for(const x of [0,W-10])box(g,x,kick,D+t+26,10,H-kick,6,hot);
        box(g,0,kick,D+t+26,W,13,6,hot);
      }
    }
    if(lastShape!==k.shape){lastShape=k.shape;view("home");}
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
    if(hit)pick(hit.object.userData.key);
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
    for(const item of [cube,edge,grain,flecks,oak,door,stone,steel,glass,rimGeo,brass,dark,hot,outline,floor,tile,pot,plant,round,ball])item.dispose();
    renderer.dispose(); canvas.remove();
  }};
}
