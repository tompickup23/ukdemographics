import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
// Budgets raised from 40 and 75 KB in December 2026 (R851) for the projected-years map and
// its table: one inline map holding 2031 and 2041 (South East +17 KB, Essex +10 KB gzipped).
for(const [type,expected,budget] of [['counties',21,55*1024],['regions',10,95*1024]]){
 const measured=[];
 for(const entry of fs.readdirSync(`dist/places/${type}`,{withFileTypes:true})){
  if(!entry.isDirectory())continue;
  // Every directory here is a county or region page. One with pages below it but no page of
  // its own is a 404 with live children: fail on it by name rather than skip it.
  const file=`dist/places/${type}/${entry.name}/index.html`;
  if(!fs.existsSync(file))throw new Error(`/places/${type}/${entry.name}/ has no page, but pages are built below it`);
  const html=fs.readFileSync(file,'utf8');
  // The block runs from the section to its source line, so it takes in the projected map.
  const block=html.match(/<section[^>]*data-group-maps[\s\S]*?<p class="source"/);
  if(!block)throw new Error(`${entry.name}: group maps missing`);
  const bytes=gzipSync(block[0]).length;
  if(bytes>budget)throw new Error(`${entry.name}: group maps ${bytes} exceed ${budget} gzipped bytes`);
  measured.push({name:entry.name,bytes});
 }
 if(measured.length!==expected)throw new Error(`${type}: expected ${expected} maps, found ${measured.length}`);
 const max=measured.reduce((a,b)=>a.bytes>b.bytes?a:b);
 console.log(`${type}: ${measured.length} pages, maximum group map block ${max.bytes} gzipped bytes (${max.name}); budget ${budget}.`);
}
