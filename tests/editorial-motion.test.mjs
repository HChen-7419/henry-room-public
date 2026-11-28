import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getEventListeners } from 'node:events';
import { transformSync } from 'esbuild';

const source = await readFile(new URL('../src/scripts/features/editorial-motion.ts', import.meta.url), 'utf8');
const { code } = transformSync(source, {loader:'ts',format:'cjs',target:'es2022'});
function fixture({reduced=false,supported=true,size=3,nested=false,inView=false,kind='row'}={}) {
  const media = new EventTarget(); media.matches=reduced;
  const document = new EventTarget(); document.hidden=false;
  const observers=[], cleanups=[];
  let live=true;
  class Animation extends EventTarget {
    constructor(frames,options) { super(); this.frames=frames; this.options=options; this.cancelled=false; this.finished=false; }
    cancel() { this.cancelled=true; this.dispatchEvent(new Event('cancel')); }
    finish() { this.finished=true; this.dispatchEvent(new Event('finish')); }
  }
  const targets=Array.from({length:size},(_,i)=>({
    index:i, visible:false, animations:[],
    getBoundingClientRect:()=>({top:inView?100:1200,bottom:inView?200:1300}),
    closest:()=>null,
    matches:selector=>kind==='row' && selector.includes('.ed-card') || kind==='panel' && selector.includes('.now-panel') || kind==='footer' && selector.includes('.footer-brand-block'),
    contains:node=>nested && i===0 && node.index===1,
    classList:{add(){},contains(){return false;}},
    animate(frames,options) { const a=new Animation(frames,options); this.animations.push(a); return a; },
  }));
  const reveal={classList:{add(value){ this.value=value; }}};
  const body=Object.assign(new EventTarget(),{animate:supported?()=>{}:undefined,querySelectorAll:selector=>selector==='.reveal'?[reveal]:targets});
  document.body=body;
  targets.forEach(target=>target.ownerDocument=document);
  class IO {
    constructor(callback,options){this.callback=callback;this.options=options;this.observed=[];this.unobserved=[];this.disconnected=false;observers.push(this);}
    observe(node){this.observed.push(node);}
    unobserve(node){this.unobserved.push(node);}
    disconnect(){this.disconnected=true;}
  }
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,window:{innerHeight:900,matchMedia:()=>media,IntersectionObserver:IO},document,IntersectionObserver:IO,Set});
  module.exports.initEditorialMotion(body,{current:()=>live,cleanup:fn=>cleanups.push(fn)});
  const deliver=(nodes=targets,intersecting=true)=>observers[0].callback(nodes.map(target=>({target,isIntersecting:intersecting})));
  return {media,document,body,targets,reveal,observers,deliver,surface:module.exports.animateEditorialSurface,dispose(){live=false;cleanups.forEach(fn=>fn());}};
}
test('reduced motion leaves content visible without creating any observer or animation',()=>{
  const f=fixture({reduced:true});
  assert.equal(f.reveal.classList.value,'visible');assert.equal(f.observers.length,0);
  assert.equal(f.targets.flatMap(t=>t.animations).length,0);
});
test('older browsers retain readable static content without an animation polyfill',()=>{
  const f=fixture({supported:false});assert.equal(f.observers.length,0);
  assert.equal(f.reveal.classList.value,'visible');
});
test('only 64 independent surfaces are observed and nested content is not double animated',()=>{
  const f=fixture({size:100,nested:true});assert.equal(f.observers[0].observed.length,64);
  assert.ok(!f.observers[0].observed.includes(f.targets[1]));
});
test('offscreen reading rows use visible finite lift with a capped reading-order stagger',()=>{
  const f=fixture({size:8});f.deliver();
  const animations=f.targets.flatMap(t=>t.animations);
  assert.equal(animations.length,8);
  animations.forEach((a,index)=>{
    assert.equal(a.options.iterations,1);assert.equal(a.options.duration,650);
    assert.equal(a.options.delay,Math.min(index*70,210));
    assert.equal(a.frames[0].transform,'translateY(24px)');
    assert.deepEqual(Object.keys(a.frames[0]).sort(),['opacity','transform']);
    assert.equal(a.frames[1].opacity,1);
    assert.equal(a.options.fill,'backwards');
  });
  assert.equal(f.observers[0].disconnected,true);
});
test('offscreen content is never hidden and surfaces run only once on first intersection',()=>{
  const f=fixture();f.deliver(f.targets,false);
  assert.equal(f.targets[0].animations.length,0);
  f.deliver([f.targets[0]]);f.deliver([f.targets[0]]);
  assert.equal(f.targets[0].animations.length,1);assert.equal(f.observers[0].unobserved.length,1);
});
test('a background tab starts no animations',()=>{
  const f=fixture();f.document.hidden=true;f.deliver();
  assert.equal(f.targets.flatMap(t=>t.animations).length,0);
  assert.equal(f.observers[0].disconnected,true);
});
test('page disposal cancels active work, disconnects observers and removes listeners',()=>{
  const f=fixture();f.deliver([f.targets[0]]);f.dispose();
  assert.equal(f.targets[0].animations[0].cancelled,true);
  assert.equal(f.observers[0].disconnected,true);
  assert.equal(getEventListeners(f.document,'visibilitychange').length,0);
  assert.equal(getEventListeners(f.media,'change').length,0);
  f.deliver();assert.equal(f.targets[1].animations.length,0);
});
test('switching reduced motion on cancels current motion and blocks later entry animations',()=>{
  const f=fixture();f.deliver([f.targets[0]]);f.media.matches=true;f.media.dispatchEvent(new Event('change'));
  assert.equal(f.targets[0].animations[0].cancelled,true);f.deliver();
  assert.equal(f.targets[1].animations.length,0);
});
test('finished animations are released and backgrounding finishes only active animations',()=>{
  const f=fixture();f.deliver([f.targets[0],f.targets[1]]);
  const [first,second]=f.targets.slice(0,2).map(t=>t.animations[0]);
  first.finish();f.document.hidden=true;f.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(second.finished,true);f.dispose();
  assert.equal(first.cancelled,false);assert.equal(second.cancelled,false);
});
test('motion cannot add idle loops, persistence, requests, layout animation or permanent hidden styles',()=>{
  assert.doesNotMatch(source,/requestAnimationFrame|setInterval|setTimeout|fetch\(|localStorage|will-change|style\.|infinite|filter:/);
  assert.match(source,/slice\(0, 96\)/);
  assert.match(source,/pending\.delete/);assert.match(source,/observer\.unobserve/);
});
test('fixed cover numbers coexist with unchanged global ordering and cover motifs in filtered collections',async()=>{
  const posts=await readFile(new URL('../src/lib/posts.ts',import.meta.url),'utf8');
  assert.match(posts,/b\.data\.pubDate\.getTime\(\) - a\.data\.pubDate\.getTime\(\)/);
  for(const name of ['../src/pages/tags/[tag].astro','../src/pages/collections/[slug].astro']){
    const page=await readFile(new URL(name,import.meta.url),'utf8');
    assert.match(page,/index=\{allPosts\.findIndex\(\(item\) => item\.id === post\.id\)\}/);
  }
  const cover=await readFile(new URL('../src/components/ArticleCover.astro',import.meta.url),'utf8');
  assert.match(cover,/articleIssue\(postKey\(post\)\)/);
  assert.match(cover,/<span class="art-index">NO\. \{issue\}<\/span>/);
});

 test('article cards show the issue inside the cover instead of a duplicate number column',async()=>{
  const card=await readFile(new URL('../src/components/EditorialCard.astro',import.meta.url),'utf8');
  assert.doesNotMatch(card,/class="ed-index"/);
  assert.match(card,/<ArticleCover post=\{post\} index=\{index\}/);
});

test('interactive surfaces cancel previous openings and close immediately without a late completion',()=>{
  const f=fixture(),element=f.targets[0];
  f.surface(element); const first=element.animations[0];
  assert.equal(first.options.duration,300);
  f.surface(element); assert.equal(first.cancelled,true);
  f.surface(element,false); assert.equal(element.animations[1].cancelled,true);
  assert.equal(element.animations.length,2);
});
test('interactive panels cannot animate after disposal, while hidden or with reduced motion',()=>{
  const f=fixture(),element=f.targets[0];
  f.document.hidden=true; f.surface(element); assert.equal(element.animations.length,0);
  f.document.hidden=false; f.media.matches=true; f.surface(element); assert.equal(element.animations.length,0);
  f.media.matches=false; f.dispose(); f.surface(element); assert.equal(element.animations.length,0);
  assert.equal(getEventListeners(f.body,'toggle').length,0);
});
test('refresh never moves already painted hero, feature copy or artwork',()=>{
  const f=fixture({inView:true});
  assert.equal(f.observers[0].observed.length,0);
  f.deliver();
  assert.equal(f.targets.flatMap(t=>t.animations).length,0);
  assert.equal(f.observers[0].disconnected,true);
});
test('below-fold reading rows move locally without horizontal convergence or layout animation',()=>{
  const f=fixture();f.deliver();
  for(const target of f.targets) {
    assert.equal(target.animations[0].frames[0].transform,'translateY(24px)');
    assert.ok(target.animations[0].options.delay<=210);
  }
});
test('public reveal hooks override legacy movement',async()=>{
  const css=await readFile(new URL('../src/styles/design-system.css',import.meta.url),'utf8');
  const rule=css.match(/html\.js body\.public-site \.reveal\s*\{([^}]+)\}/)?.[1];
  assert.ok(rule);
  assert.match(rule,/opacity:\s*1 !important/);
  assert.match(rule,/transform:\s*none/);
  assert.match(rule,/transition:\s*none/);
});
test('delayed interactive surfaces retain their start pose rather than flash back after delay',()=>{
  const f=fixture();f.surface(f.targets[0],true,120);
  assert.equal(f.targets[0].animations[0].options.fill,'backwards');
  assert.equal(f.targets[0].animations[0].options.delay,120);
});
test('an unavailable animation engine does not break panel controls or later UI initialization',()=>{
  const f=fixture();
  f.targets[0].animate=()=>{throw Error('not supported');};
  assert.doesNotThrow(()=>f.surface(f.targets[0]));
  assert.doesNotThrow(()=>f.deliver());
  assert.equal(f.targets[1].animations.length,1);
});
test('mobile dock order, Now destination and desktop search remain explicit',async()=>{
  const dock=await readFile(new URL('../src/components/BottomTab.astro',import.meta.url),'utf8');
  assert.deepEqual([...dock.matchAll(/label: copy\.(\w+)/g)].map(m=>m[1]),['navHome','navArticles','navAbout','navFriends','navNow']);
  assert.match(dock,/label: copy\.navNow, href: localizePath\('\/now\/', locale\)/);
  assert.doesNotMatch(dock,/tab-search|aria-label="搜索"/);
  const nav=await readFile(new URL('../src/components/Nav.astro',import.meta.url),'utf8');
  assert.match(nav,/label: copy\.navNow, href: now/);
  assert.match(nav,/id="search-btn"/);
});

