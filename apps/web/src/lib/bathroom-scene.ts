import {createFixtures} from "./bath-fixtures";
import * as T from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import type {BathRoom,BathPlan,BathRect} from "@kerfkit/core";

export function bathroomScene(host:HTMLElement,pick:(name:string,id:number)=>void,select:(i:number)=>void,move:(i:number,x:number,z:number)=>void){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  const canvas=renderer.domElement;
  canvas.setAttribute("aria-label","Rotate the bathroom or select a tile");
  host.appendChild(canvas);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,100000);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.maxPolarAngle=Math.PI/2;orbit.minZoom=.65;orbit.maxZoom=6;
  const light=new T.DirectionalLight(0xfff3e5,1.9);
  light.position.set(4,8,3);
  scene.add(light,new T.HemisphereLight(0xffffff,0xccc6c3,1.75));
  const texture=document.createElement("canvas");
  texture.width=texture.height=256;
  const ctx=texture.getContext("2d")!;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);
  for(let n=0;n<165;n++){
    ctx.strokeStyle="rgba(88,72,65,.045)";
    ctx.lineWidth=.5+(n%7);
    ctx.beginPath();
    for(let i=0;i<260;i+=3)ctx.lineTo(i,((n*63)%460)-180+i*.6+10*Math.sin(i/30+n)+2*Math.cos(i*3+n));
    ctx.stroke();
  }
  const map=new T.CanvasTexture(texture);map.colorSpace=T.SRGBColorSpace;
  const fixtures=createFixtures();scene.add(fixtures.root);
  let shown=true;
  function furnish(b:BathRoom,selected:number,visible:boolean){
    shown=visible;fixtures.update(b,selected);draw();
  }
  const cube=new T.BoxGeometry(),stone=new T.MeshStandardMaterial({roughness:.45,map});
  const grout=new T.MeshStandardMaterial({color:0x58544e});
  const edge=new T.LineBasicMaterial({color:0x342f2b,transparent:true,opacity:.43});
  const groups=new Map<string,T.Group>();
  const targets:T.InstancedMesh[]=[];
  let extent=3000,frame=0,mode="Room";
  function draw(){
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      for(const [key,g] of groups){
        const normal=new T.Vector3(0,0,1).applyQuaternion(g.quaternion);
        g.visible=mode==="Room"?(key==="Floor"||normal.dot(camera.position)>0):key===mode;
      }
      fixtures.root.visible=shown&&(mode==="Room"||mode==="Floor");
      renderer.render(scene,camera);
    });
  }
  function fit(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const current=groups.get(mode);
    const span=current?Math.max(current.userData.h*Math.min(1,w/h),current.userData.w*Math.min(1,h/w))*.56:extent*.575;
    camera.right=span*Math.max(1,w/h);camera.left=-camera.right;
    camera.top=span*Math.max(1,h/w);camera.bottom=-camera.top;
    camera.updateProjectionMatrix();renderer.setSize(w,h);draw();
  }
  function view(name:string){
    mode=name;camera.zoom=1;orbit.enableRotate=mode!=="Floor";
    orbit.target.set(0,0,0);
    const group=groups.get(name);
    if(group){
      orbit.target.copy(group.position);
      camera.position.copy(new T.Vector3(0,0,20000).applyQuaternion(group.quaternion)).add(orbit.target);
      if(name==="Floor")camera.position.z+=1;
    }else camera.position.set(9000,13500,16000);
    orbit.update();fit();
  }
  function zoom(n:number){camera.zoom=T.MathUtils.clamp(camera.zoom*n,.65,6);camera.updateProjectionMatrix();draw();}
  function clear(){
    for(const g of groups.values()){
      g.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();if(o instanceof T.LineSegments)o.geometry.dispose();});
      scene.remove(g);
    }
    groups.clear();targets.length=0;
  }
  function update(b:BathRoom,plan:BathPlan,cuts:boolean,selected:number){
    const previous=groups.get(mode)?.position;
    clear();
    const W=b.width,D=b.depth,H=b.height;
    extent=Math.hypot(W,D,H);
    for(const f of plan.faces){
      const floor=f.wall==="Floor";
      if(f.side==="Main"){
        const group=new T.Group();
        if(floor){group.position.y=-H/2;group.rotation.x=-Math.PI/2;}
        else if(f.wall==="Back")group.position.z=-D/2;
        else if(f.wall==="Front"){group.position.z=D/2;group.rotation.y=Math.PI;}
        else {const sign=f.wall==="Left"?1:-1;group.position.x=-sign*W/2;group.rotation.y=sign*Math.PI/2;}
        group.userData={w:f.w,h:f.h};groups.set(f.wall,group);scene.add(group);
      }
      const root=groups.get(f.wall);
      if(!root)continue;
      const plane=new T.Group();root.add(plane);
      const o=f.opening;
      const wallWidth=f.wall==="Left"||f.wall==="Right"?D:W;
      if(o){
        const x=o.x+o.w/2-wallWidth/2,y=o.y+o.h/2-H/2;
        plane.position.set(x,y,-o.depth/2);
        if(f.side==="Rear")plane.position.z=-o.depth;
        else if(f.side==="Head"||f.side==="Sill"){
          const sign=f.side==="Head"?1:-1;
          plane.position.y+=sign*o.h/2;plane.rotation.x=sign*Math.PI/2;
        }else{
          const sign=f.side==="East"?1:-1;
          plane.position.x+=sign*o.w/2;plane.rotation.y=-sign*Math.PI/2;
        }
      }
      const count=f.cells.reduce((n,c)=>n+c.parts.length,0);
      const mesh=new T.InstancedMesh(cube,stone,count);
      const ids:number[]=[];mesh.userData={ids,name:f.name};
      plane.add(mesh);targets.push(mesh);
      const lines:number[]=[];
      const dimensions=(p:BathRect)=>[p.x+p.w/2-f.w/2,p.y+p.h/2-f.h/2] as const;
      for(const a of f.base){
        const slab=new T.Mesh(cube,grout);
        slab.scale.set(a.w,a.h,18);slab.position.set(...dimensions(a),-9);plane.add(slab);
      }
      const matrix=new T.Matrix4();
      for(const cell of f.cells){
        const color=new T.Color(cell.id===selected?"#ffce48":cuts?(cell.whole?"#498e82":"#ff8b38"):(floor?b.floor:b.wall).color);
        color.offsetHSL(0,0,Math.sin(cell.id*97)*.024);
        for(const a of cell.parts){
          const [x,y]=dimensions(a);
          mesh.setMatrixAt(ids.length,matrix.makeScale(a.w,a.h,8).setPosition(x,y,4));
          mesh.setColorAt(ids.length,color);ids.push(cell.id);
          const l=x-a.w/2,r=x+a.w/2,d=y-a.h/2,t=y+a.h/2;
          const v=cell.blank;
          if(Math.abs(a.y-v.y)<1e-6)lines.push(l,d,8.2,r,d,8.2);
          if(Math.abs(a.x+a.w-v.x-v.w)<1e-6)lines.push(r,d,8.2,r,t,8.2);
          if(Math.abs(a.y+a.h-v.y-v.h)<1e-6)lines.push(r,t,8.2,l,t,8.2);
          if(Math.abs(a.x-v.x)<1e-6)lines.push(l,t,8.2,l,d,8.2);
        }
      }
      if(f.side==="Main")for(const a of plan.valid.filter(o=>o.wall===f.wall)){
        const l=a.x-f.w/2,r=l+a.w,d=a.y-f.h/2,t=d+a.h;
        lines.push(l,d,9,r,d,9,r,d,9,r,t,9,r,t,9,l,t,9,l,t,9,l,d,9);
      }
      const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(lines,3));
      plane.add(new T.LineSegments(geo,edge));
    }
    const target=groups.get(mode);
    if(previous&&target){
      camera.position.add(target.position.clone().sub(previous));
      orbit.target.copy(target.position);orbit.update();
    }
    fit();
  }
  const ray=new T.Raycaster();
  let start:PointerEvent|null=null;
  let drag:{id:number;index:number;x:number;y:number}|null=null;
  function down(e:PointerEvent){
    start=e.isPrimary?e:null;
    if(!start||!fixtures.root.visible)return;
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera);
    const hit=ray.intersectObjects(fixtures.root.children,true).find(h=>h.object.userData.fixture!==undefined);
    if(!hit)return;
    const index=hit.object.userData.fixture;
    if(mode==="Floor"){
      select(index);start=null;
      drag={id:e.pointerId,index,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    }
  }
  function pointerMove(e:PointerEvent){
    if(!drag||drag.id!==e.pointerId)return;
    const unit=2*camera.right/(camera.zoom*canvas.clientWidth);
    move(drag.index,(e.clientX-drag.x)*unit,(e.clientY-drag.y)*unit);
    drag.x=e.clientX;drag.y=e.clientY;
  }
  function cancel(){drag=null;start=null;}
  function up(e:PointerEvent){
    if(drag){cancel();return;}
    if(!start||start.pointerId!==e.pointerId||Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>6)return;
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera);
    if(fixtures.root.visible){
      const fixtureHit=ray.intersectObjects(fixtures.root.children,true).find(h=>h.object.userData.fixture!==undefined);
      if(fixtureHit){select(fixtureHit.object.userData.fixture);return;}
    }
    const hit=ray.intersectObjects(targets.filter(m=>m.parent?.parent?.visible),false)[0];
    if(hit&&hit.instanceId!==undefined)pick(hit.object.userData.name,hit.object.userData.ids[hit.instanceId]);
  }
  canvas.addEventListener("pointermove",pointerMove);canvas.addEventListener("pointercancel",cancel);
  canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointerup",up);
  const observer=new ResizeObserver(fit);observer.observe(host);orbit.addEventListener("change",draw);
  view("Room");
  return {update,view,zoom,furnish,dispose(){
    fixtures.dispose();canvas.removeEventListener("pointermove",pointerMove);canvas.removeEventListener("pointercancel",cancel);
    observer.disconnect();orbit.dispose();cancelAnimationFrame(frame);clear();
    cube.dispose();stone.dispose();map.dispose();grout.dispose();edge.dispose();renderer.dispose();canvas.remove();
  }};
}
