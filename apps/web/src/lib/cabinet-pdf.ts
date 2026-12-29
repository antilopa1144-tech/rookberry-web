import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { SITE_CONFIG, type CabinetBoxResult } from "@kerfkit/core";

export async function cabinetPdf(box: CabinetBoxResult, plans: CabinetBoxResult["carcassNesting"][],
  steps: {title:string; note:string; ids:string[]}[]) {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(.13,.15,.15), honey=rgb(.98,.74,.43), pale=rgb(.93,.91,.86);
  const c = box.input;
  const mm = (n:number) => Number(n.toFixed(3));
  const size:[number,number] = c.marketStandard === "us" ? [612,792] : [595,842];
  function page(title:string) {
    const p = doc.addPage(size);
    p.drawText(SITE_CONFIG.name+"   /   CABINET     "+doc.getPageCount()+"     /     CUT LIST AND SHEETS IN MM", {x:38,y:size[1]-44,size:10,font:bold,color:ink});
    p.drawText(title,{x:38,y:size[1]-78,size:21,font:bold,color:ink});
    p.drawText("One cabinet. Verify stock, clearances, hardware templates and anchoring before cutting.",{x:38,y:24,size:9,font,color:ink});
    return p;
  }
  const p = page("Parts and assembly");
  let y = size[1]-108;
  function line(text:string,strong=false) {
    const f=strong ? bold : font;
    p.drawText(text,{x:38,y,font:f,size:Math.min(strong?12:10,515/f.widthOfTextAtSize(text,1)),color:ink});
    y-=strong?22:17;
  }
  line("Case   "+[c.widthMm,c.heightMm,c.depthMm].map(mm).join(" x ")+"    /    "+c.joinery.replace("_"," ")+"    /    "+c.backStyle.replace("_"," "),true);
  line("ID     Qty     Part     /     Width x length x thickness",true);
  box.allParts.forEach((v,i)=>line("#"+(i+1)+"      "+v.quantity+"      "+v.label+"    /    "+[v.widthMm,v.heightMm,v.thicknessGroup==="back"?c.backThicknessMm:c.materialThicknessMm].map(mm).join(" x ")));
  for (const [i,s] of steps.entries()) {
    y-=8;
    line((i+1)+"    "+s.title+"     /     "+box.allParts.flatMap((v,k)=>s.ids.includes(v.id)?["#"+(k+1)]:[]).join(", "),true);
    let row="";
    for(const word of s.note.replaceAll("″",'"').replaceAll("′","'").replaceAll("’","'").split(" ")) {
      if((row+" "+word).length>93){line(row);row="";}
      row+=(row?" ":"")+word;
    }
    line(row);
  }
  y-=8;
  line("Hardware and edging",true);
  for (const hw of box.hardwareMaterials) line(hw.purchaseCount+" "+hw.purchaseUnitLabel+"    /    "+hw.name);
  for (const [group,plan] of plans.entries()) {
    const {stockWidthMm:w,stockHeightMm:h,kerfMm}=plan.input;
    for(const [j,s] of plan.sheets.entries()) {
      const q=page((group?"Back":"Case and fronts")+"   /   Sheet "+(j+1)+" of "+plan.sheets.length);
      q.drawText([mm(w),mm(h)].join(" x ")+"    /    Kerf "+mm(kerfMm)+"    /    Waste "+s.wastePercent.toFixed(1)+"%",{x:38,y:size[1]-106,size:11,font,color:ink});
      const scale=Math.min(515/w,(size[1]-174)/h);
      const top=size[1]-132;
      q.drawRectangle({x:38,y:top-h*scale,width:w*scale,height:h*scale,color:pale});
      for (const part of s.placements) {
        const x=38+part.xMm*scale, y=top-(part.yMm+part.heightMm)*scale;
        const width=part.widthMm*scale,height=part.heightMm*scale;
        const id=box.allParts.findIndex(v=>v.id===part.partId)+1;
        q.drawRectangle({x,y,width,height,color:id%2?honey:rgb(.91,.8,.67),borderColor:ink,borderWidth:.5});
        const label="#"+id+(part.rotated?" R":"");
        const pt=Math.min(13,height*.7,width*.86/bold.widthOfTextAtSize(label,1));
        q.drawText(label,{x:x+(width-bold.widthOfTextAtSize(label,pt))/2,y:y+height/2-pt*.33,font:bold,size:pt,color:ink});
      }
      q.drawText("R = rotated 90 degrees. Numbers match page 1.",{x:38,y:43,font,size:9,color:ink});
    }
  }
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([new Uint8Array(await doc.save())],{type:"application/pdf"}));
  a.download="cabinet-workshop.pdf";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