test('section headings have a shorter and smaller gesture than the reading rows',()=>{
  const f=fixture({kind:'heading'});f.deliver();
  for(const target of f.targets){
    const a=target.animations[0];assert.equal(a.options.duration,500);
    assert.equal(a.frames[0].transform,'translateY(16px)');
    assert.equal(a.frames[1].opacity,1);
  }
});
test('Now panels use a depth gesture instead of repeating the list lift',()=>{
  const f=fixture({kind:'panel'});f.deliver();
  for(const target of f.targets){
    const a=target.animations[0];assert.equal(a.options.duration,500);
    assert.equal(a.frames[0].transform,'scale(.97)');
    assert.equal(a.frames[1].transform,'none');
  }
});
test('an explicit content change acknowledges immediately without moving the list',()=>{
  const f=fixture();f.surface(f.targets[0],true,0,'change');
  const a=f.targets[0].animations[0];assert.equal(a.options.duration,180);
  assert.deepEqual(Object.keys(a.frames[0]),['opacity']);assert.equal(a.options.delay,0);
});
test('menu links have a quiet fade within the already moving parent panel',()=>{
  const f=fixture();f.targets[0].closest=selector=>selector==='[role="menu"]'?{}:null;
  f.surface(f.targets[0]);const a=f.targets[0].animations[0];
  assert.equal(a.options.duration,180);assert.deepEqual(Object.keys(a.frames[0]),['opacity']);
});
test('the closing signature has its own horizontal gesture without moving the footer frame',()=>{
  const f=fixture({kind:'footer'});f.deliver();
  for(const target of f.targets){
    const a=target.animations[0];assert.equal(a.options.duration,850);
    assert.equal(a.frames[0].transform,'translateX(-18px)');
    assert.equal(a.frames[1].transform,'none');assert.equal(a.options.iterations,1);
  }
});
test('rapid scrolling cannot retain more than eight active surface animations or queue the rest',()=>{
  const f=fixture({size:64});f.deliver();
  assert.equal(f.targets.flatMap(t=>t.animations).length,8);
  assert.equal(f.observers[0].disconnected,true);
  f.targets.slice(0,8).forEach(t=>t.animations[0].finish());f.deliver();
  assert.equal(f.targets.flatMap(t=>t.animations).length,8);
});
