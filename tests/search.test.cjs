'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),engine=require('../assets/search-engine.js');
const index=engine.prepare([
 {code:'KAF50DLEDWW',ean:'5991234567890',name:'Somogyi vianočný záves 50 LED',brand:'Somogyi',category:'Vianoce',price:12,stock:0,params:{Farba:'Teplá biela'}},
 {code:'753180',ean:'3414970000001',name:'Legrand Valena zásuvka biela',brand:'Legrand',category:'Zásuvky',price:5,stock:100,params:{Farba:'Biela'}},
 {code:'C16',ean:'',name:'Eaton istič C16',brand:'Eaton',category:'Ističe',price:4,stock:0,params:{Póly:'1'}},
 {code:'C10',ean:'',name:'Eaton istič C10',brand:'Eaton',category:'Ističe',price:3,stock:5,params:{Póly:'1'}},
 {code:'unknown-price',ean:'',name:'Legrand rámik čierny',brand:'Legrand',category:'Rámčeky',price:null,stock:0,params:{Farba:'Čierna'}}
]);
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');const scope={URL,self:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/search-feed.js'),'utf8'),scope);const feed=scope.self.EshopSearchFeed;
test('public feed keeps shop boundaries, hidden records and unsafe URLs out',()=>{const p={code:'TEST',name:'Test',url:'https://www.elektroenergy.sk/test/',visibility:'visible',price:'12,30',stock:'0'};const text=JSON.stringify({format:'eshop-search-v1',shop:'ee',products:[p,{...p,code:'HIDDEN',visibility:'hidden'},{...p,code:'WRONG',url:'https://www.lightee.sk/test/'},{...p,code:'INTERNAL',name:'EEsync TEST'},{...p,code:'JS',url:'javascript:alert(1)'}]});const a=feed.parse(text,{shop:'ee',origin:'https://www.elektroenergy.sk'});assert.equal(a.length,1);assert.equal(a[0].price,12.3);assert.equal(a[0].stock,0);assert.throws(()=>feed.parse(text,{shop:'lightee',origin:'https://www.lightee.sk'}));assert.equal(feed.number('1.234,56 EUR'),1234.56);});
test('exact code and EAN win, code separators are normalized',()=>{assert.equal(engine.search(index,'kaf 50 dled ww').rows[0].code,'KAF50DLEDWW');assert.equal(engine.search(index,'5991234567890').rows[0].code,'KAF50DLEDWW');assert.equal(engine.search(index,'753180').total,1);});
test('Slovak accents, controlled synonyms and letter typos work without changing numerical models',()=>{assert.equal(engine.search(index,'zasuvka').rows[0].code,'753180');assert.equal(engine.search(index,'legrnad').total,2);assert.equal(engine.search(index,'ramcek').rows[0].code,'unknown-price');assert.equal(engine.search(index,'C17').total,0);assert.equal(engine.search(index,'C16').total,1);});
test('facets cover the complete match set, physical stock is distinct from backordering',()=>{const r=engine.search(index,'eaton',{stock:true},'relevance',1);assert.equal(r.total,1);assert.equal(r.rows[0].code,'C10');assert.equal(r.facets.stock,1);assert.equal(engine.search(index,'',{brand:'Legrand',params:{Farba:'Biela'}}).total,1);assert.equal(engine.search(index,'',{min:4,max:5}).total,2);});
test('unknown prices sort after known prices in both directions; pages do not invent totals',()=>{for(const sort of ['price-up','price-down'])assert.equal(engine.search(index,'legrand',{},sort).rows.at(-1).code,'unknown-price');const r=engine.search(index,'',{},'relevance',2);assert.equal(r.rows.length,2);assert.equal(r.total,5);});
test('multiple filter values match individually and counts do not duplicate products',()=>{const a=engine.prepare([{code:'MULTI',name:'Viacfarebný produkt',price:1,stock:1,params:{Farba:['Biela','Čierna','Biela']}}]);assert.equal(engine.search(a,'',{params:{Farba:'Biela'}}).total,1);assert.equal(engine.search(a,'',{params:{Farba:'Čierna'}}).total,1);assert.deepEqual(engine.search(a,'').facets.params.Farba.map(x=>x.count),[1,1]);});

