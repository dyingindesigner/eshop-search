'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const e=require('../assets/search-engine'),state=require('../assets/search-state');
const rows=[
 {code:'LC902S/S',name:'Štvorcová lampa',category:'Svetlá',price:80,stock:0},
 {code:'LC902SS',name:'Okrúhla lampa',category:'Svetlá',price:81,stock:1},
 {code:'B1',name:'LED žiarovka E27 4W teplá biela 3000K IP44',category:'Osvetlenie > Žiarovky',brand:'Solight',price:3.5,stock:5},
 {code:'B2',name:'LED žiarovka E27 10W studená biela IP20',category:'Osvetlenie > Žiarovky',brand:'Nedes',price:6,stock:0},
 {code:'L1',name:'Stojanová lampa E27',category:'Osvetlenie > Lampy',description:'LED žiarovka do 5 € sa predáva samostatne.',price:2949.5,stock:1},
 {code:'WM81',name:'Solight pravouhlý konektor pre LED pásy 8mm',price:2,stock:2},
 {code:'WM82',name:'Solight pravouhlý konektor pre LED pásy 10mm',price:2,stock:0},
 {code:'WMCOB',name:'Solight pravouhlý konektor pre COB LED pásy 8mm',price:2,stock:1},
 {code:'BAT',name:'Alkalická batéria AA',price:1,stock:1},
 {code:'DOOR',name:'Batériový zvonček',description:'Používa batérie AA. Doprava skladom.',price:20,stock:1},
 {code:'TIMER',name:'Vianočná reťaz s časovačom',price:10,stock:1,description:'Možnosť zapnutia bez časovača.'},
 {code:'NO-TIMER',name:'Vianočná reťaz bez časovača',price:10,stock:0},
 {code:'UNKNOWN',name:'Vianočná reťaz',price:10,stock:0},
 {code:'RCD',name:'Eaton prúdový chránič 40A 30mA 2P',price:30,stock:1},
 {code:'RCD300',name:'Eaton prúdový chránič 40A 300mA 2P',price:30,stock:1},
 {code:'MCB',name:'Eaton istič B16 1P',price:5,stock:1},
 {code:'RA10/8',name:'Rayovac Extra Advanced 10 batéria',description:'Porovnanie s typmi 13, 312 a 675.',price:.7,stock:100,minOrder:8},
 {code:'RA13/8',name:'Rayovac Extra Advanced 13 batéria',description:'Odlišná od veľkosti 10.',price:.7,stock:100},
 {code:'LEGRAND',name:'Legrand zásuvka biela',brand:'Legrand',category:'Elektro > Zásuvky',price:5,stock:2}
];
const idx=e.prepare(rows),codes=(q,f)=>e.search(idx,q,f).rows.map(p=>p.code);
test('literal SKU beats an ambiguous punctuation-free alias on both sorting ties',()=>{assert.equal(codes('LC902S/S')[0],'LC902S/S');assert.equal(codes('LC902SS')[0],'LC902SS');});
test('socket and IP formatting are equivalent and never relaxed numerically',()=>{assert.deepEqual(codes('E 27'),codes('E27'));assert.deepEqual(codes('IP 44'),codes('IP44'));assert.equal(codes('IP45').length,0);assert.equal(codes('GU11').length,0);});
test('price intent is a real ceiling and product type excludes incidental descriptions',()=>{for(const q of ['LED žiarovka do 5 €','led žiarovka do 5 eur'])assert.deepEqual(codes(q),['B1']);assert.equal(e.search(idx,'led žiarovka do 2 eur').total,0);});
test('stock intent checks own stock, not occurrences of skladom in copy',()=>{assert.deepEqual(new Set(codes('batérie skladom')),new Set(['BAT','RA10/8','RA13/8']));assert.ok(!codes('batérie skladom').includes('DOOR'));assert.deepEqual(codes('led žiarovka na sklade'),['B1']);});
test('compound Slovak connector vocabulary respects width and technology',()=>{assert.ok(codes('rohová spojka na led pásik').includes('WM81'));assert.deepEqual(codes('rohová spojka COB 8 mm'),['WMCOB']);assert.deepEqual(codes('rohová spojka 0,8 cm'),codes('rohová spojka 8mm'));assert.equal(codes('rohová spojka 80mm').length,0);});
test('negative requirements reject positive and unknown attributes',()=>{assert.deepEqual(codes('vianočné reťaze bez časovača'),['NO-TIMER']);assert.ok(!codes('bez časovača').includes('TIMER'));assert.ok(!codes('bez časovača').includes('UNKNOWN'));});
test('equivalent residual-current units preserve the distinction from 300mA',()=>{assert.deepEqual(codes('0,03 A'),codes('30 mA'));assert.deepEqual(codes('30mA'),['RCD']);assert.deepEqual(codes('300mA'),['RCD300']);});
test('initial transpositions are corrected in words; exact technical attributes remain required',()=>{assert.deepEqual(codes('elgrand zásuvka'),['LEGRAND']);assert.deepEqual(codes('istič B16 1P'),['MCB']);assert.equal(codes('istič B20 1P').length,0);});
test('battery size ranks the actual size instead of comparison-table mentions',()=>{assert.deepEqual(codes('rayovac 10'),['RA10/8']);assert.deepEqual(codes('rayovac 13'),['RA13/8']);});
test('multiple values within a facet use OR and different facets use AND',()=>{assert.equal(e.search(idx,'led žiarovka',{brand:['Solight','Nedes']}).total,2);assert.equal(e.search(idx,'led žiarovka',{brand:['Solight','Nedes'],params:{Pätica:['E27'],Krytie:['IP44']}}).total,1);assert.equal(e.search(idx,'',{category:['Osvetlenie']}).total,3);});
test('zero-results alternatives require an explicit removal and keep the original result set empty',()=>{const r=e.search(idx,'led žiarovka do 2 eur');assert.equal(r.total,0);assert.ok(r.alternatives.some(x=>x.key==='max'));assert.ok(e.search(idx,'led žiarovka do 2 eur',{ignoreIntent:['max']}).total>0);});
test('full search state round-trips filters, sort and result count with malicious keys discarded',()=>{const v={filters:{brand:['Solight'],params:{Krytie:['IP44','IP20']},min:1,max:10,ignoreIntent:['stock']},sort:'price-up',limit:48};const r=state.decode(state.encode(v));assert.equal(r.sort,v.sort);assert.equal(r.limit,48);assert.deepEqual(r.filters.params.Krytie,['IP44','IP20']);assert.equal(state.decode('{broken').limit,24);assert.equal(state.decode('{"filters":{"params":{"__proto__":["x"]}}}').filters.params.__proto__,undefined);});
test('initial ArrowUp selects the last result, then wraps correctly',()=>{assert.equal(state.selection(-1,-1,8),7);assert.equal(state.selection(-1,1,8),0);assert.equal(state.selection(7,1,8),0);assert.equal(state.selection(0,-1,8),7);});
test('exact product types do not conflate an RCD with an MCB',()=>{assert.ok(codes('RCD').includes('RCD'));assert.ok(!codes('prúdový chránič').includes('MCB'));});
test('conflicting title and parameter specifications are unknown, not multiple valid values',()=>{const p={code:'CONFLICT',name:'LED žiarovka E27 13,5W',params:{Výkon:'5 W'},price:3,stock:1};const i=e.prepare([p]);assert.equal(e.search(i,'žiarovka 5W').total,0);assert.equal(e.search(i,'žiarovka 13,5W').total,0);assert.equal(e.search(i,'CONFLICT').rows[0]._quality.conflicts[0].field,'power');});
test('an explicit negative timer parameter contradicting a positive title is excluded from negative matching',()=>{const i=e.prepare([{code:'BAD-TIMER',name:'Reťaz s časovačom',params:{Časovač:'Nie'}}]);assert.equal(e.search(i,'bez časovača').total,0);});
test('a bundled adapter does not turn an LED strip into an adapter',()=>{const i=e.prepare([{code:'STRIP',name:'Solight COB LED pásik 5 m s adaptérom, teplá biela',description:'Napájanie 12 V.'},{code:'SUPPLY',name:'Solight adaptér pre LED pásik, 12V'}]);assert.equal(e.search(i,'LED pásik 12V').rows[0].code,'STRIP');assert.equal(e.search(i,'LED pásik 12 V').total,1);assert.equal(e.search(i,'LED pásik teplá biela').total,1);});
test('RCBO and the Slovak compound find combined devices without requiring the word kombinovaný in copy',()=>{const i=e.prepare([{code:'COMBI',name:'Eaton prúdový chránič s ističom RCBO 16A'}]);assert.equal(e.search(i,'RCBO').total,1);assert.equal(e.search(i,'ističochránič').total,1);});
test('multiplication symbols and decimal commas normalize consistently without changing numbers',()=>{assert.equal(e.norm('3×2,5 mm²'),e.norm('3x2.5 mm2'));assert.equal(e.specs({name:'Istič PL6-C.16/1'}).curve[0],'C');});
test('a candle-bulb C37 shape is not a breaker curve or a 37A rating',()=>{const p={code:'CANDLE',name:'LED žiarovka 5W - č.37 / E14 / SMD / 3000K'};assert.equal(e.specs(p).curve,undefined);assert.equal(e.specs(p).current,undefined);assert.equal(e.search(e.prepare([p]),'žiarovka C37').total,1);});
test('voltage requirements use actual specifications, not comparisons mentioning another voltage',()=>{const i=e.prepare([{code:'MAINS',name:'LED pásik 230V',description:'Nepotrebuje adaptér pre 12V pásiky.'},{code:'LOW',name:'LED pásik 12 V'},{code:'RANGE',name:'LED pásik',params:{Napájanie:'DC 10-15 V'}}]);assert.deepEqual(new Set(e.search(i,'LED pásik 12V').rows.map(p=>p.code)),new Set(['LOW','RANGE']));assert.equal(e.search(i,'LED pásik 24V').total,0);});
