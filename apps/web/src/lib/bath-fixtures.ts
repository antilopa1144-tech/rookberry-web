import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {fixtureBounds,type BathRoom,type Fixture} from "@kerfkit/core";

export function createFixtures(){
  const root=new T.Group();
  const white=new T.MeshStandardMaterial({color:0xf9f8f2,roughness:.28});
  const bowl=new T.MeshStandardMaterial({color:0xcad7d5,roughness:.35});
  const chrome=new T.MeshStandardMaterial({color:0x9ca6ad,metalness:.45,roughness:.22});
  const black=new T.MeshStandardMaterial({color:0x27282b,roughness:.4});
  const wood=new T.MeshStandardMaterial({color:0xae7951});
  const oak=new T.MeshStandardMaterial({color:0xd9a579});
  const mirror=new T.MeshStandardMaterial({color:0x98bfd4,roughness:.12});
  const glass=new T.MeshStandardMaterial({color:0xa4d9e3,opacity:.22,transparent:true,depthWrite:false,side:T.DoubleSide});
  const box=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,3,.14);
  const ball=new T.SphereGeometry(.5,32,20),cylinder=new T.CylinderGeometry(.5,.46,1,24);
  const ring=new T.TorusGeometry(.42,.075,12,48).rotateX(Math.PI/2);
  const wire=new T.EdgesGeometry(box),orange=new T.LineBasicMaterial({color:0xffae34});
  function make(f:Fixture,i:number,active:boolean,b:BathRoom){
    const g=new T.Group(),bounds=fixtureBounds(f);
    g.position.set(f.x+bounds.w/2-b.width/2,f.lift-b.height/2+8,f.z+bounds.h/2-b.depth/2);
    g.rotation.y=f.turn*Math.PI/2;
    g.scale.set(f.w,f.h,f.d);root.add(g);
    function piece(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,geo:T.BufferGeometry=box){
      const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.userData.fixture=i;g.add(m);return m;
    }
    function tap(x:number,y:number,z:number,h:number){
      piece(chrome,x,y+h/2,z,.028,h,.049,cylinder);
      piece(chrome,x,y+h,z+.098,.03,.03,.23,round);
      piece(chrome,x,y+h-.02,z+.19,.028,.06,.044,cylinder);
    }
    if(f.kind==="Tub"||f.kind==="Sink"){
      const tub=f.kind==="Tub",y=tub ? .74:.81;
      if(tub){
        piece(white,0,.32,0,.98,.62,.97,round);
        piece(bowl,0,.56,0,.86,.06,.74,round);
      }else{
        piece(white,0,.37,-.1,.32,.74,.45,cylinder);
        piece(white,0,.685,0,.98,.23,.96,round);
        piece(bowl,0,.77,0,.8,.08,.72,round);
      }
      for(const s of [-1,1]){
        piece(white,s*.45,y,0,.10,tub ? .36:.13,.99,round);
        piece(white,0,y,s*.436,.86,tub ? .36:.13,.13,round);
      }
      piece(chrome,0,tub ? .60:.817,0,.043,.012,.07,cylinder);
      tap(tub?-.28:0,tub ? .91:.86,-.433,tub ? .075:.125);
    }else if(f.kind==="Shower"){
      piece(white,0,.024,0,1,.048,1,round);
      piece(chrome,0,.05,.1,.11,.004,.11,cylinder);
      for(const x of [-.49,.49]){
        piece(glass,x,.52,0,.009,.94,.98);
        for(const z of [-.49,.49])piece(black,x,.52,z,.021,.95,.021);
        piece(black,x,.99,0,.023,.012,1);
      }
      piece(glass,0,.52,.49,.98,.94,.009);
      piece(black,0,.99,.49,1,.012,.023);
      piece(black,.03,.52,.49,.012,.94,.014);
      piece(black,.09,.5,.51,.02,.15,.025);
      piece(chrome,-.36,.62,-.43,.026,.64,.026,cylinder);
      piece(chrome,-.36,.94,-.24,.025,.013,.41);
      piece(chrome,-.36,.923,-.06,.22,.022,.22,cylinder);
      piece(chrome,-.36,.42,-.42,.19,.04,.055,round);
    }else if(f.kind==="Toilet"){
      piece(white,0,.22,-.065,.68,.44,.62,round);
      piece(white,0,.39,.09,.99,.38,.81,ball);
      piece(white,0,.74,-.344,.94,.5,.31,round);
      piece(chrome,0,.995,-.34,.14,.012,.08,cylinder);
      piece(bowl,0,.559,.107,.82,.03,.63,ball);
      piece(white,0,.58,.107,.98,.48,.74,ring);
    }else if(f.kind==="Mirror"){
      piece(black,0,.5,0,1,1,.82,round);
      piece(mirror,0,.5,.42,.95,.96,.14,round);
      piece(white,-.414,.50,.495,.014,.85,.005);
    }else{
      const vanity=f.kind==="Vanity";
      piece(wood,0,.48,0,1,.96,.96);
      for(const s of [-1,1]){
        piece(oak,s*.249,.48,.485,.483,.938,.03);
        piece(black,s*.053,.55,.51,.019,.17,.025);
      }
      piece(vanity?white:wood,0,.98,0,1,.04,1);
    }
    if(active){
      const outline=new T.LineSegments(wire,orange);outline.position.y=.5;outline.scale.setScalar(1.015);g.add(outline);
    }
  }
  return {root,update(b:BathRoom,selected:number){
    root.clear();b.fixtures?.forEach((f,i)=>make(f,i,i===selected,b));
  },dispose(){
    for(const a of [white,bowl,chrome,black,wood,oak,mirror,glass,box,round,ball,cylinder,ring,wire,orange])a.dispose();
    root.clear();
  }};
}
