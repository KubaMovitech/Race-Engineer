// Gli stili restano pochi e in ordine: quattro fogli, una tavolozza, poche forzature. Uso: node tools/test_stili.js
const fs=require('fs'),path=require('path'),assert=require('assert/strict');const app=path.join(__dirname,'..','app');
const css=fs.readdirSync(app).filter(f=>f.endsWith('.css')).sort();
assert.deepEqual(css,['base.css','caratteri.css','componenti.css','pagine.css'],'i fogli di stile sono quattro');
const T=Object.fromEntries(css.map(f=>[f,fs.readFileSync(path.join(app,f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')]));
const own=T['base.css']+T['componenti.css']+T['pagine.css'];
const col=[...new Set((own.match(/#[0-9a-f]{3,8}\b(?![^{}]*\{)|(?:rgb|hsl)a?\([^)]*\)/gi)||[]).map(x=>x.toLowerCase()))];
assert.ok(col.length<=40,`colori scritti a mano: ${col.length}, il massimo è 40. I nuovi si prendono dalla tavolozza in base.css`);
const imp=(own.match(/!important/g)||[]).length;assert.ok(imp<=20,`forzature (!important): ${imp}, il massimo è 20`);
assert.ok(!/#[0-9a-f]{3,8}\b(?![^{}]*\{)/i.test(T['pagine.css']),'in pagine.css nessun colore scritto a mano');
const js=fs.readdirSync(app).filter(f=>/\.js$|^(body|early)\.html$/.test(f)).map(f=>fs.readFileSync(path.join(app,f),'utf8')).join('\n');
const def=new Set([...(own+js).matchAll(/--([a-z][\w-]*)['"]?\s*[:,\]]/gi)].map(m=>m[1]));
const miss=[...new Set([...own.matchAll(/var\(--([\w-]+)\)/g)].map(m=>m[1]).filter(n=>!def.has(n)))];
assert.deepEqual(miss,[],'nomi usati negli stili e mai definiti: '+miss.join(', '));
const pal=new Set([...own.matchAll(/--([a-z][\w-]*)\s*:/gi)].map(m=>m[1]));
const tok=[...new Set([...js.matchAll(/\btok\('([\w-]+)'\)/g)].map(m=>m[1]).filter(n=>!pal.has(n)))];
assert.deepEqual(tok,[],'colori chiesti dai grafici e mai definiti: '+tok.join(', '));
console.log(`OK · 4 fogli, ${col.length} colori, ${imp} forzature, ${pal.size} nomi definiti`);
