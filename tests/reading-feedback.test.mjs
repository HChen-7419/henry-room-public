import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getEventListeners} from 'node:events';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import postcss from 'postcss';

const source=await readFile(new URL('../src/scripts/features/home-reading-feedback.ts',import.meta.url),'utf8');
const articleBrowser=await readFile(new URL('../src/components/ArticleBrowser.astro',import.meta.url),'utf8');
const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'es2022'});
test('article category navigation keeps the static browser hero instead of replaying its title entrance',()=>{
  assert.match(articleBrowser,/class="collection-hero article-browser-hero" transition:persist/);
});
function fixture({reduced=false,native=false,sectionPresent=true,filterPresent=true,resizeSupported=true}={}) {
  const cleanups=[], observers=[], resizes=[], animations=[], frames=new Map();
  let live=true,next=1,scheduled=0;
  class Node extends EventTarget {
    constructor(rect={left:0,top:0,width:0,height:0}) {
      super();this.rect=rect;this.classes=new Set();this.children=[];
      this.classList={add:v=>this.classes.add(v),remove:v=>this.classes.delete(v)};
      this.style={removeProperty:k=>{delete this.style[k];}};
    }
    setAttribute(k,v){this[k]=v;}
    append(n){this.children.push(n);n.parent=this;}
    remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
    getBoundingClientRect(){
      if(this.className!=='filter-indicator') return this.rect;
      const p=this.parent.rect;
      return this.visualRect||{
        left:p.left+(parseFloat(this.style.left)||0),top:p.top+(parseFloat(this.style.top)||0),
        width:parseFloat(this.style.width)||0,height:parseFloat(this.style.height)||0,
      };
    }
    animate(frames,options){
      const animation=Object.assign(new EventTarget(),{frames,options,cancelled:false,cancel(){this.cancelled=true;}});
      animations.push(animation);return animation;
    }
  }
  const chips=[new Node({left:20,top:900,width:60,height:44}),new Node({left:84,top:900,width:70,height:44})];
  chips.forEach(c=>{c.closest=()=>c;});
  const group=new Node({left:20,top:900,width:260,height:44});group.selected=chips[0];
  group.querySelector=()=>group.selected;
  const parts=Array.from({length:3},()=>new Node());
  const section=new Node({left:20,top:600,width:800,height:400});
  section.querySelectorAll=()=>parts;
  const body=new Node();
  body.querySelector=()=>sectionPresent?section:null;
  body.querySelectorAll=()=>filterPresent?[group]:[];
  const document=Object.assign(new EventTarget(),{hidden:false,createElement:()=>new Node()});
  const media=Object.assign(new EventTarget(),{matches:reduced});
  const pointer={matches:false};
  class Observer {
    constructor(fn){this.fn=fn;this.disconnected=false;observers.push(this);}
    observe(n){this.target=n;}
    disconnect(){this.disconnected=true;}
  }
  class Resize {
    constructor(fn){this.fn=fn;this.disconnected=false;resizes.push(this);}
    observe(n){this.target=n;}
    disconnect(){this.disconnected=true;}
  }
  const window=Object.assign(new EventTarget(),{innerHeight:900,IntersectionObserver:Observer,
    matchMedia:q=>q.includes('reduced-motion')?media:pointer});
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,Node,document,window,
    CSS:{supports:()=>native},IntersectionObserver:Observer,ResizeObserver:resizeSupported?Resize:undefined,
    requestAnimationFrame:fn=>{scheduled++;const id=next++;frames.set(id,fn);return id;},
    cancelAnimationFrame:id=>frames.delete(id),
  });
  module.exports.initHomeReadingFeedback(body,{current:()=>live,cleanup:fn=>cleanups.push(fn)});
  return {body,document,window,group,chips,parts,section,media,observers,resizes,animations,frames,
    get scheduled(){return scheduled;},get indicator(){return group.children[0];},
    select(index){group.selected=chips[index];const e=new Event('click');Object.defineProperty(e,'target',{value:chips[index]});group.dispatchEvent(e);},
    visible(value){observers[0].fn([{isIntersecting:value}]);},
    flush(){const tasks=[...frames.values()];frames.clear();tasks.forEach(fn=>fn());},
    dispose(){live=false;cleanups.forEach(fn=>fn());},
  };
}
test('touch gets an aria-hidden selection surface without installing pointer depth',()=>{
  const f=fixture();assert.equal(f.indicator['aria-hidden'],'true');
  assert.equal(f.indicator.style.width,'60px');assert.ok(f.group.classes.has('filter-travelling'));
  assert.equal(getEventListeners(f.body,'pointermove').length,0);
  assert.equal(f.scheduled,0);f.dispose();
});
test('selection changes immediately and FLIP travels from the previous measured position',()=>{
  const f=fixture();f.select(1);
  assert.equal(f.group.selected,f.chips[1]);assert.equal(f.indicator.style.left,'64px');
  assert.equal(f.animations.length,1);assert.equal(f.animations[0].options.duration,420);
  assert.match(f.animations[0].frames[0].transform,/translate\(-64px,0px\)/);f.dispose();
});
test('interrupted selections continue from the current visible position and cancel old work',()=>{
  const f=fixture();f.select(1);const first=f.animations[0];
  f.indicator.visualRect={left:54,top:900,width:65,height:44};f.select(0);
  assert.ok(first.cancelled);assert.match(f.animations[1].frames[0].transform,/translate\(34px,0px\)/);f.dispose();
});
test('partial article navigation moves the existing category indicator without a page swap',()=>{
  const f=fixture();f.group.selected=f.chips[1];
  f.group.dispatchEvent(new Event('article-browser:update'));
  assert.equal(f.animations.length,1);
  assert.equal(f.animations[0].options.duration,420);
  assert.match(f.animations[0].frames[0].transform,/translate\(-64px,0px\)/);
  f.dispose();
});
test('the initial ResizeObserver callback never cancels a running navigation FLIP',()=>{
  const f=fixture();f.select(1);const animation=f.animations[0];
  f.resizes[0].fn();
  assert.equal(animation.cancelled,false);
  assert.equal(f.animations.length,1);
  f.dispose();
});
test('resize and wrap changes realign the indicator without animating layout',()=>{
  const f=fixture();f.select(1);f.chips[1].rect={left:20,top:948,width:70,height:44};
  f.resizes[0].fn();assert.equal(f.indicator.style.left,'0px');assert.equal(f.indicator.style.top,'48px');
  assert.ok(f.animations[0].cancelled);assert.equal(f.animations.length,1);f.dispose();
});
test('hidden and reduced pages restore the original selected style instead of hiding the selection',()=>{
  const f=fixture();f.select(1);f.document.hidden=true;f.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.group.classes.size,0);assert.equal(f.group.selected,f.chips[1]);
  assert.ok(f.animations[0].cancelled);
  f.document.hidden=false;f.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(f.group.classes.has('filter-travelling'));
  f.media.matches=true;f.media.dispatchEvent(new Event('change'));assert.equal(f.group.classes.size,0);f.dispose();
});
test('reduced initial pages have no enhancements, observers, listeners or extra elements',()=>{
  const f=fixture({reduced:true});assert.equal(f.observers.length,0);assert.equal(f.indicator,undefined);
  assert.equal(f.resizes.length,0);assert.equal(f.scheduled,0);f.dispose();
});
test('native timeline support never installs the scroll fallback',()=>{
  const f=fixture({native:true});assert.equal(f.observers.length,0);
  assert.equal(getEventListeners(f.window,'scroll').length,0);f.dispose();
});
test('non-home pages have no scroll renderer; unsupported resize still leaves functional selection',()=>{
  const f=fixture({sectionPresent:false,resizeSupported:false});f.select(1);
  assert.equal(f.observers.length,0);assert.equal(f.animations.length,1);f.dispose();
});
test('the scroll fallback is idle offscreen and coalesces input into one pending frame',()=>{
  const f=fixture();f.window.dispatchEvent(new Event('scroll'));assert.equal(f.scheduled,0);
  f.visible(true);f.window.dispatchEvent(new Event('scroll'));f.window.dispatchEvent(new Event('resize'));
  assert.equal(f.scheduled,1);assert.equal(f.frames.size,1);f.flush();
  assert.ok(f.parts.every(p=>p.style.translate));assert.equal(f.frames.size,0);
  assert.equal(f.scheduled,1);f.dispose();
});
test('scroll is reversible, bounded and leaves cover text and reading geometry untouched',()=>{
  const f=fixture();f.visible(true);f.flush();const first=f.parts[1].style.translate;
  f.section.rect.top=-300;f.window.dispatchEvent(new Event('scroll'));f.flush();
  assert.notEqual(f.parts[1].style.translate,first);
  for(const part of f.parts) {
    assert.equal(part.style.transform,undefined);
    for(const value of part.style.translate.match(/-?[\d.]+/g)) assert.ok(Math.abs(Number(value))<=7);
  }
  f.dispose();
});
test('leaving viewport, backgrounding and reduced preference cancel frames and clear inline scroll state',()=>{
  const f=fixture();f.visible(true);f.flush();f.visible(false);
  assert.ok(f.parts.every(p=>!p.style.translate));
  f.visible(true);f.document.hidden=true;f.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.frames.size,0);
  f.document.hidden=false;f.media.matches=true;f.media.dispatchEvent(new Event('change'));
  assert.equal(f.frames.size,0);assert.ok(f.parts.every(p=>!p.style.translate));f.dispose();
});
test('disposal removes the indicator, cancels work and disconnects every page-owned resource',()=>{
  const f=fixture();f.visible(true);f.select(1);f.dispose();
  assert.equal(f.frames.size,0);assert.equal(f.indicator,undefined);
  assert.ok(f.observers[0].disconnected);assert.ok(f.resizes[0].disconnected);
  for(const [target,type] of [[f.group,'click'],[f.document,'visibilitychange'],[f.window,'scroll'],[f.window,'resize'],[f.media,'change']])
    assert.equal(getEventListeners(target,type).length,0);
});
test('home scroll artwork is natively supported, reduced-motion guarded and never a time loop',async()=>{
  const css=await readFile(new URL('../src/styles/home.css',import.meta.url),'utf8'),ast=postcss.parse(css);
  assert.match(css,/@supports \(animation-timeline: view\(\)\)/);
  ast.walkAtRules('keyframes',rule=>{
    if(rule.params.startsWith('room-')) rule.walkDecls(d=>assert.equal(d.prop,'translate'));
  });
  assert.doesNotMatch(source,/setInterval|setTimeout|preventDefault|fetch\(|localStorage|will-change/);
  assert.match(source,/if \(visible && !frame\)/);
});
