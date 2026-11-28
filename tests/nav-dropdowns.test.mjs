import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getEventListeners } from 'node:events';
import { transformSync } from 'esbuild';
const source=await readFile(new URL('../src/scripts/features/nav-dropdowns.ts',import.meta.url),'utf8');
const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'es2022'});
function fixture(size=1,empty=false){
  const document=new EventTarget(),animations=[];
  class Element extends EventTarget {
    constructor(){super();this.dataset={};this.attrs=new Map();this.classes=new Set();this.classList={contains:n=>this.classes.has(n),remove:n=>this.classes.delete(n),toggle:(n,value)=>value?this.classes.add(n):this.classes.delete(n)};}
    setAttribute(k,v){this.attrs.set(k,v);}removeAttribute(k){this.attrs.delete(k);}getAttribute(k){return this.attrs.get(k)??null;}hasAttribute(k){return this.attrs.has(k);}focus(){document.activeElement=this;}
  }
  const roots=Array.from({length:size},()=>{
    const root=new Element(),trigger=new Element(),menu=new Element(),links=empty?[]:[new Element(),new Element()];
    trigger.setAttribute('aria-expanded','false');menu.setAttribute('aria-hidden','true');menu.setAttribute('inert','');
    root.querySelector=s=>s==='[data-nav-dropdown-trigger]'?trigger:s==='[data-nav-dropdown-menu]'?menu:null;
    menu.querySelectorAll=()=>links;root.contains=n=>n===root||n===trigger||n===menu||links.includes(n);
    return Object.assign(root,{trigger,menu,links});
  });
  document.querySelectorAll=selector=>selector.includes('.open')?roots.filter(r=>r.classes.has('open')):roots;
  document.querySelector=selector=>document.querySelectorAll(selector)[0]??null;
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,document,require:name=>{
    assert.equal(name,'./editorial-motion');return {animateEditorialSurface:(...args)=>animations.push(args)};
  }});
  module.exports.initNavDropdowns();
  const press=(root,key)=>{const e=Object.assign(new Event('keydown',{cancelable:true}),{key});root.dispatchEvent(e);return e;};
  const click=root=>root.trigger.dispatchEvent(new Event('click'));
  return {document,roots,animations,press,click,again:()=>module.exports.initNavDropdowns(),close:module.exports.closeAllNavDropdowns};
}
test('click updates expanded/inert state immediately and opening another menu closes its sibling',()=>{
  const f=fixture(2),[a,b]=f.roots;f.click(a);
  assert.equal(a.trigger.getAttribute('aria-expanded'),'true');assert.equal(a.menu.hasAttribute('inert'),false);
  f.click(b);assert.equal(a.trigger.getAttribute('aria-expanded'),'false');assert.equal(a.menu.hasAttribute('inert'),true);
  assert.equal(b.trigger.getAttribute('aria-expanded'),'true');f.click(b);assert.equal(b.menu.getAttribute('aria-hidden'),'true');
});
test('ArrowDown opens at the first item and cycles without hijacking ordinary keys',()=>{
  const f=fixture(),r=f.roots[0];r.trigger.focus();assert.equal(f.press(r,'ArrowDown').defaultPrevented,true);
  assert.equal(f.document.activeElement,r.links[0]);f.press(r,'ArrowDown');assert.equal(f.document.activeElement,r.links[1]);
  f.press(r,'ArrowDown');assert.equal(f.document.activeElement,r.links[0]);assert.equal(f.press(r,'a').defaultPrevented,false);
});
test('ArrowUp opens at the last item; Home and End traverse only an open menu',()=>{
  const f=fixture(),r=f.roots[0];r.trigger.focus();assert.equal(f.press(r,'Home').defaultPrevented,false);assert.equal(r.classes.has('open'),false);
  f.press(r,'ArrowUp');assert.equal(f.document.activeElement,r.links[1]);f.press(r,'Home');assert.equal(f.document.activeElement,r.links[0]);
  f.press(r,'ArrowUp');assert.equal(f.document.activeElement,r.links[1]);f.press(r,'End');assert.equal(f.document.activeElement,r.links[1]);
});
test('Escape closes instantly and returns keyboard focus to the trigger',()=>{
  const f=fixture(),r=f.roots[0];f.press(r,'ArrowDown');
  f.document.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'}));
  assert.equal(r.classes.has('open'),false);assert.equal(f.document.activeElement,r.trigger);assert.equal(r.menu.hasAttribute('inert'),true);
});
test('Tab remains native and focus leaving the dropdown closes it without trapping focus',()=>{
  const f=fixture(),r=f.roots[0];f.click(r);assert.equal(f.press(r,'Tab').defaultPrevented,false);
  r.dispatchEvent(Object.assign(new Event('focusout'),{relatedTarget:r.links[0]}));assert.equal(r.classes.has('open'),true);
  const outside={};f.document.activeElement=outside;r.dispatchEvent(Object.assign(new Event('focusout'),{relatedTarget:outside}));
  assert.equal(r.classes.has('open'),false);assert.equal(f.document.activeElement,outside);
});
test('repeated page initialization creates neither duplicate local nor global handlers',()=>{
  const f=fixture();f.again();f.again();
  assert.equal(getEventListeners(f.document,'click').length,1);assert.equal(getEventListeners(f.document,'keydown').length,1);
  assert.equal(getEventListeners(f.roots[0].trigger,'click').length,1);assert.equal(getEventListeners(f.roots[0],'keydown').length,1);
});
test('menu links close before navigation; empty menus and unsupported motion never block controls',()=>{
  const f=fixture(),r=f.roots[0];f.click(r);r.links[0].dispatchEvent(new Event('click'));assert.equal(r.menu.hasAttribute('inert'),true);
  const e=fixture(1,true),emptyRoot=e.roots[0];assert.doesNotThrow(()=>e.click(emptyRoot));assert.equal(e.press(emptyRoot,'ArrowDown').defaultPrevented,false);
  assert.ok(f.animations.some(([,opening])=>opening===false));assert.doesNotMatch(source,/setTimeout|setInterval|requestAnimationFrame|fetch\(|localStorage/);
});
