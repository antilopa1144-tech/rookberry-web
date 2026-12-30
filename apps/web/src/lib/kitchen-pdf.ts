import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { SITE_CONFIG, type Kitchen, type KitchenPlan } from "@kerfkit/core";

export async function kitchenPdf(k:Kitchen, plan:KitchenPlan){
  const doc=await PDFDocument.create();
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const font=await doc.embedFont(StandardFonts.Helvetica);
  const ink=rgb(.13,.16,.15),wood=rgb(.92,.77,.57),sage=rgb(.72,.81,.76);
  const mm=(n:number)=>Number(n.toFixed(3));
  const size:[number,number]=k.market==="us"?[612,792]:[595,842];
  let page:PDFPage,y=0;
  function start(title:string){
    page=doc.addPage(size);y=size[1]-45;
    page.drawText(SITE_CONFIG.name+"   /   KITCHEN     "+doc.getPageCount()+"      /      MM     /     "+k.shape.toUpperCase(),{x:36,y,size:10,font:bold,color:ink});
    y-=32;
    page.drawText(title,{x:36,y,size:20,font:bold,color:ink});
    page.drawText("Verify measurements, supports, hardware clearances, openings and seam allowances before cutting.",{x:36,y:24,size:9,font,color:ink});
    y-=28;
  }
  function line(text:string,strong=false){
    if(y<55)start("Continued");
    page.drawText(text,{x:36,y,size:strong?11:10,font:strong?bold:font,color:ink});
    y-=strong?21:17;
  }
  start("Base cabinet plan");
  line("Overall   "+[plan.width,Math.max(plan.length,plan.topDepth),plan.totalHeight].map(mm).join(" x ")+"    /    "+plan.items.length+" modules    /    "+plan.pieces+" cuts");
  const scale=Math.min(510/plan.width,270/plan.length);
  for(const [i,m] of plan.items.entries()){
    if(m.row==="Upper") continue;
    const back=m.row==="Back";
    const x=36+(back?m.x:m.row==="Left"?0:plan.width-m.depth)*scale;
    const w=(back?m.unit.width:m.depth)*scale,h=(back?m.depth:m.unit.width)*scale;
    const bottom=y-h-(back?0:m.x)*scale;
    page!.drawRectangle({x,y:bottom,width:w,height:h,color:m.blind?wood:sage,borderColor:ink,borderWidth:.6});
    page!.drawText(String(i+1),{x:x+w/2-5,y:bottom+h/2-3,font:bold,size:Math.min(11,w*.6,h*.6),color:ink});
  }
  y-=plan.length*scale+28;
  line("Modules    /    width x height x depth    /    fronts    /    shelves",true);
  plan.items.forEach((m,i)=>line((i+1)+"   "+m.key+"    /    "+[m.unit.width,m.height,m.depth].map(mm).join(" x ")+"    /    "+m.unit.face+"    /    "+m.unit.shelves));
  line("Upper bottom elevation "+mm(k.height+k.top+k.gap)+"    /    Plinth "+mm(plan.kick)+"    /    Front overhang "+mm(k.overhang));
  const h=plan.hardware;
  line(h.hinges+" hinges    /    "+h.pulls+" pulls    /    "+h.tracks+" bypass kits    /    "+h.pins+" shelf pins");
  start("Worktops    /    "+plan.material);
  line("Thickness "+mm(k.top)+"    /    Gross "+mm(plan.gross)+" m2    /    Net "+mm(plan.net)+" m2    /    Square butt joints",true);
  for(const top of plan.tops)line(top.key+"    /    "+mm(top.length)+" x "+mm(top.depth)+"    /    start "+mm(top.x)+" from "+(top.row==="Back"?"left":"back")+" wall");
  line("Rectangular openings    /    dimensions from the start of each piece and its wall edge",true);
  line("Back pieces run left to right. Returns run away from the back wall. Vertical top rails at openings.");
  line("Confirm templates, radii, edge margins, support and clearances before fabrication.");
  for(const v of plan.holes)line(v.partId+"   /   "+v.module+"   /   "+v.kind+"   "+mm(v.width)+" x "+mm(v.depth)+"   /   Start "+mm(v.along)+"   /   Wall "+mm(v.back));
  for(const group of plan.groups){
    const l=group.layout;
    const {stockWidthMm:w,stockHeightMm:d}=l.input;
    for(const [i,s] of l.sheets.entries()){
      start(group.name+"    /    Sheet "+(i+1)+" of "+l.totalSheets);
      line([w,d,group.thickness].map(mm).join(" x ")+"    /    Kerf "+mm(k.kerf)+"    /    Waste "+s.wastePercent.toFixed(1)+"%");
      const z=Math.min(514/d,300/w);
      for(const [j,p] of s.placements.entries()){
        const x=36+p.yMm*z,b=y-(p.xMm+p.widthMm)*z;
        const a=p.heightMm*z,c=p.widthMm*z;
        page!.drawRectangle({x,y:b,width:a,height:c,color:j%2?wood:sage,borderWidth:.4,borderColor:ink});
        for(const cut of plan.holes.filter(v=>v.partId===p.partId)){
          page!.drawRectangle({x:x+cut.along*z,y:b+c-(cut.back+cut.depth)*z,width:cut.width*z,height:cut.depth*z,color:rgb(.65,.84,.9),borderColor:ink,borderWidth:.6});
        }
        const label=String(j+1),pt=Math.min(11,c*.75,a*.75/bold.widthOfTextAtSize(label,1));
        page!.drawText(label,{x:x+(a-bold.widthOfTextAtSize(label,pt))/2,y:b+c/2-pt*.35,font:bold,size:pt,color:ink});
      }
      y-=w*z+25;
      line("Position    /    part    /    cut size on sheet    /    R = rotated",true);
      s.placements.forEach((p,j)=>line((j+1)+"    "+p.label+"    /    "+mm(p.widthMm)+" x "+mm(p.heightMm)+(p.rotated?"    R":"")));
    }
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([new Uint8Array(await doc.save())],{type:"application/pdf"}));
  link.download="kitchen-workshop.pdf";link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),4000);
}
