(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.EshopSearchEngine=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const intentEngine=typeof module==='object'&&module.exports?require('./search-intent.js'):self.EshopSearchIntent;
const literal=v=>String(v??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,'');
const arr=v=>[].concat(v||[]).filter(x=>x!==''&&x!=null);
const norm=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 x ').replace(/(\d)[,.](?=\d)/g,'$1.').replace(/[^a-z0-9.]+/g,' ').replace(/\.(?!\d)/g,' ').trim().replace(/ +/g,' ');
const compact=v=>norm(v).replace(/[^a-z0-9]/g,'');
const groups=[['ramcek','ramik','ramiky','ramceky','ramcekov','ramikov'],['ziarovka','ziarovky','ziaroviek','ziarovku'],['bateria','baterky','baterie','baterii','bateriu'],['istic','istice','isticov','istica'],['chranic','chranice','chranicov','chranica'],['zasuvka','zasuvky','zasuviek','zasuvku'],['vypinac','vypinace','vypinacov'],['svietidlo','svietidla','svietidiel'],['retaz','retaze','retazec','retazce','retazcov'],['vianocny','vianocna','vianocne','vianocnych'],['svetelny','svetelna','svetelne','svetelnych'],['teply','tepla','teple','teplou'],['studeny','studena','studene','studenou'],['biely','biela','biele','bielou'],['cierny','cierna','cierne','ciernou'],['casovac','casovacom','casovaca'],['vonkajsi','vonkajsia','vonkajsie','vonkajsich'],['vnutorny','vnutorna','vnutorne','vnutornych'],['bezskrutkovy','bezskrutkova','bezskrutkove','bezskrutkovym'],['kabel','kable','kablov']];
groups.push(['pasik','pasiky','pasikov','pas','pasy','pasov','pasky','pasok'],['rohovy','rohova','rohove','pravouhly','pravouhla','pravouhle'],['konektor','konektory','spojka','spojky','spojku'],['nabijacka','nabijacky','nabijecka']);
const synonyms=Object.fromEntries(groups.flatMap(g=>g.map(w=>[w,g[0]]))),canon=w=>synonyms[w]||w;
const stops=new Set(['a','aj','v','vo','na','do','pre','s','so','z','zo','od','k','ku','je','sa','pri']);
const units=new Set(['a','ma','v','kv','w','kw','mw','kwh','hz','khz','mhz','lm','lx','k','m','cm','mm','mm2','m2','m3','kg','g','ah','mah','ks']);
function words(v){const a=norm(v).replace(/\b([bcd])\.(?=\d)/g,'$1').match(/[a-z0-9]+(?:\.\d+)?/g)||[],out=[];for(let i=0;i<a.length;i++){let w=a[i];if(/^\d+(?:\.\d+)?$/.test(w)&&units.has(a[i+1]))w+=a[++i];else if(/^(?:[bcd]|ip|gu|e)$/.test(w)&&/^\d+$/.test(a[i+1]||''))w+=a[++i];out.push(canon(w));}return out;}
function tokens(v){return words(v).filter(t=>!stops.has(t));}
function distance(a,b,max=2){if(a===b)return 0;if(Math.abs(a.length-b.length)>max)return max+1;let prev=Array.from({length:b.length+1},(_,i)=>i),older;for(let i=1;i<=a.length;i++){const row=[i];let min=i;for(let j=1;j<=b.length;j++){let n=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));if(older&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])n=Math.min(n,older[j-2]+1);row[j]=n;min=Math.min(min,n);}if(min>max)return max+1;older=prev;prev=row;}return prev[b.length];}
const budget=t=>/\d/.test(t)?0:t.length>=9?2:t.length>=5?1:0;
const near=(a,b)=>/\d/.test(a+b)?a===b:distance(a,b,budget(a))<=budget(a);
const fields=[['code','Kód',20],['name','Názov',12],['brand','Značka',10],['shortDescription','Krátky popis',6],['description','Popis',3],['params','Parametre',2],['category','Kategória',1.5]];
function prepare(rows){
 const postings=new Map(),lengths=new Map(),aliases=new Map(),literals=new Map(),brands=new Set();
 const index=rows.map((row,id)=>{
  const p={category:'',...row,params:{...(row.params||{})}},all=new Map(),facts=intentEngine.specs(row),type=intentEngine.type(row.name);for(const t of tokens(p.brand))if(/^[a-z]{4,}$/.test(t))brands.add(t);for(const[k,v]of Object.entries(facts))if(!p.params[intentEngine.titles[k]])p.params[intentEngine.titles[k]]=v.length===1?v[0]:v;
  for(const [map,key]of [[aliases,compact(p.code)],[literals,literal(p.code)]]){if(!map.has(key))map.set(key,[]);map.get(key).push(id);}
  for(const c of facts._conflicts)for(const k of Object.keys(p.params))if(c.field==='power'&&/^(?:vykon|prikon)$/.test(norm(k)))delete p.params[k];
  const data=fields.map(([name,label,weight])=>{
   const text=String(name==='params'?Object.entries(p.params||{}).flatMap(([k,v])=>[k,...[].concat(v)]).join(' '):p[name]||'');
   const ts=tokens(text),positions=new Map();ts.forEach((t,i)=>{if(!positions.has(t))positions.set(t,[]);positions.get(t).push(i);});return {name,label,weight,text,tokens:ts,positions};
  });
  data.forEach((f,fi)=>{for(const t of f.positions.keys()){if(!all.has(t))all.set(t,[]);all.get(t).push(fi);if(!postings.has(t))postings.set(t,new Set());postings.get(t).add(id);}});
  Object.defineProperty(p,'_searchData',{value:{id,fields:data,terms:all,code:compact(p.code),ean:compact(p.ean),literal:literal(p.code),facts,type}});return p;
 });
 for(const t of postings.keys()){if(!lengths.has(t.length))lengths.set(t.length,[]);lengths.get(t.length).push(t);}
 Object.defineProperty(index,'_search',{value:{postings,lengths,aliases,literals,brands,cache:new Map()}});return index;
}
// Learn brand vocabulary separately from product prose. A missing pair of letters
// in Rayovac is recoverable; numeric model identifiers are never fuzzy-rewritten.
function recoverBrands(index,q){
 const corrections=[];
 const query=q.split(/(\s+)/).map(part=>{
  if(!/^[\p{L}]{4,}$/u.test(part))return part;
  const t=norm(part);if(index._search.postings.has(t))return part;
  const max=t.length>=5?2:1,options=[];
  for(const w of index._search.brands){
   if(w.startsWith(t)||Math.abs(w.length-t.length)>max)continue;
   const edits=distance(t,w,max);
   if(edits>max||edits===2&&(t.slice(0,2)!==w.slice(0,2)||t.length/w.length<.65))continue;
   options.push({word:w,edits});
  }
  options.sort((a,b)=>a.edits-b.edits);
  if(!options.length||options[1]?.edits===options[0].edits)return part;
  corrections.push({from:part,to:options[0].word,edits:options[0].edits,kind:'brand'});return options[0].word;
 }).join('');
 return{query,corrections};
}
function expand(index,t,last){
 const meta=index._search,key=t+'|'+last;if(meta.cache.has(key))return meta.cache.get(key);
 const found=new Map();if(meta.postings.has(t))found.set(t,{term:t,edits:0,kind:'exact',quality:1});const max=budget(t);
 for(const[len,list]of meta.lengths){
  if(!(last&&!/\d/.test(t)&&t.length>=2&&len>t.length)&&Math.abs(len-t.length)>max)continue;
  for(const w of list){
   if(found.has(w))continue;
   if(last&&!/\d/.test(t)&&t.length>=2&&w.startsWith(t)){found.set(w,{term:w,edits:0,kind:'prefix',quality:.82});continue;}
   if(!max||/\d/.test(w)||Math.abs(len-t.length)>max)continue;
   const d=distance(t,w,max);if(d<=max)found.set(w,{term:w,edits:d,kind:'fuzzy',quality:d===1?.55:.32});
  }
 }
 const out=[...found.values()];if(meta.cache.size>=128)meta.cache.delete(meta.cache.keys().next().value);meta.cache.set(key,out);return out;
}
function queryPlan(index,q){
 const ts=[...new Set(tokens(q))].slice(0,12),expanded=ts.map((t,i)=>expand(index,t,i===ts.length-1));
 const sets=expanded.map(options=>{const out=new Set();for(const o of options)for(const id of index._search.postings.get(o.term))out.add(id);return out;});
 const ordered=[...sets].sort((a,b)=>a.size-b.size),candidates=ordered.length?[...ordered[0]].filter(id=>ordered.every(s=>s.has(id))):index.map((_,i)=>i);
 return {ts,expanded,candidates};
}
function evaluate(p,q,plan,index){
 const d=p._searchData,cq=compact(q);
 if(cq&&d.literal===literal(q))return {score:200000000,edits:0,kind:'identifier',hits:[]};
 if(cq&&(d.ean&&d.ean===cq||d.code===cq&&index._search.aliases.get(cq)?.length===1))return {score:100000000,edits:0,kind:'identifier',hits:[]};
 if(cq.length>=3&&(d.code.startsWith(cq)||d.ean&&d.ean.startsWith(cq)))return {score:1000000+1000/cq.length,edits:0,kind:'identifier-prefix',hits:[]};
 let score=0,edits=0;const hits=[];
 for(let i=0;i<plan.ts.length;i++){
  let best;
  for(const o of plan.expanded[i])for(const fi of d.terms.get(o.term)||[]){
   const f=d.fields[fi];if(f.name==='code'&&o.kind==='fuzzy')continue;
   const idf=1+Math.min(2,Math.log(1+index.length/(index._search.postings.get(o.term).size||1)))/2,value=f.weight*o.quality*idf;
   if(!best||o.edits<best.edits||o.edits===best.edits&&value>best.value)best={...o,fi,value};
  }
  if(!best)return null;score+=best.value;edits+=best.edits;hits.push(best);
 }
 if(!hits.length)return null;
 // Phrase/proximity bonuses are bounded; repeating copy does not improve rank.
 for(const f of d.fields)if(hits.every(h=>f.positions.has(h.term))){
  if(f.tokens.join(' ').includes(plan.ts.join(' ')))score+=f.weight*.5;
  const pos=hits.map(h=>f.positions.get(h.term)[0]);if(Math.max(...pos)-Math.min(...pos)<=hits.length+3)score+=f.weight*.15;
 }
 return {score,edits,kind:edits?'fuzzy':'text',hits};
}
function rank(p,q){if(!q.trim())return 1;const index=prepare([p]),r=evaluate(index[0],q,queryPlan(index,q),index);return r?r.score:0;}
function matched(p,f,omit){if(f.orderable&&p.visibility==='blocked')return false;if(omit!=='stock'&&f.stock&&!(p.stock>0))return false;if(omit!=='brand'&&arr(f.brand).length&&!arr(f.brand).includes(p.brand))return false;if(omit!=='category'&&arr(f.category).length&&!arr(f.category).some(c=>p.category===c||p.category.startsWith(c+' > ')))return false;if(omit!=='price'&&((f.min!==''&&f.min!=null&&(p.price==null||p.price<Number(f.min)))||(f.max!==''&&f.max!=null&&(p.price==null||p.price>Number(f.max)))))return false;for(const[k,v]of Object.entries(f.params||{}))if(k!==omit&&arr(v).length&&!arr(p.params?.[k]).some(x=>arr(v).includes(x)))return false;return true;}
function counts(rows,key){const map=new Map();for(const p of rows){const val=key==='brand'?p.brand:key==='category'?p.category:p.params?.[key];for(const v of new Set([].concat(val||[])))if(v)map.set(v,(map.get(v)||0)+1);}return[...map].map(([value,count])=>({value,count})).sort((a,b)=>b.count-a.count||a.value.localeCompare(b.value,'sk'));}
function excerpt(text,terms,max=170){const chunks=String(text).match(/[\p{L}\p{N}.,]+|[^\p{L}\p{N}.,]+/gu)||[];let at=0,first=-1;for(const chunk of chunks){if(words(chunk).some(t=>terms.includes(t))){first=at;break;}at+=chunk.length;}let start=Math.max(0,first-50);if(start)start=Math.max(0,text.lastIndexOf(' ',start)+1);let end=Math.min(text.length,start+max);if(end<text.length){const boundary=text.lastIndexOf(' ',end);if(boundary>start)end=boundary;}return(start?'…':'')+text.slice(start,end)+(end<text.length?'…':'');}
function segments(text,terms){return(String(text).match(/[\p{L}\p{N}.,]+|[^\p{L}\p{N}.,]+/gu)||[]).map(text=>({text,match:words(text).some(t=>terms.includes(t))}));}
function present(p,r){
 const {description,shortDescription,...publicRow}=p,words=[...new Set(r.hits.map(h=>h.term))],needed=r.hits.map(h=>p._searchData.fields[h.fi]).sort((a,b)=>a.weight-b.weight)[0],f=needed&&['shortDescription','description','params'].includes(needed.name)?needed:null;
 return {...publicRow,_specs:p._searchData.facts,_quality:{conflicts:p._searchData.facts._conflicts},_match:{kind:r.kind,edits:r.edits,words,field:f?.name||'name',label:f?.label||'Názov',snippet:f?excerpt(f.text,words):'',score:Math.round(r.score*100)/100}};
}
function search(index,q,filters={},sort='relevance',limit=24){
 q=String(q||'').slice(0,160).trim();const cq=compact(q),exact=index._search.literals.has(literal(q))||index.some(p=>p._searchData.ean&&p._searchData.ean===cq)||index._search.aliases.get(cq)?.length===1;
 const recovery=exact?{query:q,corrections:[]}:recoverBrands(index,q);
 const intent=exact?{text:q,requirements:[],type:null}:intentEngine.interpret(recovery.query,arr(filters.ignoreIntent));
 const plan=queryPlan(index,intent.text),ids=new Set(plan.candidates);if(!q)index.forEach((_,i)=>ids.add(i));
 if(cq)for(const p of index)if(p._searchData.code===cq||p._searchData.ean===cq||cq.length>=3&&p._searchData.code.startsWith(cq))ids.add(p._searchData.id);
 const ranked=[...ids].map(id=>{const p=index[id],result=!q||!plan.ts.length&&intent.requirements.length?{score:1,edits:0,kind:'browse',hits:[]}:evaluate(p,exact?q:intent.text,plan,index);if(result&&recovery.corrections.length){result.edits+=recovery.corrections.reduce((sum,c)=>sum+c.edits,0);result.kind='fuzzy';}return{p,...result};}).filter(r=>r.score>0&&intent.requirements.every(req=>intentEngine.matches(r.p,req))&&recovery.corrections.every(c=>tokens(r.p.brand).includes(c.to)||!r.p.brand&&tokens(r.p.name).includes(c.to))),base=ranked.map(r=>r.p),selected=ranked.filter(r=>matched(r.p,filters));
 const relevance=(a,b)=>Number(b.score>=1000000)-Number(a.score>=1000000)||(a.score>=1000000&&b.score>=1000000?b.score-a.score:0)||a.edits-b.edits||b.score-a.score||Number(b.p.stock>0)-Number(a.p.stock>0)||a.p.name.localeCompare(b.p.name,'sk');
 selected.sort((a,b)=>sort==='price-up'?(a.p.price??Infinity)-(b.p.price??Infinity)||relevance(a,b):sort==='price-down'?(b.p.price??-Infinity)-(a.p.price??-Infinity)||relevance(a,b):sort==='stock'?Number(b.p.stock>0)-Number(a.p.stock>0)||relevance(a,b):relevance(a,b));
 const facets={brand:counts(base.filter(p=>matched(p,filters,'brand')),'brand'),category:counts(base.filter(p=>matched(p,filters,'category')),'category'),stock:base.filter(p=>p.stock>0&&matched(p,filters,'stock')).length,params:{}};
 const paramCounts=new Map();for(const p of base)for(const[k,val]of Object.entries(p.params||{})){
  if(/^(?:vyrobca|znacka|kod vyrobcu|ean)$/i.test(norm(k))||!matched(p,filters,k))continue;
  if(!paramCounts.has(k))paramCounts.set(k,new Map());const map=paramCounts.get(k);
  for(const v of new Set([].concat(val||[])))if(v)map.set(v,(map.get(v)||0)+1);
 }
 const byType={mcb:['menovity prud','pocet polov','charakteristika'],rcd:['rezidualny prud','menovity prud','pocet polov','typ chranica'],rcbo:['rezidualny prud','menovity prud','pocet polov','charakteristika'],connector:['sirka pasika','technologia pasika'],bulb:['patica','prikon','farba svetla','teplota svetla','stmievatelne'],battery:['velkost baterie','oznacenie iec']};
 const typeCounts=new Map();for(const p of base)if(p._searchData.type)typeCounts.set(p._searchData.type,(typeCounts.get(p._searchData.type)||0)+1);
 const leadingType=[...typeCounts].sort((a,b)=>b[1]-a[1])[0],contextType=intent.type||(leadingType&&leadingType[1]>=base.length*.6?leadingType[0]:null);
 const preferred=byType[contextType]||['farba svetla','farba','patica','vykon','krytie','napajanie','menovity prud','pocet polov'];
 const priority=k=>preferred.indexOf(norm(k))<0?100:preferred.indexOf(norm(k));
 for(const k of [...new Set([...paramCounts.keys(),...Object.keys(filters.params||{})])].sort((a,b)=>priority(a)-priority(b)||a.localeCompare(b,'sk'))){
  const a=[...(paramCounts.get(k)||[])].map(([value,count])=>({value,count})).sort((a,b)=>b.count-a.count||a.value.localeCompare(b.value,'sk'));
  if((a.length>=1&&a.length<=80)||filters.params?.[k])facets.params[k]=a;
 }
 const ancestors=new Map();for(const p of base.filter(p=>matched(p,filters,'category'))){const parts=p.category.split(' > ');for(let n=1;n<=parts.length;n++){const key=parts.slice(0,n).join(' > ');if(key)ancestors.set(key,(ancestors.get(key)||0)+1);}}facets.category=[...ancestors].map(([value,count])=>({value,count})).sort((a,b)=>a.value.localeCompare(b.value,'sk'));
 const suggestions=[];if(q){if(!intent.requirements.length){const corrected=plan.ts.map((t,i)=>plan.expanded[i].find(o=>o.edits===0)?.term||[...plan.expanded[i]].sort((a,b)=>a.edits-b.edits)[0]?.term||t).join(' ');if(corrected&&norm(corrected)!==norm(intent.text))suggestions.push({query:corrected,kind:'Oprava zápisu'});}for(const r of selected.slice(0,3)){const name=r.p.name.split(/,(?![0-9])|–| - /)[0];if(!suggestions.some(s=>s.query===name))suggestions.push({query:name,kind:'Produktový názov'});}}
 const alternatives=[];if(!selected.length){for(const req of intent.requirements.filter(r=>!r.ignored).slice(0,8)){let count=0;for(const id of ids){const p=index[id];if(matched(p,filters)&&intent.requirements.every(r=>r===req||intentEngine.matches(p,r))&&evaluate(p,intent.text,plan,index))count++;}if(count)alternatives.push({key:req.key,label:'Bez podmienky „'+req.label+'“',count});}}
 return {total:selected.length,queryTotal:base.length,rows:selected.slice(0,Math.min(500,Math.max(1,limit))).map(r=>present(r.p,r)),facets,fuzzyCount:selected.filter(r=>r.edits>0).length,intent,corrections:recovery.corrections,correctedQuery:recovery.query,suggestions:suggestions.slice(0,4),alternatives};
}
return{version:'4.0.1',interpret:intentEngine.interpret,specs:intentEngine.specs,productType:intentEngine.type,norm,compact,prepare,rank,search,near,distance,tokens,segments};
});
