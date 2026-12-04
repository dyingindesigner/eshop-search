(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.EshopSearchIntent=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const norm=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 x ').replace(/(\d)[,.](?=\d)/g,'$1.').replace(/[^a-z0-9.]+/g,' ').replace(/\.(?!\d)/g,' ').trim().replace(/ +/g,' ');
const types={bulb:'Žiarovky',battery:'Batérie',charger:'Nabíjačky',connector:'Konektory a spojky',strip:'LED pásiky',mcb:'Ističe',rcd:'Prúdové chrániče',rcbo:'Ističochrániče',socket:'Zásuvky',frame:'Rámčeky',adapter:'Redukcie a adaptéry'};
function type(text){const t=norm(text);if(/istic.?chranic|rcbo|kombinovan.{0,30}(?:chranic|istic)|chranic.{0,12}s istic/.test(t))return'rcbo';if(/\brccb\b|\brcd\b|prudov.{0,3} chranic/.test(t))return'rcd';if(/\bmcb\b|\bistic(?:e|ov|a)?\b/.test(t))return'mcb';if(/\bredukci|\badapter|\bobjimk/.test(t))return'adapter';if(/\bnabijack|\bnabijeck/.test(t))return'charger';if(/\bkonektor|\bspojk/.test(t))return'connector';if(/led (?:pasik|pasy|pasov|pas|pasky)/.test(t))return'strip';if(/\b(?:ziarov|zarov)k(?:a|y|u|ou|e|ach|am|ami|ov|iek)\b/.test(t))return'bulb';if(/\bbateri(?:a|e|i|u|ou)\b|\bbaterk[ayui]?\b/.test(t))return'battery';if(/\bram(?:cek|ik)/.test(t))return'frame';if(/\bzasuvk/.test(t))return'socket';return null;}
const titles={socket:'Pätica',ip:'Krytie',current:'Menovitý prúd',residual:'Reziduálny prúd',poles:'Počet pólov',curve:'Charakteristika',power:'Príkon',cct:'Teplota svetla',width:'Šírka pásika',batterySize:'Veľkosť batérie',timer:'Časovač',technology:'Technológia pásika',light:'Farba svetla',dimmable:'Stmievateľné'};
function specs(p){
 const facts={};const add=(k,v)=>{if(v!=null&&v!==''){if(!facts[k])facts[k]=[];if(!facts[k].includes(String(v)))facts[k].push(String(v));}};
 const name=norm(p.name),entries=Object.entries(p.params||{}),copy=norm((p.shortDescription||'')+' '+(p.description||''));
 const labelled=[...copy.matchAll(/\b(?:prud|vykon|prikon|patica|krytie|sirka)\s+(?:je\s+)?\d+(?:\.\d+)?\s*(?:ma|a|w|mm|cm|v|k)\b/g)].map(m=>m[0]).join(' ');
 const text=norm(p.name+' '+(type(p.name)==='mcb'?p.code:'')+' '+entries.map(([k,v])=>k+' '+[].concat(v).join(' ')).join(' ')+' '+labelled);
 const collect=(re,k,convert=m=>m[1])=>{for(const m of text.matchAll(re))add(k,convert(m));};
 collect(/\b(e\s*\d{2}|gu\s*\d{1,2}|g9|g4|g13|gx53)\b/g,'socket',m=>m[1].replace(/ /g,'').toUpperCase());collect(/\bip\s*(\d{2})\b/g,'ip',m=>'IP'+m[1]);
 collect(/\b(\d+(?:\.\d+)?)\s*ma\b/g,'residual',m=>+m[1]+' mA');collect(/\b(\d+(?:\.\d+)?)\s*a\b/g,'current',m=>+m[1]+' A');
 for(const a of facts.current||[])if(parseFloat(a)>0&&parseFloat(a)<1)add('residual',+(parseFloat(a)*1000).toFixed(6)+' mA');
 collect(/\b([bcd])[ .]*(\d{1,3})(?:\b|[/.])/g,'curve',m=>m[1].toUpperCase());for(const m of text.matchAll(/\b[bcd][ .]*(\d{1,3})(?:\b|[/.])/g))add('current',+m[1]+' A');
 collect(/\b(\d)\s*p\b/g,'poles');collect(/\b(\d+(?:\.\d+)?)\s*w\b/g,'power',m=>+m[1]+' W');collect(/\b(\d{4})\s*k\b/g,'cct',m=>m[1]+' K');
 if(type(p.name)==='connector')collect(/\b(\d+(?:\.\d+)?)\s*mm\b/g,'width',m=>+m[1]+' mm');if(/\bcob\b/.test(text))add('technology','COB');if(/\bsmd\b/.test(text))add('technology','SMD');
 if(/\brayovac\b/.test(name)){const m=name.match(/\b(10|13|312|675)\b/);if(m)add('batterySize',m[1]);}
 for(const [key,value]of entries){const k=norm(key),v=norm([].concat(value).join(' '));if(/pocet polov|^poly$/.test(k)){const m=v.match(/\b([1-4])\b/);if(m)add('poles',m[1]);}if(/velkost baterie/.test(k))add('batterySize',v);if(/casovac/.test(k)){if(/^(?:nie|ne|bez|0)$/.test(v))facts.timer=['Nie'];else if(/ano|yes|6.?18|\d+\s*h/.test(v))facts.timer=['Áno'];}}
 if(!facts.timer){if(/\bbez casovaca\b/.test(name))add('timer','Nie');else if(/\bcasovac\w*\b/.test(name))add('timer','Áno');else if(/\bcasovac\w*\b/.test(norm(p.shortDescription)))add('timer','Áno');}
 if(/tepl[ayoeu]+ biel/.test(text))add('light','Teplá biela');if(/studen[ayoeu]+ biel/.test(text))add('light','Studená biela');if(/neutraln[ayoeu]+ biel/.test(text))add('light','Neutrálna biela');
 if(/\b(?:nestmievatel|bez stmievania)/.test(text))add('dimmable','Nie');else if(/\bstmievatel/.test(text))add('dimmable','Áno');
 const conflicts=[];
 // Conflicting catalogue values are unknown, not multiple valid specifications.
 for(const[key,re,unit]of [['power',/\b(\d+(?:\.\d+)?)\s*w\b/g,' W'],['residual',/\b(\d+(?:\.\d+)?)\s*ma\b/g,' mA'],['current',/\b(\d+(?:\.\d+)?)\s*a\b/g,' A']]){
  const named=[...name.matchAll(re)].map(m=>+m[1]+unit);
  if(named.length&&facts[key]?.some(v=>!named.includes(v))){conflicts.push({field:key,values:facts[key]});delete facts[key];}
 }
 if(facts.timer?.includes('Nie')&&/\bcasovac\w*\b/.test(name)&&!/\bbez casovaca\b/.test(name)){conflicts.push({field:'timer',values:['Áno','Nie']});delete facts.timer;}
 Object.defineProperty(facts,'_conflicts',{value:conflicts});return facts;
}
function interpret(query,ignore=[]){
 let text=norm(String(query).replace(/€/g,' eur '));const requirements=[],ignored=new Set(ignore),put=(key,value,label)=>requirements.push({key,value,label:label||titles[key]+': '+value,ignored:ignored.has(key)});
 text=text.replace(/\bod\s*(\d+(?:\.\d+)?)\s+do\s*(\d+(?:\.\d+)?)\s*(?:eur|euro)\b/g,(_,a,b)=>{put('min',+a,'Cena od '+a+' €');put('max',+b,'Cena do '+b+' €');return' ';});
 const price='(\\d+(?:\\.\\d+)?)\\s*(?:eur(?:a|o|os)?|euro)';
 text=text.replace(new RegExp('\\b(?:do|max(?:imalne)?|najviac)\\s*'+price+'\\b','g'),(_,n)=>{put('max',+n,'Cena do '+n+' €');return' ';});text=text.replace(new RegExp('\\b(?:od|min(?:imalne)?|najmenej)\\s*'+price+'\\b','g'),(_,n)=>{put('min',+n,'Cena od '+n+' €');return' ';});
 text=text.replace(/\b(?:na sklade|skladom|ihned k odberu)\b/g,()=>{put('stock',true,'Vlastný sklad');return' ';});text=text.replace(/\bbez casovaca\b/g,()=>{put('timer','Nie');return' ';});text=text.replace(/\bs casovacom\b/g,()=>{put('timer','Áno');return' ';});
 text=text.replace(/\b(e\s*\d{2}|gu\s*\d{1,2}|g9|g4|g13|gx53)\b/g,(_,v)=>{put('socket',v.replace(/ /g,'').toUpperCase());return' ';});text=text.replace(/\bip\s*(\d{2})\b/g,(_,v)=>{put('ip','IP'+v);return' ';});
 text=text.replace(/\b(\d+(?:\.\d+)?)\s*ma\b/g,(_,v)=>{put('residual',+v+' mA');return' ';});text=text.replace(/\b(\d+(?:\.\d+)?)\s*a\b/g,(_,v)=>{if(+v>0&&+v<1)put('residual',+(+v*1000).toFixed(6)+' mA');else put('current',+v+' A');return' ';});text=text.replace(/\b([bcd])[ .]*(\d{1,3})\b/g,(_,c,v)=>{put('curve',c.toUpperCase());put('current',+v+' A');return' ';});
 text=text.replace(/\b([1-4])\s*p\b/g,(_,v)=>{put('poles',v);return' ';});text=text.replace(/\b(\d+(?:\.\d+)?)\s*w\b/g,(_,v)=>{put('power',+v+' W');return' ';});text=text.replace(/\b(\d{4})\s*k\b/g,(_,v)=>{put('cct',v+' K');return' ';});
 const productType=type(text);if(productType)put('type',productType,types[productType]);if(productType==='connector')text=text.replace(/\b(\d+(?:\.\d+)?)\s*(mm|cm)\b/g,(_,v,u)=>{put('width',+(+v*(u==='cm'?10:1)).toFixed(6)+' mm');return' ';});
 if(/\brayovac\b/.test(text))text=text.replace(/\b(10|13|312|675)\b/,(_,v)=>{put('batterySize',v);return' ';});
 for(const [re,value]of [[/\btepl[ayoeu]+(?:\s+biel[ayoeu]+)?\b/g,'Teplá biela'],[/\bstuden[ayoeu]+(?:\s+biel[ayoeu]+)?\b/g,'Studená biela'],[/\bneutraln[ayoeu]+(?:\s+biel[ayoeu]+)?\b/g,'Neutrálna biela']])text=text.replace(re,()=>{put('light',value);return' ';});if(productType==='connector')text=text.replace(/\b(cob|smd)\b/g,(_,v)=>{put('technology',v.toUpperCase());return' ';});
 text=text.replace(/\b(?:istic.?chranic|rcbo)\b/g,'kombinovany chranic').replace(/\b(?:rccb|rcd)\b/g,'prudovy chranic');
 return{text:text.trim(),requirements:[...new Map(requirements.map(r=>[r.key+'|'+r.value,r])).values()],type:productType};
}
function matches(p,r){if(r.ignored)return true;switch(r.key){case'type':return p._searchData.type===r.value;case'stock':return p.stock>0;case'min':return p.price!=null&&p.price>=r.value;case'max':return p.price!=null&&p.price<=r.value;default:return p._searchData.facts[r.key]?.includes(String(r.value))||false;}}
return{norm,type,types,titles,specs,interpret,matches};
});
