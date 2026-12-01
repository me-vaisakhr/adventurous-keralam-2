import {createSession, restore, advance, acceptInput, interact, snapshot, heightAt, acceptScenery} from "./bridge/model.mjs";
import {enableIrrigation, setFloodedFields} from "./bridge/water-depth.mjs";
import {enableEstatePilot} from "./bridge/terrain-chunks.mjs";
import {stopAtLivestock} from "./bridge/livestock-contact.mjs";

enableIrrigation(true);
enableEstatePilot(true);
const saveKey = "adventurous-keralam-estate-v1";
let session = createSession();
try {
  const saved = localStorage.getItem(saveKey);
  if (saved) session = restore(JSON.parse(saved));
} catch (error) { console.warn("Unable to restore this browser save", error); }
let animals = [], proxies = [], lastAnimals = 0, accumulator = 0, sinceSave = 0;
function save() {
  try { localStorage.setItem(saveKey, JSON.stringify(snapshot(session))); }
  catch (error) { console.warn("Unable to save progress", error); }
}
window.addEventListener("pagehide", save);
window.KeralamSimulation = {
  send(raw) {
    const m = JSON.parse(raw);
    switch (m.type) {
      case "input": acceptInput(session, m.controls); break;
      case "scenery": if (acceptScenery(session,m.obstacles)) proxies=m.obstacles; break;
      case "animals": animals=m.contacts; lastAnimals=performance.now(); break;
      case "paddy-water": setFloodedFields(m.depths,m.channelRise,m.drawdown); break;
      case "broken-panel": {
        const proxy=proxies[m.index];
        if (proxy?.kind !== "wall" || proxy.disabled || typeof proxy.brush !== "boolean") break;
        const matches=b=>b && ["minX","maxX","minZ","maxZ"].every(key=>b[key]===proxy.box[key]);
        if (proxy.brush) session.brushBoxes=session.brushBoxes.filter(b=>!matches(b));
        else session.collisionObjects=session.collisionObjects.filter(o=>!matches(o.box));
        proxy.disabled=true;
        break;
      }
      case "action": interact(session,m.action); save(); break;
      case "shutdown": save(); break;
    }
  },
  tick(delta) {
    accumulator += Math.min(delta,0.15);
    while (accumulator >= 1/60) {
      const before=session.jeep;
      advance(session,1/60);
      if (animals.length && performance.now()-lastAnimals<350) stopAtLivestock(before,session.jeep,animals,heightAt);
      accumulator-=1/60;
    }
    sinceSave+=delta;
    if (sinceSave>=5) { save(); sinceSave=0; }
    return JSON.stringify({...snapshot(session),voxelRevision:-1,sentUnixMs:Date.now()});
  }
};
