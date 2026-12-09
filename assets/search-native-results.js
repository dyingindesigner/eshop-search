(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.EshopNativeResults=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const codeKey=s=>String(s??'').normalize('NFC').trim().toUpperCase();
const SORTS=['relevance','price-up','price-down','stock'];
function state(search){const p=new URLSearchParams(search);return{page:Math.max(1,Math.min(500,Math.floor(+p.get('xpage')||1))),sort:SORTS.includes(p.get('xsort'))?p.get('xsort'):'relevance'};}
function slicePage(rows,total,page,size=24){size=Math.max(1,Math.min(24,Math.floor(size)||24));const available=Math.min(total,500),pages=Math.max(1,Math.ceil(available/size)),current=Math.max(1,Math.min(pages,Math.floor(page)||1));return{rows:rows.slice((current-1)*size,current*size),page:current,pages,total,limited:total>500,size};}
function searchURL(code,base,path='/vyhladavanie/'){const u=new URL(path,base);if(u.origin!==new URL(base).origin)throw Error('Foreign card endpoint');u.searchParams.set('string',String(code));u.searchParams.set('xsearch','0');return u.href;}
async function mapLimit(values,limit,fn){const out=new Array(values.length);let next=0,failed=false;await Promise.all(Array.from({length:Math.min(limit,values.length)},async()=>{while(!failed&&next<values.length){const i=next++;try{out[i]=await fn(values[i],i);}catch(e){failed=true;throw e;}}}));return out;}
function cleanCard(node,origin){
 const card=node.cloneNode(true);card.querySelectorAll('script,style,iframe,object,embed,base,meta,link').forEach(e=>e.remove());
 for(const e of [card,...card.querySelectorAll('*')])for(const a of [...e.attributes]){
  if(/^on/i.test(a.name)||a.name==='srcdoc'){e.removeAttribute(a.name);continue;}
  if(['href','action','src','data-src'].includes(a.name)){
   let u;try{u=new URL(a.value.trim(),origin);}catch{e.removeAttribute(a.name);continue;}
   const image=['src','data-src'].includes(a.name);if(u.username||u.password||!['https:','http:'].includes(u.protocol)||!image&&u.origin!==origin){e.removeAttribute(a.name);if(a.name==='action')throw Error('Unsafe native form');continue;}
   if(a.name==='action'&&!/^\/action\/Cart\/addCartItem\/?$/.test(u.pathname))throw Error('Unexpected native form');
   e.setAttribute(a.name,u.origin===origin?u.pathname+u.search+u.hash:u.href);
  }
 }
 for(const f of card.querySelectorAll('form')){if(!f.getAttribute('action')||f.method.toLowerCase()!=='post')throw Error('Invalid native cart form');const product=f.querySelector('input[name="productId"]')?.value,price=f.querySelector('input[name="priceId"]')?.value;if(!/^\d+$/.test(product||'')||!/^\d+$/.test(price||''))throw Error('Missing native cart identity');}
 return card;
}
function collectCards(doc,origin){const out=new Map();for(const n of doc.querySelectorAll('#products-found .product')){const sku=n.querySelector('[data-micro="sku"]')?.textContent?.trim();if(sku&&n.querySelector('[data-testid="productItem"]'))out.set(codeKey(sku),cleanCard(n,origin));}return out;}
function create(options){
 const {target,query,find,origin}=options,doc=target.ownerDocument,win=doc.defaultView,original=[...target.childNodes],groups=[...doc.querySelectorAll('.search-results-groups')].map(node=>({node,hidden:node.hidden})),cards=collectCards(doc,origin),pending=new Map(),initial=state(win.location.search),size=Math.max(1,Math.min(24,options.pageSize||24));
 let page=initial.page,sort=initial.sort,revision=0,destroyed=false,mounted=false,controls=null,loading=null;
 const aria=target.getAttribute('aria-busy'),marker=target.getAttribute('data-xsearch-native-results');
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 function restore(){if(mounted)target.replaceChildren(...original);mounted=false;for(const g of groups)g.node.hidden=g.hidden;marker===null?target.removeAttribute('data-xsearch-native-results'):target.setAttribute('data-xsearch-native-results',marker);aria===null?target.removeAttribute('aria-busy'):target.setAttribute('aria-busy',aria);controls?.remove();loading?.remove();}
 async function nativeCard(p){const k=codeKey(p.code);if(cards.has(k))return cards.get(k).cloneNode(true);if(!pending.has(k))pending.set(k,(async()=>{const r=await fetch(searchURL(p.code,win.location.origin,options.searchPath),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok||new URL(r.url).origin!==win.location.origin)throw Error('Native card fetch failed');const body=await r.text();if(body.length>3000000)throw Error('Native response too large');const parsed=new win.DOMParser().parseFromString(body,'text/html'),found=collectCards(parsed,origin);for(const[key,node]of found)cards.set(key,node);if(!cards.has(k))throw Error('Exact native product card missing: '+p.code);return cards.get(k);})().finally(()=>pending.delete(k)));return(await pending.get(k)).cloneNode(true);}
 function notify(grid){
  try{for(const f of grid.querySelectorAll('form.csrf-enabled'))win.shoptet?.csrf?.injectToken?.(f);}catch{}
  try{win.shoptet?.products?.splitWidgetParameters?.();}catch{}
  try{if(win.shoptet?.animations?.fadeIn&&win.jQuery)win.shoptet.animations.fadeIn(win.jQuery(grid).children('.product'));else for(const card of grid.children)if(card.classList.contains('product'))card.style.opacity='1';}catch{}
  try{win.shoptet?.images?.unveil?.();}catch{}
  try{if(win.shoptet?.scripts?.signalDomLoad)win.shoptet.scripts.signalDomLoad('ShoptetDOMPageContentLoaded',target);else{target.dispatchEvent(new win.CustomEvent('ShoptetDOMContentLoaded',{bubbles:true}));target.dispatchEvent(new win.CustomEvent('ShoptetDOMPageContentLoaded',{bubbles:true}));}}catch{}
 }
 function pager(info){const nav=el('nav','pagination-wrapper'),list=el('div','pagination');nav.setAttribute('aria-label','Stránkovanie výsledkov');nav.append(list);if(info.pages<=1)return nav;
  const wanted=new Set([1,info.pages,info.page-1,info.page,info.page+1].filter(n=>n>0&&n<=info.pages));
  for(const n of [...wanted].sort((a,b)=>a-b)){const a=el('a',n===info.page?'current':'',String(n)),u=new URL(win.location.href);u.searchParams.set('xpage',n);u.searchParams.set('xsort',sort);a.href=u.href;a.setAttribute('aria-label','Strana '+n);if(n===info.page)a.setAttribute('aria-current','page');a.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();page=n;render(true);},true);list.append(a);}return nav;
 }
 async function render(updateURL=false){
  if(destroyed)return;const token=++revision;target.setAttribute('aria-busy','true');loading?.remove();loading=el('p','xsearch-native-loading','Načítavam výsledky…');loading.setAttribute('role','status');target.prepend(loading);
  try{
   await options.ready;const data=await find(query,{},sort,500);if(token!==revision||destroyed)return;
   const info=slicePage(data.rows,data.total,page,size),nodes=await mapLimit(info.rows,3,nativeCard);if(token!==revision||destroyed)return;page=info.page;
   const heading=el('h4','search-products-heading','Produkty ('+info.total+')');heading.id='productsListHeading';heading.tabIndex=-1;
   const tools=el('div','xsearch-native-tools'),label=el('label','','Zoradiť: '),select=el('select','form-control');select.setAttribute('aria-label','Zoradiť produkty');
   for(const[v,t]of [['relevance','Najrelevantnejšie'],['price-up','Od najlacnejších'],['price-down','Od najdrahších'],['stock','Najprv vlastný sklad']]){const o=el('option','',t);o.value=v;o.selected=v===sort;select.append(o);}select.addEventListener('change',()=>{sort=select.value;page=1;render(true);});label.append(select);tools.append(label);
   if(data.corrections?.length)tools.append(el('span','xsearch-native-correction','Výsledky aj pre „'+data.correctedQuery+'“.'));
   const grid=el('div','products products-block');grid.id='products';grid.setAttribute('data-testid','productCards');for(let i=0;i<nodes.length;i++){nodes[i].setAttribute('data-xsearch-code',info.rows[i].code);grid.append(nodes[i]);}
   if(!nodes.length)grid.append(el('p','empty-content','Nenašli sme zhodu. Skúste iný názov alebo presný kód.'));
   const content=[heading,tools,grid,pager(info)];if(info.limited)content.push(el('p','','Zobrazuje sa prvých 500 zhôd. Spresnite vyhľadávanie.'));
   target.replaceChildren(...content);mounted=true;target.setAttribute('data-xsearch-native-results','active');target.setAttribute('aria-busy','false');for(const g of groups)g.node.hidden=true;
   if(updateURL){const u=new URL(win.location.href);u.searchParams.set('xpage',page);u.searchParams.set('xsort',sort);win.history.replaceState(null,'',u);}
   notify(grid);loading=null;
  }catch(error){if(token!==revision||destroyed)return;restore();const notice=el('p','xsearch-native-error','Rozšírené vyhľadávanie sa nepodarilo načítať. Zobrazujeme pôvodné výsledky. '),retry=el('button','btn btn-default','Skúsiť znova');retry.type='button';retry.addEventListener('click',()=>{notice.remove();render();});notice.append(retry);target.prepend(notice);controls=notice;}
 }
 return{render,destroy(){destroyed=true;revision++;restore();},get mounted(){return mounted;}};
}
return{codeKey,state,slicePage,searchURL,mapLimit,cleanCard,collectCards,create};
});
