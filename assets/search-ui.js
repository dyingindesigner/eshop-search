(function(){'use strict';
 const script=document.currentScript;if(!script||window.__eshopExpandedSearch)return;
 const shop=script.dataset.shop,origins={ee:'https://www.elektroenergy.sk',lightee:'https://www.lightee.sk'};if(!origins[shop])return;
 const preview=script.dataset.preview==='true';if(!preview&&location.origin!==origins[shop])return;
 const feed=new URL(script.dataset.feed||'',location.origin);if(!script.dataset.feed||/SEM_VLOZIT/.test(script.dataset.feed)||!(feed.origin===location.origin||feed.protocol==='https:'&&(feed.origin===new URL(script.src).origin||feed.origin===script.dataset.indexOrigin&&feed.hostname.endsWith('.github.io'))))return;
 const asset=file=>{const u=new URL(file,script.src);u.searchParams.set('v','4.0.1');return u.href;};
 const base=new URL('.',script.src),config={shop,origin:origins[shop]},title=shop==='ee'?'Elektroenergy':'Lightee';
 const countText=n=>n+' '+(n===1?'produkt':n>=2&&n<=4?'produkty':'produktov');
 const money=n=>n==null?'Cena na detaile':new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(n);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(text,action,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
 const loadJS=file=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=asset(file);s.onload=resolve;s.onerror=reject;document.head.append(s);});
 if(new URL(location.href).searchParams.get('xsearch')==='0'||script.dataset.disabled==='true')return;
 const css=document.createElement('link');css.rel='stylesheet';css.href=asset('expanded-search.css');
 const critical=document.createElement('style');critical.textContent='html.xsearch-native-owned .search-whisperer{display:none!important;visibility:hidden!important;pointer-events:none!important}';document.head.append(critical);
 let cssTimer;const cssReady=new Promise((resolve,reject)=>{css.onload=()=>{clearTimeout(cssTimer);resolve();};css.onerror=()=>{clearTimeout(cssTimer);reject(Error('Search stylesheet unavailable'));};cssTimer=setTimeout(()=>reject(Error('Search stylesheet timeout')),10000);});cssReady.catch(()=>releaseNative());document.head.append(css);
 let index,rows,pending,worker,workerReady=false,id=0,requests=new Map(),failedWorker=false;
 let deps;const dependencies=()=>deps||(deps=Promise.all([loadJS('search-feed.js'),loadJS('search-state.js')]).catch(e=>{deps=null;throw e;}));
 async function mainEngine(){if(!window.EshopSearchEngine){await loadJS('search-intent.js');await loadJS('search-engine.js');}}
 async function workerInit(data){if(worker)worker.terminate();failedWorker=false;try{const code='importScripts('+JSON.stringify(asset('search-intent.js'))+','+JSON.stringify(asset('search-engine.js'))+');let idx;onmessage=e=>{try{if(e.data.type==="init"){idx=EshopSearchEngine.prepare(e.data.rows);postMessage({id:e.data.id,ready:true});}else postMessage({id:e.data.id,result:EshopSearchEngine.search(idx,...e.data.args)});}catch(x){postMessage({id:e.data.id,error:String(x)});}}';const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));worker=new Worker(url);URL.revokeObjectURL(url);worker.onmessage=e=>{const task=requests.get(e.data.id);if(task){requests.delete(e.data.id);e.data.error?task.reject(Error(e.data.error)):task.resolve(e.data.result||e.data);}};worker.onerror=()=>{failedWorker=true;workerReady=false;for(const task of requests.values())task.reject(Error('worker'));requests.clear();worker.terminate();};await work({type:'init',rows:data});workerReady=true;}catch{failedWorker=true;workerReady=false;if(worker)worker.terminate();}}
 function work(data){return new Promise((resolve,reject)=>{const key=++id;requests.set(key,{resolve,reject});worker.postMessage({...data,id:key});setTimeout(()=>{if(requests.has(key)){requests.delete(key);reject(Error('worker timeout'));}},5000);});}
 async function cacheIndex(value,remove=false){try{return await new Promise(resolve=>{const open=indexedDB.open('eshop-public-search-v3',1);open.onupgradeneeded=()=>open.result.createObjectStore('feeds');open.onerror=()=>resolve(null);open.onsuccess=()=>{const db=open.result,t=db.transaction('feeds',value||remove?'readwrite':'readonly'),store=t.objectStore('feeds'),key=shop+'|'+feed.href;const request=remove?store.delete(key):value?store.put(value,key):store.get(key);let result=null;request.onsuccess=()=>{result=request.result;};t.oncomplete=()=>{db.close();resolve(result);};t.onerror=()=>{db.close();resolve(null);};};});}catch{return null;}}
 async function publicText(){let url=feed.href;if(url.endsWith('.gz')&&typeof DecompressionStream!=='function')url=url.slice(0,-3);const r=await fetch(url,{credentials:feed.origin===location.origin?'same-origin':'omit',cache:'no-cache',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Feed sa nepodarilo načítať.');const buffer=await r.arrayBuffer();if(buffer.byteLength>15000000)throw Error('Index je príliš veľký.');const bytes=new Uint8Array(buffer);let text;if(bytes[0]===31&&bytes[1]===139){text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();}else text=new TextDecoder().decode(bytes);if(text.length>20000000)throw Error('Index je príliš veľký.');return text;}
 async function ensure(force=false){if(!force&&rows&&Date.now()-rows.loadedAt<15*60000)return rows;if(pending)return pending;pending=(async()=>{await dependencies();const saved=force?null:await cacheIndex();const fresh=saved&&Date.now()-saved.loadedAt<15*60000;let text=fresh?saved.text:await publicText(),data;try{data=window.EshopSearchFeed.parse(text,config);}catch(error){if(!fresh)throw error;await cacheIndex(null,true);text=await publicText();data=window.EshopSearchFeed.parse(text,config);}if(data.generatedAt&&Date.now()-Date.parse(data.generatedAt)>24*3600000)throw Error('Vyhľadávací index potrebuje obnovu.');data.loadedAt=fresh?saved.loadedAt:Date.now();rows=data;index=null;await workerInit(data);if(!fresh)cacheIndex({text,loadedAt:data.loadedAt});return data;})().finally(()=>{pending=null;});return pending;}
 async function find(q,f,s,l){await ensure();if(workerReady&&!failedWorker){try{return await work({type:'search',args:[q,f,s,l]});}catch{workerReady=false;}}await mainEngine();if(!index)index=window.EshopSearchEngine.prepare(rows);return window.EshopSearchEngine.search(index,q,f,s,l);}
 const historyKey='eshop-search-history:'+shop;const history=()=>{try{return JSON.parse(localStorage.getItem(historyKey)||'[]').filter(x=>typeof x==='string').slice(0,6);}catch{return[];}};
 function remember(q){if(q.trim().length<2)return;try{localStorage.setItem(historyKey,JSON.stringify([q,...history().filter(x=>x!==q)].slice(0,6)));}catch{}}

 const SELECTOR='form[action*="ProductSearch"] input[name="string"],input[data-expanded-search]';
 const pop=el('section','xsearch xsearch--'+shop+' xsearch--popover');
 pop.id='xsearch-popover';pop.hidden=true;pop.setAttribute('aria-label','Návrhy produktov');
 const popStatus=el('div','xsearch__status');popStatus.setAttribute('role','status');
 const popContent=el('div','xsearch__content'),popSide=el('aside','xsearch__side'),popMain=el('div','xsearch__main');
 const popResults=el('div','xsearch__products');popResults.id='xsearch-products';popResults.setAttribute('role','listbox');popResults.setAttribute('aria-label','Nájdené produkty');
 const popBottom=el('div','xsearch__bottom');popMain.append(popResults);popContent.append(popSide,popMain);pop.append(popStatus,popContent,popBottom);document.body.append(pop);
 let sourceInput,query='',active=-1,timer,revision=0,destroyed=false,lastData=null,page=null,pageRevision=0,nativeFallback=false;
 const listeners=[],bound=new Map();
 function listen(node,type,fn,opts){node.addEventListener(type,fn,opts);listeners.push(()=>node.removeEventListener(type,fn,opts));}
 function inputARIA(input){input.setAttribute('role','combobox');input.setAttribute('aria-controls',popResults.id);input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded',String(input===sourceInput&&!pop.hidden));}
 function restoreInputs(){for(const[input,attrs]of bound)for(const[k,v]of Object.entries(attrs))v===null?input.removeAttribute(k):input.setAttribute(k,v);}
 function ownNative(){if(destroyed)return;nativeFallback=false;document.documentElement.classList.add('xsearch-native-owned');for(const input of bound.keys())inputARIA(input);}
 function releaseNative(){if(destroyed||nativeFallback)return;nativeFallback=true;document.documentElement.classList.remove('xsearch-native-owned');clearTimeout(timer);close();restoreInputs();const input=sourceInput;if(input&&document.activeElement===input&&input.value.trim().length>=2)queueMicrotask(()=>{if(!destroyed&&nativeFallback&&document.activeElement===input)input.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:''}));});}
 function pageURL(q=query,state){const u=new URL(preview?location.pathname:'/vyhladavanie/',location.origin);u.searchParams.set('string',q);const f=state?.filters||{},active=f.stock||f.orderable||f.min!==''&&f.min!=null||f.max!==''&&f.max!=null||[].concat(f.brand||[]).length||[].concat(f.category||[]).length||Object.values(f.params||{}).some(v=>[].concat(v||[]).length)||(f.ignoreIntent||[]).length;if(state&&(active||state.sort&&state.sort!=='relevance'||state.limit>24))u.searchParams.set('xs',window.EshopSearchState.encode(state));return u;}
 function nativeLink(q=query){const a=el('a','xsearch__fallback','Pôvodné vyhľadávanie');const u=pageURL(q);u.searchParams.set('xsearch','0');a.href=preview?origins[shop]+'/vyhladavanie/?string='+encodeURIComponent(q):u.href;return a;}
 function navigate(q,state){remember(q);close();location.assign(pageURL(q,state).href);}
 function close(){revision++;pop.hidden=true;active=-1;if(sourceInput&&!nativeFallback){sourceInput.setAttribute('aria-expanded','false');sourceInput.removeAttribute('aria-activedescendant');}}
 function position(){if(pop.hidden||!sourceInput)return;const r=(sourceInput.form||sourceInput).getBoundingClientRect();if(r.bottom<0||r.top>innerHeight){close();return;}const mobile=innerWidth<600,w=Math.min(mobile?innerWidth-24:780,innerWidth-32),left=Math.max(mobile?12:16,Math.min(r.left,innerWidth-w-(mobile?12:16)));pop.style.left=left+'px';pop.style.top=Math.max(8,r.bottom+8)+'px';pop.style.width=w+'px';pop.style.maxHeight=Math.max(100,innerHeight-Math.max(8,r.bottom+8)-16)+'px';}
 function marked(node,text,terms){const fold=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();for(const part of String(text).match(/[\p{L}\p{N}.,]+|[^\p{L}\p{N}.,]+/gu)||[]){const word=fold(part),match=terms.some(t=>word===t||!/[0-9]/.test(t)&&t.length>=4&&word.startsWith(t));node.append(match?el('mark','',part):document.createTextNode(part));}return node;}
 function card(p,i,full=false){
  const a=el('a','xsearch__product');a.href=p.url;
  if(!full){a.id='xsearch-option-'+i;a.setAttribute('role','option');a.setAttribute('aria-selected','false');}
  a.addEventListener('click',()=>remember(full?page.query:query));
  const image=el('div','xsearch__image');if(p.image){const img=el('img');img.src=p.image;img.alt='';img.loading='lazy';img.addEventListener('error',()=>{img.remove();image.classList.add('xsearch__image--empty');},{once:true});image.append(img);}else image.classList.add('xsearch__image--empty');
  const info=el('div','xsearch__info'),terms=p._match?.words||[];
  info.append(marked(el('span','xsearch__code'),p.code,terms),marked(el('strong','xsearch__name'),p.name,terms));
  if(full&&p._match?.snippet){const snippet=el('p','xsearch__match');marked(snippet,p._match.snippet,terms);info.append(snippet);}
  const state=p.visibility==='blocked'?'Momentálne neobjednateľné':p.stock>0?'Skladom · '+p.stock+' '+(p.unit||'ks'):p.availability||'Dostupnosť na detaile';
  info.append(el('span','xsearch__stock'+(p.stock>0&&p.visibility!=='blocked'?' xsearch__stock--yes':''),state));
  if(full&&p.minOrder>1)info.append(el('span','xsearch__quantity','Min. odber '+p.minOrder+' '+(p.unit||'ks')));
  const amount=el('strong','xsearch__amount',money(p.price));if(p.unit)amount.append(el('span','xsearch__unit',' / '+p.unit));
  a.append(image,info,amount);return a;
 }
 function correction(data,q,action){if(!data.corrections?.length)return null;const box=el('div','xsearch__correction');box.append(el('span','','Hľadáme aj „'+data.correctedQuery+'“. '),button('Použiť tento názov',()=>action(data.correctedQuery),'xsearch__text-button'));return box;}
 async function show(input){
  if(destroyed||nativeFallback)return;sourceInput=input;query=input.value.slice(0,160);
  if(query.trim().length<2){close();return;}
  const token=++revision;
  try{
   const[,data]=await Promise.all([cssReady,find(query,{},'relevance',6)]);if(destroyed||nativeFallback||token!==revision||sourceInput!==input||document.activeElement!==input)return;
   lastData=data;active=-1;input.removeAttribute('aria-activedescendant');
   popStatus.replaceChildren(el('strong','',countText(data.total)));
   const c=correction(data,query,q=>{input.value=q;show(input);});if(c)popStatus.append(c);
   popResults.replaceChildren(...data.rows.map((p,i)=>card(p,i)));
   if(!data.total)popResults.append(el('p','xsearch__empty','Nenašli sme zhodu. Skúste iný názov alebo presný kód.'));
   popSide.replaceChildren();
   const brands=data.facets.brand.slice(0,3);if(brands.length){popSide.append(el('h3','','Značky'));for(const b of brands)popSide.append(button(b.value+' ('+b.count+')',()=>navigate(query,{filters:{brand:[b.value]},sort:'relevance',limit:24}),'xsearch__suggestion'));}
   const categories=data.facets.category.filter(c=>c.value.includes(' > ')).sort((a,b)=>b.count-a.count).slice(0,3);
   if(categories.length){popSide.append(el('h3','','Kategórie'));for(const cat of categories)popSide.append(button(cat.value.split(' > ').at(-1),()=>navigate(query,{filters:{category:[cat.value]},sort:'relevance',limit:24}),'xsearch__category'));}
   popSide.hidden=!brands.length&&!categories.length;pop.classList.toggle('xsearch--no-side',popSide.hidden);
   popBottom.replaceChildren(button('Všetky výsledky ('+data.total+')',()=>navigate(query),'xsearch__all'),nativeLink());
   pop.hidden=false;input.setAttribute('aria-expanded','true');position();
  }catch{if(token===revision)releaseNative();} // Restore native suggestions, ARIA and submit on failure.
 }
 function selection(delta){const options=[...popResults.querySelectorAll('a')];if(!options.length)return;active=window.EshopSearchState.selection(active,delta,options.length);options.forEach((a,i)=>a.setAttribute('aria-selected',String(i===active)));sourceInput.setAttribute('aria-activedescendant',options[active].id);options[active].scrollIntoView({block:'nearest'});}
 function bind(){
  for(const input of document.querySelectorAll(SELECTOR)){
   if(bound.has(input))continue;
   const attrs={};for(const k of ['role','aria-controls','aria-autocomplete','aria-expanded','aria-activedescendant'])attrs[k]=input.getAttribute(k);
   bound.set(input,attrs);if(!nativeFallback)inputARIA(input);
   listen(input,'focus',()=>{sourceInput=input;if(nativeFallback)return;Promise.all([cssReady,ensure()]).catch(()=>releaseNative());if(input.value.trim().length>=2)show(input);});
   listen(input,'input',e=>{if(nativeFallback)return;e.stopImmediatePropagation();clearTimeout(timer);close();if(input.value.trim().length<2)return;timer=setTimeout(()=>show(input),130);},true);
   listen(input,'keyup',e=>{if(!nativeFallback)e.stopImmediatePropagation();},true);
   listen(input,'keydown',e=>{if(nativeFallback)return;e.stopImmediatePropagation();if(pop.hidden)return;if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();selection(e.key==='ArrowDown'?1:-1);}else if(e.key==='Enter'){e.preventDefault();if(active>=0)popResults.querySelectorAll('a')[active]?.click();else input.form?.requestSubmit();}else if(e.key==='Tab')close();},true);
   // Keep the original Shoptet form action, method and hidden fields intact.
   if(input.form)listen(input.form,'submit',()=>{remember(input.value);close();},true);
  }
 }
 listen(document,'pointerdown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!sourceInput?.form?.contains(e.target))close();},true);
 listen(document,'focusin',e=>{if(!pop.hidden&&e.target!==sourceInput&&!pop.contains(e.target))close();});
 listen(window,'resize',position);listen(window,'scroll',position,true);
 function multiFacet(title,key,values){
  const d=el('details','xsearch__facet');d.dataset.facet=key;d.open=!!page?.root.querySelector('[data-facet="'+CSS.escape(key)+'"]')?.open;d.append(el('summary','',title));
  const list=el('div','xsearch__facet-values'),f=page.filters,selected=[].concat(key==='brand'||key==='category'?f[key]||[]:f.params?.[key]||[]);
  for(const v of values){const l=el('label','xsearch__check'),i=el('input');i.type='checkbox';i.checked=selected.includes(v.value);i.setAttribute('aria-label',title+': '+v.value);i.dataset.focus=key+'|'+v.value;i.addEventListener('change',()=>{const next=selected.filter(x=>x!==v.value);if(i.checked)next.push(v.value);if(key==='brand'||key==='category')f[key]=next;else(f.params||={})[key]=next;page.limit=24;renderPage();});l.append(i,el('span','',v.value+' ('+v.count+')'));list.append(l);}
  if(values.length>8){const search=el('input','xsearch__facet-search');search.type='search';search.placeholder='Hľadať hodnotu';search.setAttribute('aria-label','Hľadať vo filtri '+title);search.addEventListener('input',()=>{const fold=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();for(const l of list.children)l.hidden=!fold(l.textContent).includes(fold(search.value));});d.append(search);}
  d.append(list);return d;
 }
 function filtersUI(data){
  const d=el('details','xsearch__filters');d.open=page.root.querySelector('.xsearch__filters')?.open||false;d.append(el('summary','','Filtrovať produkty'));
  const b=el('div','xsearch__filterbody'),f=page.filters;
  for(const[key,text]of [['stock','Iba vlastný sklad'],['orderable','Iba objednateľné']]){
   const l=el('label','xsearch__check'),i=el('input');i.type='checkbox';i.checked=!!f[key]||data.intent.requirements.some(r=>r.key===key&&!r.ignored);i.addEventListener('change',()=>{f.ignoreIntent=[...new Set([...(f.ignoreIntent||[]),key])];f[key]=i.checked;page.limit=24;renderPage();});l.append(i,el('span','',text));b.append(l);
  }
  const price=el('div','xsearch__price');for(const[k,text]of[['min','Cena od'],['max','Cena do']]){const l=el('label','',text+' €'),i=el('input');i.type='number';i.min='0';i.step='0.01';i.placeholder='—';i.value=f[k]!==''&&f[k]!=null?f[k]:data.intent.requirements.find(r=>r.key===k&&!r.ignored)?.value??'';i.setAttribute('aria-label',text);i.addEventListener('change',()=>{f.ignoreIntent=[...new Set([...(f.ignoreIntent||[]),k])];f[k]=i.value;page.limit=24;renderPage();});l.append(i);price.append(l);}b.append(price);
  if(data.facets.brand.length)b.append(multiFacet('Značka','brand',data.facets.brand));
  if(data.facets.category.length)b.append(multiFacet('Kategória','category',data.facets.category));
  for(const[k,v]of Object.entries(data.facets.params).filter(([k],i)=>i<8||page.filters.params?.[k]))b.append(multiFacet(k,k,v));
  b.append(button('Zrušiť ručné filtre',()=>{page.filters={params:{},ignoreIntent:f.ignoreIntent};page.limit=24;renderPage();},'xsearch__reset'));d.append(b);return d;
 }
 function chips(data){
  const box=el('div','xsearch__chips'),f=page.filters;
  for(const r of data.intent.requirements.filter(r=>!r.ignored))box.append(button(r.label+' ×',()=>{f.ignoreIntent=[...new Set([...(f.ignoreIntent||[]),r.key])];page.limit=24;renderPage();},'xsearch__chip'));
  for(const[k,v]of Object.entries(f)){if(['params','ignoreIntent'].includes(k))continue;for(const item of [].concat(v??[]).filter(x=>x!==false&&x!==''))box.append(button((k==='stock'?'Vlastný sklad':k==='orderable'?'Objednateľné':k==='min'?'Cena od '+item+' €':k==='max'?'Cena do '+item+' €':item)+' ×',()=>{f[k]=Array.isArray(v)?v.filter(x=>x!==item):'';page.limit=24;renderPage();},'xsearch__chip'));}
  for(const[k,v]of Object.entries(f.params||{}))for(const item of [].concat(v||[]))box.append(button(k+': '+item+' ×',()=>{f.params[k]=[].concat(v).filter(x=>x!==item);page.limit=24;renderPage();},'xsearch__chip'));return box;
 }
 function restoreNative(){if(!page)return;for(const s of page.original){s.node.hidden=s.hidden;s.node.style.cssText=s.style;}page.root.hidden=true;page.target.classList.remove('xsearch-native-results');}
 function mountPage(){
  if(page.mounted)return;
  for(const s of page.original){s.node.hidden=true;s.node.style.setProperty('display','none','important');}
  page.target.append(page.root);page.target.classList.add('xsearch-native-results');page.root.hidden=false;page.mounted=true;
 }
 async function renderPage(){
  if(!page||destroyed)return;const token=++pageRevision,focused=document.activeElement,focusKey=focused?.dataset.focus||focused?.getAttribute('aria-label');
  page.root.setAttribute('aria-busy','true');
  try{
   const[,data]=await Promise.all([cssReady,find(page.query,page.filters,page.sort,page.limit)]);if(token!==pageRevision||destroyed)return;
   mountPage();page.root.hidden=false;
   page.status.replaceChildren(el('strong','',countText(data.total)));
   const c=correction(data,page.query,q=>navigate(q,{filters:page.filters,sort:page.sort,limit:page.limit}));if(c)page.status.append(c);
   page.results.replaceChildren(...data.rows.map((p,i)=>card(p,i,true)));
   if(!data.total){const empty=el('div','xsearch__empty');empty.append(el('strong','','Nenašli sme zhodu pre zadané podmienky.'),el('p','','Skúste kratší názov, značku alebo presný kód.'));for(const alt of data.alternatives)empty.append(button(alt.label+' ('+alt.count+')',()=>{page.filters.ignoreIntent=[...new Set([...(page.filters.ignoreIntent||[]),alt.key])];renderPage();},'xsearch__suggestion'));page.results.append(empty);}
   const sort=el('select');sort.setAttribute('aria-label','Zoradiť produkty');for(const[v,t]of [['relevance','Najrelevantnejšie'],['price-up','Od najlacnejších'],['price-down','Od najdrahších'],['stock','Najprv vlastný sklad']]){const o=el('option','',t);o.value=v;o.selected=page.sort===v;sort.append(o);}sort.addEventListener('change',()=>{page.sort=sort.value;renderPage();});
   page.tools.replaceChildren(filtersUI(data),sort);page.chips.replaceChildren(chips(data));
   page.bottom.replaceChildren();if(data.rows.length<data.total&&data.rows.length<500)page.bottom.append(button('Zobraziť ďalšie produkty',()=>{page.limit=Math.min(500,page.limit+24);renderPage();},'xsearch__all'));else if(data.rows.length<data.total)page.bottom.append(el('span','xsearch__hint','Zobrazuje sa prvých 500 produktov. Spresnite výsledky filtrom.'));page.bottom.append(nativeLink(page.query));
   page.note.textContent='Ceny s DPH · Dostupnosť a cenu potvrdzuje detail produktu.';page.note.append(button('Obnoviť údaje',async()=>{if(pending)return;await cacheIndex(null,true);rows=null;pending=null;renderPage();},'xsearch__refresh'));
   const state={filters:page.filters,sort:page.sort,limit:page.limit},u=pageURL(page.query,state);window.history.replaceState(null,'',u);
   if(focused&&!focused.isConnected&&focusKey)[...page.root.querySelectorAll('input,select')].find(e=>e.dataset.focus===focusKey||e.getAttribute('aria-label')===focusKey)?.focus({preventScroll:true});
  }catch{
   if(token!==pageRevision)return;restoreNative();page.mounted=false;releaseNative();
   let notice=page.target.querySelector('.xsearch-load-error');if(!notice){notice=el('p','xsearch-load-error','Zobrazujeme pôvodné vyhľadávanie. ');notice.append(nativeLink(page.query),button('Skúsiť znova',()=>{notice.remove();rows=null;renderPage();},'xsearch__text-button'));page.target.append(notice);}
  }finally{if(token===pageRevision)page.root.setAttribute('aria-busy','false');}
 }
 async function startPage(){
  const url=new URL(location.href),isSearch=preview&&url.searchParams.has('string')||/^\/vyhladavanie\/?$/.test(location.pathname);
  if(!isSearch||url.searchParams.get('xsearch')==='0')return;
  const target=document.querySelector('#products-found');if(!target)return;
  await dependencies();const state=window.EshopSearchState.decode(url.searchParams.get('xs'));
  const root=el('section','xsearch xsearch--'+shop+' xsearch--page');root.hidden=true;root.setAttribute('aria-label','Produkty z vyhľadávania');
  const status=el('div','xsearch__status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const tools=el('div','xsearch__tools'),chips=el('div'),results=el('div','xsearch__products'),bottom=el('div','xsearch__bottom'),note=el('div','xsearch__note');
  root.append(status,tools,chips,results,bottom,note);
  page={query:(url.searchParams.get('string')||'').slice(0,160),...state,root,target,status,tools,chips,results,bottom,note,mounted:false,original:[...target.children].map(node=>({node,hidden:node.hidden,style:node.style.cssText}))};
  renderPage();
 }
 bind();ownNative();
 const observer=new MutationObserver(records=>{if(records.every(r=>pop.contains(r.target)||page?.root.contains(r.target)))return;clearTimeout(bind.timer);bind.timer=setTimeout(bind,100);});observer.observe(document.body,{childList:true,subtree:true});
 startPage().catch(()=>{}); // A dependency failure leaves native search untouched.
 window.__eshopExpandedSearch={shop,version:'4.0.1',open:()=>{const i=[...document.querySelectorAll(SELECTOR)].find(i=>i.getClientRects().length);if(i){i.focus();show(i);}},close,refresh:async()=>{await cacheIndex(null,true);rows=null;pending=null;const data=await ensure(true);await cssReady;ownNative();return data;},destroy:()=>{destroyed=true;clearTimeout(timer);clearTimeout(bind.timer);clearTimeout(cssTimer);close();observer.disconnect();for(const off of listeners)off();restoreInputs();document.documentElement.classList.remove('xsearch-native-owned');restoreNative();page?.root.remove();pop.remove();css.remove();critical.remove();worker?.terminate();window.__eshopSearchLoading=false;delete window.__eshopExpandedSearch;}};
})();
