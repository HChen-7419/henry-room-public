import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getEventListeners } from 'node:events';
import postcss from 'postcss';

const source = await readFile(new URL('../src/scripts/home-intro.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/styles/home-intro.css', import.meta.url), 'utf8');
function fixture({ reduced=false, hidden=false, ready='loading', body=null, seen=false, storage='normal', oldMedia=false }={}) {
  const attributes = new Map(), stored = new Map(seen ? [['henry.home-intro.v1','1']] : []);
  const document = Object.assign(new EventTarget(), {
    readyState: ready, body, hidden,
    documentElement: { setAttribute:(k,v)=>attributes.set(k,v), removeAttribute:k=>attributes.delete(k) },
  });
  const media = Object.assign(new EventTarget(), { matches: reduced });
  if (oldMedia) media.addEventListener=media.removeEventListener=undefined;
  const window = Object.assign(new EventTarget(), { matchMedia:()=>media });
  const sessionStorage = {
    getItem(k) { if(storage==='throw') throw Error('denied'); return stored.get(k) ?? null; },
    setItem(k,v) { if(storage==='throw') throw Error('denied'); if(storage!=='discard') stored.set(k,v); },
  };
  const context={ document, window, sessionStorage };
  vm.runInNewContext(source,context);
  return {attributes,stored,document,window,media,again(){vm.runInNewContext(source,context);}};
}
test('each full load opts into a finite entrance without writing storage',()=>{
  const f=fixture();
  assert.equal(f.attributes.get('data-home-intro'),'enter');
  assert.deepEqual([...f.stored],[]);
});
for (const options of [
  {reduced:true},{hidden:true},{ready:'complete'},{ready:'interactive'},{body:{}},
]) test('entrance stays static for '+JSON.stringify(options),()=>{
  const f=fixture(options); assert.equal(f.attributes.size,0);
  assert.equal(getEventListeners(f.document,'astro:before-swap').length,0);
});
for (const options of [{seen:true},{storage:'throw'},{storage:'discard'}]) {
  test('old session flags or blocked storage cannot suppress a refresh: '+JSON.stringify(options),()=>{
    const f=fixture(options);
    assert.equal(f.attributes.get('data-home-intro'),'enter');
    assert.equal(f.stored.size,options.seen ? 1 : 0);
  });
}
test('a full refresh replays while removing the old page listeners first',()=>{
  const f=fixture();f.document.dispatchEvent(new Event('astro:before-swap'));f.again();
  assert.equal(f.attributes.get('data-home-intro'),'enter');
  assert.equal(getEventListeners(f.document,'astro:before-swap').length,1);
});
test('returning through a soft navigation still does not replay the full entrance',()=>{
  const f=fixture();f.document.dispatchEvent(new Event('astro:before-swap'));
  f.document.readyState='complete';f.document.body={};f.again();
  assert.equal(f.attributes.size,0);
  assert.equal(getEventListeners(f.document,'astro:before-swap').length,0);
});
for (const action of ['swap','pagehide','hidden','reduced']) test(action+' cancels the opt-in and removes every early lifecycle listener',()=>{
  const f=fixture();
  if(action==='swap') f.document.dispatchEvent(new Event('astro:before-swap'));
  if(action==='pagehide') f.window.dispatchEvent(new Event('pagehide'));
  if(action==='hidden'){f.document.hidden=true;f.document.dispatchEvent(new Event('visibilitychange'));}
  if(action==='reduced'){f.media.matches=true;f.media.dispatchEvent(new Event('change'));}
  assert.equal(f.attributes.size,0);
  assert.equal(getEventListeners(f.document,'astro:before-swap').length,0);
  assert.equal(getEventListeners(f.document,'visibilitychange').length,0);
  assert.equal(getEventListeners(f.window,'pagehide').length,0);
  assert.equal(getEventListeners(f.media,'change').length,0);
});
test('legacy media APIs do not break the homepage',()=>{
  const f=fixture({oldMedia:true});
  assert.equal(f.attributes.get('data-home-intro'),'enter');
  assert.doesNotThrow(()=>f.window.dispatchEvent(new Event('pagehide')));
});
test('slow optical entrance bounds title focus to 3px and never animates page layout or backdrop',()=>{
  const ast=postcss.parse(css);
  let animations=0;
  ast.walkAtRules('keyframes',rule=>{
    animations++;
    rule.walkDecls(decl=>{
      assert.ok(['opacity','transform','clip-path','filter'].includes(decl.prop));
      if(decl.prop==='filter') {
        assert.equal(rule.params,'room-focus-in');
        assert.match(decl.value,/^blur\((?:0|3)px\)$/);
      }
      if(decl.prop==='opacity') assert.ok(Number(decl.value)>0 && Number(decl.value)<=1);
    });
  });
  assert.equal(animations,6);
  assert.match(css,/room-focus-in 3000ms/);
  assert.match(css,/room-cover-in 3200ms/);
  assert.match(css,/translateY\(30px\) rotateX\(24deg\) scale\(\.9\)/);
  assert.match(css,/inset\(16% 18% round 36px\)/);
  assert.match(css,/3200ms[^;]*240ms 1 backwards/);
  assert.match(css,/room-copy-in \{ from \{ opacity: \.45; transform: translate\(28px,20px\)/);
  assert.doesNotMatch(css,/clip-path: inset\(0 42%/);
  ast.walkRules(rule=>{
    if(rule.nodes.some(n=>n.type==='decl' && n.prop==='animation')) {
      assert.doesNotMatch(rule.selector,/(?:^|,)\s*(?:html|body|\.home-page|\.hero-stage|\.nav|h1)\s*(?:,|$)/);
      assert.doesNotMatch(rule.selector,/> h1\b/);
    }
  });
  assert.doesNotMatch(source,/sessionStorage/);
  ast.walkDecls(decl=>{
    assert.ok(!['backdrop-filter','will-change','animation-timeline','width','height','top','left','margin','padding'].includes(decl.prop));
    if(decl.prop==='animation') {
      assert.doesNotMatch(decl.value,/infinite|forwards|both/);
      assert.match(decl.value,/\b1\b/);
    }
  });
  assert.match(css,/prefers-reduced-motion: no-preference/);
  assert.doesNotMatch(source,/setTimeout|setInterval|requestAnimationFrame|fetch\(|localStorage|\.style|\.animate\(/);
});
test('one original title plane replaces per-word rises, with unmodified text and mobile depth fallback',async()=>{
  const page=await readFile(new URL('../src/pages/index.astro',import.meta.url),'utf8');
  assert.match(page,/<h1><span class="hero-ink">\{HERO\.title\}<\/span><\/h1>/);
  assert.doesNotMatch(page,/HERO\.title\.split|hero-word|aria-label="保持好奇/);
  const mobile=css.slice(css.indexOf('@media (max-width: 760px)'));
  assert.match(mobile,/room-cover-in/);
  assert.doesNotMatch(mobile,/translateX|rotate\(/);
});
test('the opt-in is parsed in the homepage head and has no competing WAAPI owner',async()=>{
  const page=await readFile(new URL('../src/pages/index.astro',import.meta.url),'utf8');
  const controller=await readFile(new URL('../src/scripts/features/editorial-motion.ts',import.meta.url),'utf8');
  assert.match(page,/<script slot="head" is:inline set:html=\{introScript\}/);
  assert.match(page,/home-intro\.css\?url&no-inline/);
  assert.doesNotMatch(page.slice(page.indexOf('<div class="hero-stage">'),page.indexOf('</header>')),/class="[^"]*reveal/);
  assert.doesNotMatch(controller,/\.hero-stage|\.feature-copy|\.feature-art|\.home-intro-links/);
  const base=await readFile(new URL('../src/layouts/Base.astro',import.meta.url),'utf8');
  assert.doesNotMatch(base,/home-intro/);
});
