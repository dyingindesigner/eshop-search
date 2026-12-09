'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const engine=require('../assets/search-engine');
const source=process.argv[2]||'data/search-preview-v3',output=process.argv[3]||'data/search-design/v3/validation.json';
const report={version:engine.version,checkedAt:new Date().toISOString(),shops:[],gates:[]};
for(const shop of ['ee','lightee']){
 const data=JSON.parse(fs.readFileSync(path.join(source,shop+'.json'),'utf8')),start=performance.now(),index=engine.prepare(data.products),buildMs=performance.now()-start,times=[],failures=[];
 const lookup=q=>{const t=performance.now(),r=engine.search(index,q);times.push(performance.now()-t);return r;};
 for(const p of data.products)if(lookup(p.code).rows[0]?.code!==p.code)failures.push({kind:'sku',query:p.code});
 const eans=new Map();for(const p of data.products)if(p.ean){if(!eans.has(p.ean))eans.set(p.ean,[]);eans.get(p.ean).push(p.code);}let checkedEans=0;
 for(const[ean,codes]of eans)if(codes.length===1){checkedEans++;if(lookup(ean).rows[0]?.code!==codes[0])failures.push({kind:'ean',query:ean});}
 const probes=[];for(const q of ['E27','E 27','IP44','IP 44','GU10','GU 10','30mA','30 mA','0,03 A','batérie skladom','LED žiarovka do 5 €','LED žiarovka E27 teplá do 5 eur skladom','rohová spojka na led pásik','rohová spojka 8mm','rohová spojka COB 8mm','bez časovača','elgrand zásuvka','rayovac 10','istič B16 1P','RCD','RCBO']){
  const r=lookup(q);for(const p of r.rows){for(const req of r.intent.requirements.filter(x=>!x.ignored)){if(req.key==='max')assert.ok(p.price<=req.value);if(req.key==='stock')assert.ok(p.stock>0);if(req.key==='timer')assert.ok(p._specs.timer.includes(req.value));}}
  probes.push({query:q,total:r.total,top:r.rows.slice(0,3).map(p=>({code:p.code,price:p.price})),requirements:r.intent.requirements});
 }
 for(const[a,b]of [['E27','E 27'],['IP44','IP 44'],['GU10','GU 10'],['30mA','30 mA'],['30mA','0,03 A']])assert.deepEqual(lookup(a).rows.map(p=>p.code),lookup(b).rows.map(p=>p.code),shop+' '+a+' / '+b);
 assert.ok(lookup('batérie skladom').total>0);assert.ok(lookup('rohová spojka na led pásik').rows.some(p=>p.code==='WM81'));assert.equal(lookup('rayovac 10').rows[0]?.code,'RA10/8');assert.equal(lookup('LC902S/S').rows[0]?.code,'LC902S/S');
 const sorted=times.sort((a,b)=>a-b),result={shop,products:data.products.length,codesChecked:data.products.length,uniqueEansChecked:checkedEans,failures,buildMs:Math.round(buildMs),queryP95Ms:+sorted[Math.floor(sorted.length*.95)].toFixed(2),queryMaxMs:+sorted.at(-1).toFixed(2),probes};report.shops.push(result);
 console.log(JSON.stringify({...result,probes:undefined}));
}
report.gates=['all exact codes top-1','all unique EANs top-1','equivalent technical spelling','price and stock constraints','negative timer constraint','corner connector synonyms','battery size relevance'];report.passed=report.shops.every(s=>!s.failures.length);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
