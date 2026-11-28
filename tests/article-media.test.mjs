import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const root = new URL('../', import.meta.url);
const source = await readFile(new URL('src/scripts/features/article-media.ts', root), 'utf8');
const compiled = transformSync(source, {loader:'ts',format:'cjs'}).code;
function fixture(setup = () => {}) {
  class Node extends EventTarget {
    constructor(kind) {
      super(); this.kind=kind; this.attrs=new Map(); this.tokens=new Set();
      this.style={overflow:''}; this.isConnected=true; this.focuses=0;
      this.alt=''; this.textContent=''; this.src=''; this.currentSrc=''; this.complete=false;
      this.classList={add:name=>this.tokens.add(name),remove:name=>this.tokens.delete(name),contains:name=>this.tokens.has(name)};
    }
    hasAttribute(name){return this.attrs.has(name);}
    setAttribute(name,value){this.attrs.set(name,String(value));}
    getAttribute(name){return this.attrs.get(name)??null;}
    removeAttribute(name){this.attrs.delete(name);if(name==='src')this.src='';}
    focus(){this.focuses++;}
    matches(){return this.kind==='image';}
    closest(selector){
      if(selector==='a, button')return this.linked?{}:null;
      if(selector==='#lightbox .lb-close')return this.kind==='close'?this:null;
      return this.kind==='image'?this:null;
    }
  }
  const document=new EventTarget(),win=new EventTarget(),body=new Node('body');
  const box=new Node('box'),large=new Node('large'),caption=new Node('caption'),close=new Node('close');
  const image=new Node('image');image.src='/fixture.webp';image.alt='Fixture <safe>';
  const images=[image],embeds=[],cleanups=[],controller=new AbortController();
  document.body=body;document.defaultView=win;body.ownerDocument=document;
  body.style.overflow='auto';
  body.querySelector=()=>box;body.querySelectorAll=selector=>selector.includes('iframe')?embeds:images;
  box.querySelector=selector=>selector==='img'?large:selector==='.lb-caption'?caption:close;
  const scope={signal:controller.signal,current:()=>!controller.signal.aborted&&body.isConnected,cleanup:fn=>cleanups.push(fn)};
  const module={exports:{}};
  vm.runInNewContext(compiled,{module,exports:module.exports});
  setup({Node, images, embeds});
  module.exports.initArticleMedia(body,scope);
  const fire=(target,type,properties={})=>{
    const event=new Event(type,{cancelable:true});
    for(const [key,value]of Object.entries(properties))Object.defineProperty(event,key,{value});
    target.dispatchEvent(event);return event;
  };
  return {Node,document,win,body,box,large,caption,close,image,images,embeds,
    click:target=>fire(body,'click',{target}),
    key:(key,target=image)=>fire(document,'keydown',{key,target}),
    fire,dispose:()=>{controller.abort();for(const fn of cleanups)fn();}};
}
test('article media defaults to lazy async images and keyboard-accessible previews',()=>{
  const f=fixture();
  assert.equal(f.image.loading,'lazy');assert.equal(f.image.decoding,'async');
  assert.equal(f.image.tabIndex,0);assert.equal(f.image.getAttribute('role'),'button');
  assert.equal(f.image.getAttribute('aria-label'),'查看大图：Fixture <safe>');
});
test('author-provided loading decoding roles and linked-image navigation remain intact',()=>{
  const f=fixture(({Node,images})=>{
    const img=new Node('image');
    img.linked=true;img.setAttribute('loading','eager');img.setAttribute('decoding','sync');img.setAttribute('role','img');
    images.push(img);
  });
  const img=f.images[1];
  assert.equal(img.loading,undefined);assert.equal(img.decoding,undefined);assert.equal(img.tabIndex,undefined);
  assert.equal(img.getAttribute('role'),'img');f.click(img);assert.equal(f.box.classList.contains('open'),false);
});
test('both successful and failed image loads finish without an invisible permanent placeholder',()=>{
  const f=fixture(({Node,images})=>{
    const second=new Node('image');second.complete=true;images.push(second);
  });
  f.image.dispatchEvent(new Event('error'));assert.equal(f.image.classList.contains('loaded'),true);
  assert.equal(f.images[1].classList.contains('loaded'),true);
});
test('preview uses the selected responsive source and text caption without markup insertion',()=>{
  const f=fixture();f.image.currentSrc='/fixture-2x.webp';f.click(f.image);
  assert.equal(f.large.src,'/fixture-2x.webp');assert.equal(f.caption.textContent,'Fixture <safe>');
  assert.equal(f.box.getAttribute('aria-hidden'),'false');assert.equal(f.close.focuses,1);
  assert.equal(f.body.style.overflow,'hidden');
});
test('close button clears the image reference and caption, restores scroll and focus',()=>{
  const f=fixture();f.click(f.image);f.click(f.close);
  assert.equal(f.large.src,'');assert.equal(f.large.alt,'');assert.equal(f.caption.textContent,'');
  assert.equal(f.box.getAttribute('aria-hidden'),'true');assert.equal(f.image.focuses,1);
  assert.equal(f.body.style.overflow,'auto');assert.equal(f.box.classList.contains('open'),false);
});
test('backdrop closes preview but clicking the displayed image does not',()=>{
  const f=fixture();f.click(f.image);f.click(f.large);assert.equal(f.box.classList.contains('open'),true);
  f.click(f.box);assert.equal(f.box.classList.contains('open'),false);
});
test('keyboard activation, focus containment and Escape work without leaking into background controls',()=>{
  const f=fixture();assert.equal(f.key('Enter').defaultPrevented,true);
  assert.equal(f.box.classList.contains('open'),true);
  assert.equal(f.key('Tab',f.close).defaultPrevented,true);assert.equal(f.close.focuses,2);
  assert.equal(f.key('Escape',f.close).defaultPrevented,true);assert.equal(f.box.classList.contains('open'),false);
  f.key(' ');assert.equal(f.box.classList.contains('open'),true);
});
test('BFCache pagehide clears the preview but keeps functional bindings on return',()=>{
  const f=fixture();f.click(f.image);f.fire(f.win,'pagehide',{persisted:true});
  assert.equal(f.large.src,'');assert.equal(f.box.classList.contains('open'),false);
  f.click(f.image);assert.equal(f.box.classList.contains('open'),true);
});
test('page disposal clears resources and removes handlers so stale documents cannot reopen previews',()=>{
  const f=fixture();f.click(f.image);f.dispose();f.click(f.image);
  assert.equal(f.large.src,'');assert.equal(f.box.classList.contains('open'),false);
  assert.equal(f.body.style.overflow,'auto');assert.equal(f.image.focuses,0);
});
test('media lifecycle has no persistent observer timer storage or network side effects',()=>{
  assert.doesNotMatch(source,/MutationObserver|setInterval|setTimeout|localStorage|sessionStorage|fetch\(/);
});
test('mobile typography is scoped away from desktop, hidden traps and the article title',async()=>{
  const frontend=await readFile(new URL('src/styles/design-system.css',root),'utf8');
  assert.match(frontend,/@media \(max-width: 1023px\)[\s\S]*font-size: 16px/);
  assert.match(frontend,/\.prose img, \.masonry img, \.related-thumb\)[\s\S]*animation:\s*none/);
});

