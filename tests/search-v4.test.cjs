'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const engine=require('../assets/search-engine');
const rows=[
 {code:'RA10/8',name:'Rayovac Extra Advanced 10',brand:'Rayovac',description:'Veľkosti 13, 312 a 675 sú odlišné.',stock:80,price:.7},
 {code:'RA13/8',name:'Rayovac Extra Advanced 13',brand:'Rayovac',stock:24,price:.7},
 {code:'RA312/8',name:'Rayovac Extra Advanced 312',brand:'Rayovac',stock:0,price:.7},
 {code:'RA675/6',name:'Rayovac 675',brand:'Rayovac',stock:0,price:.93},
 {code:'286521',name:'Eaton istič PL6-B16/1 1P',brand:'Eaton',stock:5,price:3},
 {code:'LEGRAND',name:'Legrand zásuvka biela',brand:'Legrand'},
 {code:'WZ6105',name:'Solight LED svetelný zdroj 24W 4000K',brand:'Solight'},
 {code:'E14',name:'LED žiarovka E14 5W',brand:'Solight'}
];
const index=engine.prepare(rows),search=q=>engine.search(index,q),codes=q=>search(q).rows.map(p=>p.code);
test('two omitted letters in a brand recover rayvc with an explicit correction',()=>{assert.equal(search('rayvc').total,4);assert.deepEqual(search('rayvc').corrections.map(c=>[c.from,c.to]),[['rayvc','rayovac']]);assert.ok(search('rayvc').rows.every(p=>p._match.kind==='fuzzy'));});
test('recovered brand is interpreted before battery size and other hard constraints',()=>{assert.deepEqual(codes('rayvc 10'),['RA10/8']);assert.deepEqual(codes('rayvc 13'),['RA13/8']);assert.deepEqual(codes('rayvc 312'),['RA312/8']);assert.deepEqual(codes('rayvc 675'),['RA675/6']);assert.equal(search('rayvc 10 do 0,50 eur').total,0);assert.equal(search('rayvc 312 skladom').total,0);});
test('common brand typos generalize from actual brand data',()=>{for(const[q,expected]of [['soligt','Solight'],['legrnd','Legrand'],['eatn','Eaton']])assert.ok(search(q).rows.every(p=>p.brand===expected)&&search(q).total>0);assert.deepEqual(codes('eatn istič B16 1P'),['286521']);});
test('an ambiguous brand spelling is not silently rewritten',()=>{const i=engine.prepare([{code:'A',name:'Alpha',brand:'Alpha'},{code:'B',name:'Alpho',brand:'Alpho'}]);assert.equal(engine.search(i,'alphe').corrections.length,0);});
test('valid words and identifier numbers are never rewritten as brand repairs',()=>{assert.equal(search('E15').total,0);assert.equal(search('WZ6106').total,0);assert.equal(search('rayvc 313').total,0);assert.equal(search('RA10/9').total,0);const i=engine.prepare([...rows,{code:'rayvc',name:'Presný kód'},{code:'TERM',name:'rayvc doplnok'}]);assert.equal(engine.search(i,'rayvc').rows[0].code,'rayvc');assert.equal(engine.search(i,'rayvc').corrections.length,0);});
test('partially typed brands remain prefixes and do not claim a spelling correction',()=>{assert.equal(search('rayo').total,4);assert.equal(search('rayo').corrections.length,0);});
test('a recovered brand does not match another manufacturer through compatibility copy',()=>{const i=engine.prepare([...rows,{code:'COMPAT',name:'Nabíjačka vhodná pre Rayovac',description:'Rayovac batérie.',brand:'Solight'}]);assert.ok(!engine.search(i,'rayvc').rows.some(p=>p.code==='COMPAT'));});
test('brand-only results prioritize the dominant product type facets',()=>{const i=engine.prepare(rows.map(p=>({...p,name:p.name+' batéria',params:{Balenie:'8 ks',Chemický:'Zinok',Ďalší:'X'}})));assert.equal(Object.keys(engine.search(i,'rayvc').facets.params)[0],'Veľkosť batérie');});
