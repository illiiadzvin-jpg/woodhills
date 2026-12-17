import {readFileSync,writeFileSync,statSync,readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n')
const template=read('src/page.html')
const data=JSON.parse(read('content/park.json'))
const text=x=>{assert(typeof x==='string'&&x.trim(),'Порожнє поле або хибний формат')
 return x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function fields(obj,keys){
 assert.deepEqual(Object.keys(obj).sort(),keys.split(' ').sort(),'Перевірте назви полів')
}
function render(d){
 fields(d,'title description location address mapQuery phone instagram visitNote sessions price priceNotes hours prices faq rules sections')
 assert(d.phone===''||/^\+380\d{9}$/.test(text(d.phone).replaceAll(' ','')),'Перевірте телефон')
 assert(/^[\w.]{1,30}$/.test(text(d.instagram)),'Перевірте Instagram')
 const ig='https://www.instagram.com/'+d.instagram+'/'
 const ids=new Set(['park','team','snow','detail','visit','tour','play','season','pause','triangle','faq','schedule','notice','rules','hours','price'])
 function list(items,label){
  assert(Array.isArray(items))
  return items.length?'<h4>'+label+'</h4><ul>'+items.map(x=>'<li>'+text(x)+'</li>').join('')+'</ul>':''
 }
 assert(Array.isArray(d.sessions)&&d.sessions.every(x=>/^([01]\d|2[0-3]):[0-5]\d–([01]\d|2[0-3]):[0-5]\d$/.test(x)),'Перевірте сеанси')
 const sessions=d.sessions.length?'<div id="schedule"><h4>Сеанси тюбінгу щодня</h4><ul class="sessions">'+d.sessions.map(x=>'<li>'+text(x)+'</li>').join('')+'</ul></div>':''
 assert(Number.isInteger(d.price)&&d.price>0&&Array.isArray(d.priceNotes),'Перевірте ціну')
 const price='<div id="price"><p class="amount"><strong>'+d.price+' грн</strong><i>–</i><b>один сеанс</b><span>Ціна однакова в будні та вихідні</span></p><ul>'+d.priceNotes.map(x=>'<li>'+text(x)+'</li>').join('')+'</ul></div>'
 // An empty phone shows a placeholder that cannot be dialled.
 const phone=d.phone?'<a class="tel" href="tel:'+d.phone.replaceAll(' ','')+'">'+d.phone+'</a>':'<p class="tel"><span aria-hidden="true">+38 *** *** ** **</span><span class="sr">Номер телефону уточнюється</span></p>'
 const hours='<section id="hours"><div><h2>Графік і ціни</h2>'+price+list(d.hours,'Години роботи')+list(d.prices,'Вартість')+
 (d.visitNote?'<p>'+text(d.visitNote)+'</p>':'')+phone+(d.phone?'':'<a href="'+ig+'">Instagram · @'+d.instagram+'</a>')+'</div>'+sessions+'</section>'
 const contact=phone+'<a href="'+ig+'">Instagram · @'+d.instagram+'</a>'
 assert(Array.isArray(d.faq))
 const faq=d.faq.length?'<section id="faq" class="row"><h2>Часті запитання</h2><div>'+d.faq.map(x=>{
  fields(x,'question answer')
  return '<details><summary>'+text(x.question)+'</summary><p>'+text(x.answer)+'</p></details>'
 }).join('')+'</div></section>':''
 function rules(r){
  if(!r)return ''
  fields(r,'title summary steps pictures groups')
  const items=(x,tag)=>'<'+tag+'>'+x.map(i=>'<li>'+text(i)+'</li>').join('')+'</'+tag+'>'
  const pictures=r.pictures.map(x=>{
   fields(x,'photo allowed text')
   assert(/^[a-z0-9_-]+\.svg$/.test(x.photo)&&statSync('dist/'+x.photo).isFile(),'Перевірте малюнок правил')
   assert(typeof x.allowed==='boolean')
   return '<li class="'+(x.allowed?'yes':'no')+'"><img alt="" src="'+x.photo+'" loading="lazy" decoding="async"><b>'+(x.allowed?'Слід':'Не можна')+'</b>'+text(x.text)+'</li>'
  }).join('')
  const groups=r.groups.map(x=>{fields(x,'title items');return '<div><h3>'+text(x.title)+'</h3>'+items(x.items,'ul')+'</div>'}).join('')
  return '<section id="rules"><details><summary><img alt="" src="'+r.pictures[0].photo+'"><span><strong>'+text(r.title)+'</strong>'+text(r.summary)+'</span><i aria-hidden="true"></i></summary><div class="rules-body"><h3>Як проходить катання</h3>'+items(r.steps,'ol')+'<ul class="pictures">'+pictures+'</ul><div class="rule-groups">'+groups+'</div><p>Це короткий виклад. Повні умови містить <a href="/oferta.pdf" target="_blank" rel="noopener">публічна оферта</a>.</p></div></details></section>'
 }
 assert(d.sections.length)
 const sections=d.sections.map((x,i)=>{
  fields(x,'id label title paragraphs photo alt link season gallery')
  assert(['all','winter','other'].includes(x.season),'Сезон розділу: all, winter або other')
  assert(/^[a-z][a-z0-9-]*$/.test(text(x.id))&&!ids.has(x.id),'Повторений або неправильний id')
  ids.add(x.id)
  assert(/^[a-z0-9_-]+\.(webp|jpg|png)$/i.test(text(x.photo))&&statSync('dist/'+x.photo).isFile(),'Перевірте фото')
  assert(x.link===''||/^https:\/\/(www\.)?instagram\.com\/(p|reel)\/[\w-]+\/?$/.test(x.link),'Потрібен допис Instagram або порожній рядок')
  assert(x.paragraphs.length)
  const body=x.paragraphs.map(p=>'<p>'+text(p).replaceAll('{instagram}','<a href="'+ig+'">Instagram</a>')+'</p>').join('\n')
  const img='<img alt="'+text(x.alt)+'" src="'+x.photo+'" loading="lazy" decoding="async">'
  const photo=x.link?'<a class="photo" href="'+x.link+'" target="_blank" rel="noopener" aria-label="'+text(x.alt)+' — Instagram Wood Hills">'+img+'</a>':'<div class="photo">'+img+'</div>'
  assert(Array.isArray(x.gallery))
  const more=x.gallery.map(g=>{
   fields(g,'photo alt')
   assert(/^[a-z0-9_-]+\.(webp|jpg|png)$/i.test(text(g.photo))&&statSync('dist/'+g.photo).isFile(),'Перевірте фото каруселі')
   return '<div class="photo"><img alt="'+text(g.alt)+'" src="'+g.photo+'" loading="lazy" decoding="async"></div>'
  }).join('')
  const media=more?'<div class="gallery" role="group" aria-label="Фото · '+text(x.title)+'"><div class="slides" tabindex="0">'+photo+more+'</div></div>':photo
  return '<section id="'+x.id+'" class="row'+(x.season!=='winter'&&d.sections.slice(0,i).filter(s=>s.season!=='winter').length%2?' flip':'')+(x.season==='all'?'':' only-'+x.season)+'"><div><small>'+text(x.label)+'</small><h2>'+text(x.title)+'</h2>'+body+'</div>'+media+'</section>'+(x.id==='winter'?'\n'+hours+'\n'+rules(d.rules):'')
 }).join('\n')
 text(d.mapQuery)
 const vars={sections,contact,faq,query:encodeURIComponent(d.mapQuery),title:text(d.title),description:text(d.description),location:text(d.location),address:text(d.address)}
 return template.replace(/{{(\w+)}}/g,(_,k)=>{assert(Object.hasOwn(vars,k));return vars[k]})
}
const html=render(data)
const file='dist/index.html'
function check(){
 assert(read(file)===html,'Згенеруйте сторінку командою node tools/site.mjs build')
 const sample={...data,phone:'+380000000000',hours:['Тест А'],prices:['Тест Б'],faq:[{question:'Тест?',answer:'<текст>'}]}
 const test=render(sample)
 for(const x of ['tel:+380000000000','Тест А','Тест Б','&lt;текст&gt;','Тест?'])assert(test.includes(x))
 for(const bad of [{phone:'123'},{sections:[data.sections[0],data.sections[0]]},{faq:[{}]},{prices:[null]},{sessions:['10:00']},{rules:{}},{price:0}])assert.throws(()=>render({...sample,...bad}))
 const ctx={document:{documentElement:{dataset:{}}}}
 runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx,{timeout:1000})
 for(const [i,s] of [3,3,0,0,0,1,1,1,2,2,2,3].entries())assert.equal(ctx.parkSeason(new Date(Date.UTC(2026,i,14))),s)
 const assets=JSON.parse(read('dist/park.js').split('\n')[0].split('=')[1].replace(/;$/,''))
 for(const a of Object.values(assets)){
  assert.equal(statSync('dist/'+a.file).size,a.length)
  assert.equal(a.sizes.length,240)
  assert.equal(a.start+a.sizes.reduce((x,y)=>x+y,0),a.end)
 }
 const names=['fonts/type.css','mark.svg','oferta.pdf','snowWinter-v7.mp4','park.js','analytics.js','schedule.js','theme.js','gallery.js','style.css','winter.css','park-M.webm','park-D.webm','still-D.webp','still-M.webp']
 for(const s of ['Spring','Summer','Autumn','Winter'])names.push(s+'.webp','forest-'+s+'.webp','team'+s+'.mp4')
 for(const m of read('dist/style.css').matchAll(/url\(([\w.-]+\.webp)\)/g))names.push(m[1])
 for(const m of read('dist/winter.css').matchAll(/url\(([\w.-]+)\)/g))names.push(m[1])
 for(const m of read('dist/fonts/type.css').matchAll(/url\(([\w.-]+\.woff2)\)/g))names.push('fonts/'+m[1])
 for(const f of names)assert(statSync('dist/'+f).size>0,f)
 console.log('OK · сторінка, контакти, приклади, сезони та файли')
}
const mode=process.argv[2]||'check'
if(mode==='build')writeFileSync(file,html)
check()
if(mode==='preview'){
 const types={woff2:'font/woff2',html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',webp:'image/webp',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',pdf:'application/pdf'}
 createServer((req,res)=>{
  if(req.url==='/api/count'&&req.method==='POST')return res.writeHead(204).end()
  const name=req.url==='/'?'index.html':req.url.slice(1)
  const type=types[name.split('.').at(-1)]
  const folder=name.startsWith('fonts/')?'fonts/':''
  if(!type||!readdirSync('dist/'+folder).includes(name.slice(folder.length)))return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'})
  res.end(readFileSync(resolve('dist',name)))
 }).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173/'))
}