import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { SITE_CONFIG, type Wardrobe, type WardrobePlan, type wardrobeQuote } from "@kerfkit/core";

export async function downloadWardrobe(w: Wardrobe, plan: WardrobePlan, quote: ReturnType<typeof wardrobeQuote>, currency: string) {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(.13,.16,.17), tan = rgb(.8,.59,.36), muted = rgb(.35,.39,.39);
  const p = w.main;
  const mm = (v:number) => Number(v.toFixed(3));
  let page: PDFPage;
  let y=0;
  function sheet(title:string) {
    page = doc.addPage(currency==="USD" ? [612,792] : [595,842]);
    y=page.getHeight()-46;
    page.drawText(SITE_CONFIG.name + "   /   WARDROBE     +     " + w.shape.toUpperCase() + "     /     " + w.finish.toUpperCase(), {x:38,y,font:bold,size:10,color:muted});
    page.drawText(String(doc.getPageCount()).padStart(2,"0"),{x:532,y,font:bold,size:11,color:ink});
    y-=32;
    page.drawText(title,{x:38,y,font:bold,size:21,color:ink});
    y-=16;
    page.drawLine({start:{x:38,y},end:{x:550,y},thickness:2,color:tan});
    y-=23;
    page.drawText("Dimensions in mm. Verify stock, site measurements, hardware and anchoring before cutting.",{x:38,y:24,font:regular,size:9,color:muted});
  }
  function line(text:string, strong=false) {
    if(y<55) sheet("Details continued");
    const font=strong?bold:regular;
    const size=Math.min(strong?12:10,510/font.widthOfTextAtSize(text,1));
    page.drawText(text,{x:38,y,font,size,color:ink});
    y-=strong?21:17;
  }
  for(const run of plan.runs){
    sheet(run.wall+" wall   /   front elevation");
    line("Room width "+mm(p.width)+"    |    Height "+mm(p.height)+"    |    Panel depth "+mm(p.depth)+"    |    Thickness "+mm(p.thickness));
    if(w.shape!=="Straight") line("Room depth "+mm(w.length)+"    |    Each corner reserves "+mm(p.depth)+" on both adjoining walls.");
    line("Run width "+mm(run.input.width)+"    |    Side gap "+mm(p.sideGap)+" per end    |    Top gap "+mm(p.topGap));
    const scale=Math.min(490/run.input.width,245/run.plan.height);
    const ox=295-run.input.width*scale/2, oy=y-255;
    function rect(x:number,b:number,width:number,h:number,color=tan) {
      page.drawRectangle({x:ox+x*scale,y:oy+b*scale,width:width*scale,height:h*scale,color,borderWidth:0.35,borderColor:ink});
    }
    const t=p.thickness;
    rect(p.sideGap,0,t,run.plan.height);
    for(const [i,b] of run.plan.bays.entries()){
      rect(b.x+b.width,0,t,run.plan.height);
      for(const h of [0,...b.shelves,run.plan.height-t]) rect(b.x,h,b.width,t);
      for(const h of b.rods) rect(b.x+p.socket,h-4,b.rodLength,8,muted);
      const dr=b.drawer;
      if(dr)for(const m of dr.marks) rect(b.x+dr.setup.reveal,t+dr.setup.height-m.end,dr.w,dr.h,rgb(.91,.82,.7));
      page!.drawText(String(i+1),{x:ox+(b.x+b.width/2)*scale-3,y:oy-15,font:bold,size:10,color:ink});
    }
    y=oy-40;
    for(const [i,b] of run.plan.bays.entries()){
      if(y<117)sheet(run.wall+" wall   /   dimensions");
      line("Bay "+(i+1)+"    "+b.kind.toUpperCase()+"    /    "+mm(b.width)+" clear",true);
      if(b.rods.length)line("Rod lengths "+b.rods.length+" x "+mm(b.rodLength)+"    |    Center marks from floor "+b.rods.map(mm).join(", "));
      if(b.drawer)line("Inset fronts "+b.drawer.marks.length+" x "+mm(b.drawer.w)+" x "+mm(b.drawer.h)+"    |    Slide gap per side "+mm(p.slideGap));
      if(b.baskets)line("Basket openings "+b.baskets+" x "+mm(b.width)+" wide x "+mm(b.gap)+" high");
      if(b.shelves.length)line("Shelf undersides from floor   "+b.shelves.map(mm).join(", "));
    }
  }
  sheet("Workshop cut list");
  line("Grain locked along length. Uprights, tops, bases and fronts share case stock.");
  for(const g of plan.groups){
    if(y<120)sheet("Workshop cut list");
    line(g.label+"   /   "+mm(g.thickness)+" mm   /   "+(g.href ? g.sheets+" sheets of "+g.stock : "Oversize - check stock"),true);
    for(const part of g.parts){
      if(y<65){sheet("Workshop cut list");line(g.label+"   /   "+mm(g.thickness)+" mm",true);}
      line(part.quantity+" x   "+mm(part.widthMm)+" x "+mm(part.heightMm)+"     /     "+part.label);
    }
    y-=8;
  }
  sheet("Materials and hardware");
  line(plan.pieces+" panels    /    "+plan.rods+" rods    /    "+plan.drawers+" drawers    /    "+plan.baskets+" baskets",true);
  if(!plan.fits)line("Pricing unavailable. Check parts that exceed standard sheet sizes.",true);
  else {
    for(const row of quote.lines)line(row.label+"    x "+mm(row.qty)+"    /    "+(row.priced ? currency+" "+row.amount.toFixed(2) : "Unpriced"));
    line((quote.complete ? "Total" : "Priced items only")+"    "+currency+" "+quote.total.toFixed(2),true);
  }
  line("Excludes backs, doors, tax and installation. Rod cost uses net length.");
  const blob=new Blob([new Uint8Array(await doc.save())],{type:"application/pdf"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download="wardrobe-plan.pdf";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
