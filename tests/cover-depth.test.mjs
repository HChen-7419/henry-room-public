import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getEventListeners} from 'node:events';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source=await readFile(new URL('../src/scripts/features/cover-depth.ts',import.meta.url),'utf8');
const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'es2022'});
function fixture({reduced=false,fine=true,hidden=false,control=false}={}) {
  class Node extends EventTarget {
    constructor(cover=false){super();this.cover=cover;this.classes=new Set();this.properties=new Map();this.parent=null;
      this.classList={add:v=>this.classes.add(v),remove:v=>this.classes.delete(v)};
      this.style={setProperty:(k,v)=>this.properties.set(k,v),removeProperty:k=>this.properties.delete(k)};
    }
    closest(selector){return this.cover?this:this.parent?.closest(selector)??null;}
    contains(node){return node===this||node?.parent===this;}
    matches(){return !!this.disabled;}
    getBoundingClientRect(){return{left:50,top:100,width:200,height:100};}
  }
  const body=new Node(), covers=[new Node(true),new Node(true)];
  covers.forEach(c=>c.parent=body);
  const child=new Node();child.parent=covers[0];
  const document=Object.assign(new EventTarget(),{hidden});
  const media=Object.assign(new EventTarget(),{matches:reduced});
  const pointer=Object.assign(new EventTarget(),{matches:fine});
  const frames=new Map(),cleanups=[];let next=1,live=true,scheduled=0,cancelled=0;
  const module={exports:{}};
  const window=Object.assign(new EventTarget(),{matchMedia:q=>q.includes('reduced-motion')?media:pointer});
  vm.runInNewContext(code,{module,exports:module.exports,Node,document,
    window,
    requestAnimationFrame:fn=>{scheduled++;const id=next++;frames.set(id,fn);return id;},
    cancelAnimationFrame:id=>{cancelled++;frames.delete(id);},
  });
  module.exports[control?'initControlMagnet':'initCoverDepth'](body,{current:()=>live,cleanup:fn=>cleanups.push(fn)});
  const event=(type,target=covers[0],values={})=>{
    const e=new Event(type);Object.defineProperties(e,Object.fromEntries(Object.entries({target,pointerType:'mouse',clientX:150,clientY:150,relatedTarget:null,...values}).map(([k,value])=>[k,{value}])));
    body.dispatchEvent(e);
  };
  return{Node,body,covers,child,document,window,media,pointer,frames,event,
    get scheduled(){return scheduled;},get cancelled(){return cancelled;},
    flush(){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());},
    expire(){live=false;},
    dispose(){live=false;cleanups.forEach(fn=>fn());},
  };
}
test('cover depth remains completely idle without pointer movement',()=>{
  const f=fixture();assert.equal(f.frames.size,0);assert.equal(f.scheduled,0);
  assert.equal(f.covers[0].properties.size,0);f.dispose();
});
test('every tag-cloud link uses the same bounded attraction and releases on keyboard focus',()=>{
  const f=fixture({control:true}),tag=f.covers[0];
  tag.closest=selector=>selector.includes('.tags-page .tag-cloud a')?tag:null;
  f.event('pointermove',tag,{clientX:50,clientY:100});f.flush();
  assert.equal(tag.properties.get('--magnet-x'),'-7px');
  f.event('pointermove',tag,{clientX:250,clientY:200});f.flush();
  assert.equal(tag.properties.get('--magnet-x'),'7px');
  f.event('focusin',tag);assert.equal(tag.properties.size,0);assert.equal(tag.classes.size,0);f.dispose();
});
test('the top navigation logo and its punctuation share stable bounded magnet feedback',()=>{
  const f=fixture({control:true}),logo=f.covers[0];let reads=0;
  logo.closest=selector=>selector.includes('.nav .brand')?logo:null;
  logo.getBoundingClientRect=()=>{reads++;return{left:50,top:100,width:200,height:100};};
  f.event('pointermove',f.child,{clientX:50,clientY:100});f.flush();
  assert.equal(logo.properties.get('--magnet-x'),'-7px');
  assert.equal(logo.properties.get('--magnet-y'),'-5px');
  f.event('pointermove',logo,{clientX:250,clientY:200});f.flush();
  assert.equal(logo.properties.get('--magnet-x'),'7px');
  assert.equal(logo.properties.get('--magnet-y'),'5px');
  assert.equal(reads,1);
  f.event('pointerout',logo,{relatedTarget:f.body});
  assert.equal(logo.properties.size,0);assert.equal(logo.classes.size,0);f.dispose();
});
test('the logo uses magnetic return timing rather than the old hover lift, retaining its real home link',async()=>{
  const css=await readFile(new URL('../src/styles/public-interactions.css',import.meta.url),'utf8');
  const nav=await readFile(new URL('../src/components/Nav.astro',import.meta.url),'utf8');
  assert.match(css,/\.nav \.brand,\.btn,\.footer-links a/);
  assert.match(css,/transform 650ms var\(--ease-interaction\)/);
  assert.match(css,/:is\(\.nav \.brand,\.btn,\.footer-links a,\.footer-brand,\.home-intro-links a,\.tags-page \.tag-cloud a\)\.magnet-active \{[^}]*transition-duration: 140ms/);
  assert.doesNotMatch(css,/\.brand:hover/);
  assert.match(nav,/<a href=\{home\} class="brand">Henry<span>。<\/span><\/a>/);
  assert.match(nav,/const home = localizePath\('\/', locale\)/);
});
test('friend cards share cover depth, measure a stable origin once, and release all tilt state',()=>{
  const f=fixture(),card=new f.Node();card.parent=f.body;
  card.closest=selector=>selector==='.friend-card'?card:null;
  let reads=0;card.getBoundingClientRect=()=>{reads++;return{left:50,top:100,width:200,height:100};};
  f.event('pointermove',card,{clientX:50,clientY:100});f.flush();
  assert.ok(card.classes.has('cover-depth'));
  assert.equal(card.properties.get('--depth-yaw'),'-9deg');
  f.event('pointermove',card,{clientX:250,clientY:200});f.flush();
  assert.equal(card.properties.get('--depth-yaw'),'9deg');assert.equal(reads,1);
  f.event('pointerout',card,{relatedTarget:f.body});
  assert.equal(card.properties.size,0);assert.equal(card.classes.size,0);f.dispose();
});
test('floating covers and friend cards share theme-aware offset shadows and keyboard affordances',async()=>{
  const css=await readFile(new URL('../src/styles/public-interactions.css',import.meta.url),'utf8');
  assert.match(css,/:is\(\.art-cover,\.friend-card\)\.cover-depth/);
  assert.match(css,/box-shadow: var\(--shadow-lift\)/);
  assert.match(css,/\[data-theme="dark"\] body\.public-site \{ --shadow-lift:/);
  assert.match(css,/\.friend-card:focus-within/);
  assert.match(css,/box-shadow 400ms ease/);
});
test('pointer bursts share one frame and use latest coordinates with bounded tilt',()=>{
  const f=fixture();f.event('pointermove',f.child,{clientX:100,clientY:120});
  f.event('pointermove',f.child,{clientX:900,clientY:-900});
  assert.equal(f.frames.size,1);assert.equal(f.scheduled,1);f.flush();
  assert.equal(f.covers[0].properties.get('--depth-yaw'),'9deg');
  assert.equal(f.covers[0].properties.get('--depth-pitch'),'7deg');
  assert.equal(f.frames.size,0);assert.equal(f.scheduled,1);f.dispose();
});
test('switching covers cancels pending work and clears the old inline state',()=>{
  const f=fixture();f.event('pointermove');f.flush();
  assert.ok(f.covers[0].classes.has('cover-depth'));f.event('pointermove');
  f.event('pointermove',f.covers[1]);assert.equal(f.cancelled,1);
  assert.equal(f.covers[0].properties.size,0);assert.equal(f.covers[0].classes.size,0);
  assert.ok(f.covers[1].classes.has('cover-depth'));assert.equal(f.frames.size,1);f.dispose();
});
test('hovering the text of an article drives its cover across the whole row',()=>{
  const f=fixture(), row=new f.Node(), text=new f.Node();
  row.rect={left:50,top:100,width:800,height:160};
  row.getBoundingClientRect=()=>row.rect;
  row.querySelector=()=>f.covers[0];
  text.closest=selector=>selector==='.art-cover'?null:row;
  text.parent=row;
  f.event('pointermove',text,{clientX:450,clientY:180});f.flush();
  assert.ok(f.covers[0].classes.has('cover-depth'));
  assert.equal(parseFloat(f.covers[0].properties.get('--depth-yaw')),0);
  assert.equal(parseFloat(f.covers[0].properties.get('--depth-pitch')),0);
  f.event('pointerout',text,{relatedTarget:text});
  assert.ok(f.covers[0].classes.has('cover-depth'));
  f.event('pointerout',text,{relatedTarget:f.body});assert.equal(f.covers[0].classes.size,0);
  f.dispose();
});
test('moving between a cover and its child does not reset it; leaving does',()=>{
  const f=fixture();f.event('pointermove');f.flush();
  f.event('pointerout',f.covers[0],{relatedTarget:f.child});
  assert.ok(f.covers[0].classes.has('cover-depth'));
  f.event('pointerout',f.covers[0],{relatedTarget:f.body});
  assert.equal(f.covers[0].properties.size,0);assert.equal(f.covers[0].classes.size,0);f.dispose();
});
test('reduced motion and coarse pointers do not install a pointer renderer',()=>{
  for(const options of [{reduced:true},{fine:false}]){
    const f=fixture(options);f.event('pointermove');assert.equal(f.scheduled,0);
    assert.equal(getEventListeners(f.body,'pointermove').length,0);
  }
});
test('touch input never transforms a cover or intercepts reading controls',()=>{
  const f=fixture();f.event('pointermove',f.covers[0],{pointerType:'touch'});
  assert.equal(f.frames.size,0);assert.equal(f.covers[0].classes.size,0);f.dispose();
});
test('hidden pages clear work and resume only in response to fresh pointer input',()=>{
  const f=fixture();f.event('pointermove');f.document.hidden=true;
  f.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.frames.size,0);assert.equal(f.covers[0].classes.size,0);
  f.event('pointermove');assert.equal(f.frames.size,0);
  f.document.hidden=false;f.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.frames.size,0);f.event('pointermove');assert.equal(f.frames.size,1);f.dispose();
});
test('a background initialization keeps no scheduled work and is ready after becoming visible',()=>{
  const f=fixture({hidden:true});f.event('pointermove');assert.equal(f.scheduled,0);
  f.document.hidden=false;f.event('pointermove');assert.equal(f.frames.size,1);f.dispose();
});
test('preference changes cancel work and an expired page cannot paint late',()=>{
  const f=fixture();f.event('pointermove');f.media.matches=true;
  f.media.dispatchEvent(new Event('change'));assert.equal(f.frames.size,0);
  f.media.matches=false;f.event('pointermove');f.expire();f.flush();
  assert.equal(f.covers[0].properties.size,0);assert.equal(f.covers[0].classes.size,0);f.dispose();
});
test('page disposal clears styles, a pending frame and every registered listener',()=>{
  const f=fixture();f.event('pointermove');f.dispose();
  assert.equal(f.frames.size,0);assert.equal(f.covers[0].classes.size,0);
  for(const [target,type] of [[f.body,'pointermove'],[f.body,'pointerout'],[f.document,'visibilitychange'],[f.media,'change'],[f.pointer,'change']])
    assert.equal(getEventListeners(target,type).length,0);
  f.event('pointermove');assert.equal(f.frames.size,0);
});
test('pointer depth cannot add timers, network, persistence, permanent layers or prevented clicks',()=>{
  assert.doesNotMatch(source,/setInterval|setTimeout|fetch\(|localStorage|sessionStorage|will-change|preventDefault|stopPropagation/);
  // Shared input renderer, instantiated independently for cover depth and controls.
  assert.equal((source.match(/requestAnimationFrame\(/g)||[]).length,1);
});
test('magnetic controls follow the pointer in both directions within 7/5px bounds',()=>{
  const f=fixture({control:true});f.event('pointermove',f.child,{clientX:50,clientY:100});f.flush();
  assert.equal(f.covers[0].properties.get('--magnet-x'),'-7px');
  assert.equal(f.covers[0].properties.get('--magnet-y'),'-5px');
  assert.ok(f.covers[0].classes.has('magnet-active'));
  f.event('pointermove',f.child,{clientX:250,clientY:200});f.flush();
  assert.equal(f.covers[0].properties.get('--magnet-x'),'7px');
  assert.equal(f.covers[0].properties.get('--magnet-y'),'5px');f.dispose();
});
test('magnetic origin is measured once so the moving control never chases its own geometry',()=>{
  const f=fixture({control:true});let reads=0;
  f.covers[0].getBoundingClientRect=()=>{reads++;return{left:50,top:100,width:200,height:100};};
  f.event('pointermove');f.flush();f.event('pointermove');f.flush();
  assert.equal(reads,1);assert.equal(f.scheduled,2);assert.equal(f.frames.size,0);f.dispose();
});
test('disabled controls, touch and coarse pointers retain their ordinary interaction',()=>{
  const f=fixture({control:true});f.covers[0].disabled=true;f.event('pointermove');assert.equal(f.scheduled,0);
  f.covers[0].disabled=false;f.event('pointermove',f.child,{pointerType:'touch'});assert.equal(f.scheduled,0);f.dispose();
  const coarse=fixture({control:true,fine:false});coarse.event('pointermove');assert.equal(coarse.scheduled,0);
});
test('pressing, keyboard focus, scrolling and window blur reset magnetic translation',()=>{
  for(const [owner,type] of [['body','pointerdown'],['body','focusin'],['window','scroll'],['window','resize'],['window','blur']]){
    const f=fixture({control:true});f.event('pointermove');f.flush();f[owner].dispatchEvent(new Event(type));
    assert.equal(f.covers[0].properties.size,0);assert.equal(f.covers[0].classes.size,0);f.dispose();
  }
});
test('a control disabled between input and its next paint cannot retain a magnetic state',()=>{
  const f=fixture({control:true});f.event('pointermove');f.covers[0].disabled=true;f.flush();
  assert.equal(f.covers[0].classes.size,0);assert.equal(f.covers[0].properties.size,0);f.dispose();
});