test('name, short copy, long copy and parameters have descending priority without repetition gaming',()=>{
 const a=engine.prepare([{code:'P',name:'Produkt P',params:{Funkcia:'magnetický'}},{code:'D',name:'Produkt D',description:'magnetický '.repeat(400)},{code:'S',name:'Produkt S',shortDescription:'magnetický'},{code:'N',name:'Magnetický výrobok'}]);
 assert.deepEqual(engine.search(a,'magneticky').rows.map(p=>p.code),['N','S','D','P']);
});
test('exact description matches precede typo matches in the title; snippets explain the result',()=>{
 const a=engine.prepare([{code:'TYPO',name:'Magneticky držiak'},{code:'EXACT',name:'Držiak',description:'Používa sa ako magneticka montáž.'}]);
 const r=engine.search(a,'magneticka');assert.equal(r.rows[0].code,'EXACT');assert.equal(r.rows[0]._match.field,'description');assert.match(r.rows[0]._match.snippet,/magneticka/);assert.ok(r.fuzzyCount);
});
test('long words tolerate two edits and transpositions; short words and model digits stay exact',()=>{
 const a=engine.prepare([{code:'X',name:'Elektroinštalácia Eaton istič C16',description:'Prúd 30 mA, výkon 10 W.'}]);
 assert.equal(engine.search(a,'elektrointalcia').total,1);assert.equal(engine.search(a,'eaton').total,1);
 for(const q of ['C17','300mA','31mA','11W','eata'])assert.equal(engine.search(a,q).total,0,q);
 for(const q of ['C 16','30mA','30 mA','10W','10 W'])assert.equal(engine.search(a,q).total,1,q);
});
test('a multiword query can span title and description but never silently drops an unmatched requirement',()=>{
 const a=engine.prepare([{code:'A',name:'Legrand zásuvka',description:'Pripojenie bezskrutkové, do interiéru.'},{code:'B',name:'Legrand zásuvka',description:'Pripojenie skrutkové.'}]);
 assert.equal(engine.search(a,'legrnad zasuvka bezskrutkove').rows[0].code,'A');
 assert.equal(engine.search(a,'legrand zasuvka neexistujucemalynonsens').total,0);
});
test('a known identifier wins even when absent from the title; numerical identifiers are never corrected',()=>{
 const a=engine.prepare([{code:'TL-CONBP116BK',ean:'1234567890123',name:'Batoh'},{code:'Y',name:'TL CONBP116BK a príslušenstvo'}]);
 assert.equal(engine.search(a,'tl conbp116bk').rows[0].code,'TL-CONBP116BK');assert.equal(engine.search(a,'1234567890124').total,0);
});
test('public v2 JSON retains searchable copy, excludes private fields and strips embedded code',()=>{
 const text=JSON.stringify({format:'eshop-search-v2',shop:'ee',origin:'https://www.elektroenergy.sk',generatedAt:'2026-12-04T08:00:00Z',products:[{code:'X',name:'Produkt',url:'https://www.elektroenergy.sk/x/',description:'<style>secret-css</style><script>secret-js</script><p>bezskrutkové pripojenie</p>',shortDescription:'<p>Krátky popis</p>',INTERNAL_NOTE:'never-public',purchasePrice:12,params:{Farba:'Biela'}}]});
 const a=feed.parse(text,{shop:'ee',origin:'https://www.elektroenergy.sk'});
 assert.equal(a.generatedAt,'2026-12-04T08:00:00Z');assert.equal(a[0].description,'bezskrutkové pripojenie');assert.equal(a[0].shortDescription,'Krátky popis');assert.ok(!JSON.stringify(a).includes('never-public'));assert.ok(!('purchasePrice'in a[0]));
 assert.throws(()=>feed.parse(text,{shop:'ee',origin:'https://www.lightee.sk'}));
});
test('safe highlighting round-trips text and identifies accented inflected words',()=>{
 const text='Biele zásuvky <img onerror=alert(1)>';const parts=engine.segments(text,['zasuvka']);
 assert.equal(parts.map(p=>p.text).join(''),text);assert.equal(parts.find(p=>p.match).text,'zásuvky');
});
test('model code fragments are searchable, without fuzzy changes to alphabetical identifiers',()=>{
 const a=engine.prepare([{code:'PL6-C16/1',name:'Istič'},{code:'ABCDE',name:'Príslušenstvo'}]);
 assert.equal(engine.search(a,'C16').rows[0].code,'PL6-C16/1');assert.equal(engine.search(a,'ABCDX').total,0);
});
