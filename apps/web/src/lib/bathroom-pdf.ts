import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {fixtureBounds,checkFixtures,SITE_CONFIG,type BathRoom,type BathPlan} from "@kerfkit/core";

export async function exportBathroom(room:BathRoom,plan:BathPlan,us:boolean){
  if(plan.errors.length)return;
  const doc=await PDFDocument.create();
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const font=await doc.embedFont(StandardFonts.Helvetica);
  const ink=rgb(.13,.16,.15),cut=rgb(.98,.75,.49),whole=rgb(.68,.84,.79);
  const mm=(n:number)=>Number(n.toFixed(3));
  const size:[number,number]=us?[612,792]:[595,842];
  function sheet(title:string){
    const p=doc.addPage(size);
    let y=size[1]-44;
    function line(text:string,strong=false,pt=strong?12:10){
      const f=strong?bold:font;
      p.drawText(text,{x:38,y,font:f,size:Math.min(pt,515/f.widthOfTextAtSize(text,1)),color:ink});
      y-=pt+9;
    }
    line(SITE_CONFIG.name+"   /   BATHROOM     "+doc.getPageCount()+"      /      ALL DIMENSIONS IN MM",true,10);
    line(title,true,21);
    p.drawText("Layout estimate. Confirm measurements, joints and fixtures on site before cutting.",{x:38,y:24,size:9,font,color:ink});
    return {p,line};
  }
  const {line}=sheet("Room and order summary");
  line("Width x depth x height     "+[room.width,room.depth,room.height].map(mm).join(" x "),true);
  for(const a of plan.totals){
    const f=a.name==="Floor"?room.floor:room.wall;
    line(a.name+"    /    "+mm(a.area)+" m2    /    "+a.whole+" whole + "+a.cut+" cut",true);
    line(mm(f.w)+" x "+mm(f.h)+"   /   "+mm(f.gap)+" joint   /   "+(f.offset?"1/"+f.offset+" stagger":"Grid")+"   /   "+(f.center?"Centered":"Edge start")+"   /   "+f.box+" tiles per box");
    line(a.scenarios.map(s=>"+"+s.extra+"% spare = "+s.boxes+" boxes").join("      "));
  }
  line("One blank per occupied tile position. Allowance applied before rounding to boxes.");
  line("Openings    /    facing each wall from inside",true);
  for(const [i,o] of room.openings.entries()){
    line((i+1)+"   "+o.wall+" "+o.kind+"   /   "+mm(o.w)+" x "+mm(o.h)+"   /   Left "+mm(o.x)+"   /   Bottom "+mm(o.y)+(o.kind==="Niche"?"   /   Depth "+mm(o.depth):""));
  }
  line("Niche returns and rear included. Door and window reveals excluded.");
  if(room.fixtures?.length){
    const warnings=checkFixtures(room);
    for(let start=0;start<room.fixtures.length;start+=12){
      const {p,line}=sheet("Fixture placement");
      line("Origin at back left. X goes right, Z goes toward the front. Footprints include wall items.");
      line(warnings.length?"Placement conflicts: "+warnings.length+". Review the layout before use.":"Rectangular bounds only. Verify clearances, swing and connections separately.");
      const scale=Math.min(510/room.width,275/room.depth),top=size[1]-165;
      p.drawRectangle({x:38,y:top-room.depth*scale,width:room.width*scale,height:room.depth*scale,borderColor:ink,borderWidth:1});
      room.fixtures.forEach((f,i)=>{
        const a=fixtureBounds(f),x=38+a.x*scale,y=top-(a.y+a.h)*scale;
        if(a.x+a.w>room.width||a.y+a.h>room.depth)return;
        p.drawRectangle({x,y,width:a.w*scale,height:a.h*scale,color:f.lift?cut:whole,opacity:.7,borderWidth:.5,borderColor:ink});
        p.drawText(String(i+1),{x:x+a.w*scale/2-3,y:y+a.h*scale/2-3,size:9,font:bold,color:ink});
      });
      p.drawText("Item     /     W x D x H     /     X, Z     /     Height above floor     /     Facing",{x:38,y:320,size:11,font:bold,color:ink});
      room.fixtures.slice(start,start+12).forEach((f,i)=>{
        const label=(start+i+1)+" "+f.kind+"    /    "+[f.w,f.d,f.h].map(mm).join(" x ")+"    /    "+mm(f.x)+", "+mm(f.z)+"    /    "+mm(f.lift)+"    /    "+["Front","Right","Back","Left"][f.turn];
        p.drawText(label,{x:38,y:296-i*20,size:10,font,color:ink});
      });
    }
  }
  for(const f of plan.faces){
    const {p,line}=sheet(f.name+"    /    "+mm(f.w)+" x "+mm(f.h));
    line(mm(f.area)+" m2   /   "+f.cells.length+" tile positions   /   Green = whole   /   Amber = cut");
    line("Numbers match CSV tile IDs. Origin at lower left. White areas are openings.");
    const scale=Math.min(515/f.w,(size[1]-218)/f.h);
    const x0=38,y0=size[1]-160-f.h*scale;
    p.drawRectangle({x:x0,y:y0,width:f.w*scale,height:f.h*scale,borderColor:ink,borderWidth:.6});
    for(const c of f.cells){
      const largest=c.parts.reduce((a,b)=>a.w*a.h>b.w*b.h?a:b);
      for(const a of c.parts){
        const x=x0+a.x*scale,y=y0+a.y*scale,width=a.w*scale,height=a.h*scale;
        p.drawRectangle({x,y,width,height,color:c.whole?whole:cut});
        if(a===largest){
          const label=String(c.id),pt=Math.min(11,height*.62,width*.8/font.widthOfTextAtSize(label,1));
          if(pt>=4)p.drawText(label,{x:x+(width-font.widthOfTextAtSize(label,pt))/2,y:y+height/2-pt*.33,font,size:pt,color:ink});
        }
      }
    }
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([new Uint8Array(await doc.save())],{type:"application/pdf"}));
  link.download="bathroom-layout.pdf";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);
}
