(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.EshopSearchState=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const values=v=>[].concat(v||[]).filter(x=>typeof x==='string').slice(0,20).map(x=>x.slice(0,400));
function decode(value){try{const v=JSON.parse(String(value||'{}').slice(0,12000)),f=v.filters||{},params=Object.create(null);for(const[k,a]of Object.entries(f.params||{}).slice(0,20))if(!['__proto__','constructor','prototype'].includes(k))params[k.slice(0,100)]=values(a);return{filters:{stock:f.stock===true,orderable:f.orderable===true,min:f.min!=null&&f.min!==''&&Number.isFinite(+f.min)&&+f.min>=0?+f.min:'',max:f.max!=null&&f.max!==''&&Number.isFinite(+f.max)&&+f.max>=0?+f.max:'',brand:values(f.brand),category:values(f.category),params,ignoreIntent:values(f.ignoreIntent)},sort:['relevance','price-up','price-down','stock'].includes(v.sort)?v.sort:'relevance',limit:Math.min(500,Math.max(24,+v.limit||24))};}catch{return{filters:{params:{}},sort:'relevance',limit:24};}}
const encode=v=>JSON.stringify(decode(JSON.stringify(v)));
function selection(active,delta,length){return length?active<0?(delta<0?length-1:0):(active+delta+length)%length:-1;}
return{decode,encode,selection};
});