test('native and embedded article media get conservative loading hints without overriding author intent',()=>{
  const f=fixture(({Node,embeds})=>{
    const frame=new Node('iframe');frame.tagName='IFRAME';
    frame.setAttribute('width','640');frame.setAttribute('height','360');
    const video=new Node('video');video.tagName='VIDEO';
    video.pause=()=>{};video.load=()=>{};video.querySelectorAll=()=>[];
    const explicit=new Node('video');explicit.tagName='VIDEO';explicit.setAttribute('preload','metadata');
    const autoplay=new Node('video');autoplay.tagName='VIDEO';autoplay.setAttribute('autoplay','');
    embeds.push(frame,video,explicit,autoplay);
  });
  const [frame,video,explicit,autoplay]=f.embeds;
  assert.equal(frame.getAttribute('loading'),'lazy');assert.equal(frame.style.aspectRatio,'640 / 360');
  assert.equal(video.getAttribute('preload'),'none');assert.equal(explicit.getAttribute('preload'),'metadata');
  assert.equal(autoplay.hasAttribute('preload'),false);
});
test('BFCache pauses native media but retains its source; page disposal releases it',()=>{
  let pauses=0,loads=0,source;
  const f=fixture(({Node,embeds})=>{
    const video=new Node('video'),frame=new Node('iframe');
    source=new Node('source');
    video.tagName='VIDEO';frame.tagName='IFRAME';
    video.pause=()=>pauses++;video.load=()=>loads++;
    video.querySelectorAll=()=>[source];
    video.setAttribute('src','/fixture.mp4');source.setAttribute('src','/fixture.webm');
    frame.setAttribute('src','https://embed.example.invalid/');frame.setAttribute('srcdoc','fixture');
    embeds.push(video,frame);
  });
  const [video,frame]=f.embeds;
  f.fire(f.win,'pagehide',{persisted:true});
  assert.equal(pauses,1);assert.equal(loads,0);assert.equal(video.hasAttribute('src'),true);
  assert.equal(frame.hasAttribute('src'),true);
  f.dispose();
  assert.equal(pauses,2);assert.equal(loads,1);
  assert.equal(video.hasAttribute('src'),false);assert.equal(source.hasAttribute('src'),false);
  assert.equal(frame.hasAttribute('src'),false);assert.equal(frame.hasAttribute('srcdoc'),false);
});
