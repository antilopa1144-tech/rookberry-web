import {describe,it,expect} from "vitest";
import * as core from "../src";

// The public defaults provide the same SI inputs to each display format.
// Inventory is explicit so naming changes cannot silently reduce coverage.
const engines = ("Asphalt BaseboardTrim CabinetBox Concrete Countertop Deck Drywall Fence Flooring Framing Gutter Hvac Insulation Landscape Lighting Masonry Paint PaverPatio Roofing Room3d RoomProject Siding Stair Tile Wallpaper WireGauge").split(" ");
const scenarios = ["tight","recommended","safe"];
const quantities = r => (r.materials ?? r.combinedMaterials ?? []).map(m=>[m.id, m.purchaseCount]);
function verify(result, label) {
  const visited = new Set();
  function walk(obj,path) {
    if(typeof obj==="number" && !Number.isFinite(obj)) throw Error(label+" "+path+" = "+obj);
    if(!obj || typeof obj!=="object" || visited.has(obj))return;
    visited.add(obj);
    if ("purchaseCount" in obj && (!(obj.purchaseCount >= 0) || obj.defaultUnitPrice > 0)) throw Error(label+" "+path+" invalid purchase");
    for(const k in obj) walk(obj[k],path+"."+k);
  }
  walk(result,"result");
}
describe.each(engines)("numeric consistency %s", name=>{
  const init=core["createDefault"+name+"Input"], run=core["compute"+name+(name==="Stair"?"s":"")];
  for(const market of ["us","uk","eu"]) {
    it(market+" SI quantities survive unit changes, scenarios and input boundaries",()=>{
      const raw = init(market,"metric");
      const mode="wasteMode" in raw ? "wasteMode" : "scenario";
      for(const scenario of (mode in raw ? scenarios : ["recommended"])) {
        const draft={...raw,[mode]:scenario};
        const r=run(draft);
        verify(r,scenario);
        for(const unitSystem of ["imperial_frac","imperial_dec"]) {
          const alt=run({...draft,unitSystem});
          expect(quantities(alt)).toEqual(quantities(r));
        }
      }
      for(const [key,v] of Object.entries(raw)) {
        if(typeof v!=="number" || !/Mm$|Count$|^coats$|^loadAmps$|^voltage$|^pitchRisePer12$/.test(key)) continue;
        for(const x of [0, v + .01, 120001]) {
          if(key==="coats" || key==="conductorCount")continue;
          verify(run({...raw,[key]:x}),name+" "+key+" "+x);
        }
      }
    });
  }
});
