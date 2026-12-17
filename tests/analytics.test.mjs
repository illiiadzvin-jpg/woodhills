import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {runInNewContext} from 'node:vm'
import worker,{kyiv} from '../analytics/worker.mjs'
import {report,shift} from '../analytics/dashboard.mjs'

const origin='https://park.test'
const ADMIN_PASSWORD=crypto.randomUUID()
const Authorization='Basic '+btoa('owner:'+ADMIN_PASSWORD)
function setup(t) {
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  for(const file of ['0001_metrics','0002_schedule','0003_prices'])sql.exec(readFileSync('migrations/'+file+'.sql','utf8'))
  const DB={
    prepare(query){
      const statement=sql.prepare(query)
      return {bind:(...args)=>({all:()=>({results:statement.all(...args)}),run:()=>statement.run(...args)})}
    },
    batch:items=>items.map(item=>item.run())
  }
  const env={DB,ADMIN_PASSWORD,ANALYTICS_KEY:crypto.randomUUID()}
  const get=(path,headers={})=>worker.fetch(new Request(origin+path,{headers}),env)
  const post=(body,headers={})=>worker.fetch(new Request(origin+'/api/count',{method:'POST',body,
    headers:{origin,'user-agent':'TestBrowser','cf-connecting-ip':'192.0.2.1','content-length':String(body.length),...headers}}),env)
  return {get,post,sql,env}
}

test('private report and CSV fail closed, including missing configuration',async t=>{
  const {get,env}=setup(t)
  for(const path of ['/admin/','/admin/export.csv']){
    for(const headers of [{},{Authorization:'Basic wrong'}]){
      const response=await get(path,headers)
      assert.equal(response.status,401)
      assert.match(response.headers.get('Cache-Control'),/no-store/)
    }
    const r=await get(path+'?days=365',{Authorization})
    assert.equal(r.status,200)
    assert.match(r.headers.get('Cache-Control'),/no-store/)
    if(path.endsWith('csv'))assert.equal((await r.text()).trim().split('\n').length,366)
    else assert.match(await r.text(),/переглядів ще немає/)
  }
  delete env.ADMIN_PASSWORD
  assert.equal((await get('/admin/',{Authorization})).status,503)
})

test('fixed events, deduplication, no raw identifiers, downloads',async t=>{
  const {get,post,sql}=setup(t)
  const view='view:ai:mobile'
  for(const headers of [{origin:'https://other.test'},{DNT:'1'},{'sec-gpc':'1'},{'user-agent':'Googlebot'}])await post(view,headers)
  for(const input of ['season:4','arbitrary','a'.repeat(65),'view:ai:mobile?private'])assert.equal((await post(input)).status,400)
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM counters').get().n,0)
  await Promise.all([post(view),post(view),post(view,{'cf-connecting-ip':'192.0.2.2'})])
  for(const e of ['phone','instagram','route','season:2','section:winter'])assert.equal((await post(e)).status,204)
  const ids=sql.prepare('SELECT * FROM daily_seen').all()
  assert.equal(ids.length,2)
  assert.doesNotMatch(JSON.stringify(ids),/192\.0|TestBrowser/)
  assert.equal(sql.prepare("SELECT n FROM counters WHERE metric='source:ai'").get().n,3)
  assert.match(await (await get('/admin/export.csv?days=1',{Authorization})).text(),/;2;3;1;1;1\r\n$/)
  assert.match(await (await get('/admin/',{Authorization})).text(),/Осінь<b>1/)
})

test('Kyiv boundary, leap year, prior period and retention',async t=>{
  assert.deepEqual(kyiv(new Date('2026-06-01T21:00Z')),{day:'2026-06-02',hour:'00'})
  assert.equal(kyiv(new Date('2026-12-31T21:59Z')).hour,'23')
  assert.equal(shift('2024-03-01',-1),'2024-02-29')
  const {env,sql}=setup(t)
  const today='2026-12-17'
  for(const offset of [-730,-729,-1,0]){
    const day=shift(today,offset)
    sql.prepare('INSERT INTO daily_seen VALUES (?,?)').run(day,String(offset))
    sql.prepare("INSERT INTO counters VALUES (?,'views',?)").run(day,offset===0?9:2)
  }
  await worker.scheduled({scheduledTime:Date.parse(today+'T12:00Z')},env)
  assert.equal(sql.prepare('SELECT count(*) n FROM daily_seen').get().n,1)
  assert.equal(sql.prepare('SELECT min(day) d FROM counters').get().d,shift(today,-729))
  assert.match(await report(env.DB,today,1,false),/\+7 до попереднього/)
})

test('shipped script starts once, limits referrer detail and respects opt-outs',()=>{
  const script=readFileSync('dist/analytics.js','utf8')
  for(const navigator of [{},{doNotTrack:'1'},{globalPrivacyControl:true}]){
    const events=[],listeners={}
    const document={visibilityState:'hidden',referrer:'https://gemini.google.com/private',
      addEventListener:(k,f)=>listeners[k]=f,removeEventListener:k=>delete listeners[k]}
    runInNewContext(script,{navigator,document,URL,location:new URL(origin),window:{},
      matchMedia:()=>({matches:true}),fetch:async (_,o)=>events.push(o.body)})
    assert.deepEqual(events,[])
    document.visibilityState='visible'
    listeners.visibilitychange?.()
    listeners.visibilitychange?.()
    listeners['woodhills:season']?.({detail:2})
    listeners.click?.({target:{closest:()=>({matches:k=>k==='.tel'})}})
    assert.deepEqual(events,Object.keys(navigator).length?[]:['view:ai:mobile','season:2','phone'])
  }
})

test('owner schedule: private, same-origin, validated, public at once, cleaned up',async t=>{
  const {get,sql,env}=setup(t)
  const today=kyiv(new Date()).day,next=shift(today,1),later=shift(today,3)
  const send=(fields,headers={})=>{
    const body=new URLSearchParams(fields).toString()
    return worker.fetch(new Request(origin+'/admin/schedule',{method:'POST',body,headers:{origin,Authorization,
      'content-type':'application/x-www-form-urlencoded','content-length':String(body.length),...headers}}),env)
  }
  const open=async()=>(await get('/api/schedule')).json()
  const closed={action:'closed',day:next,note:'<b>Відлига</b>'}
  assert.equal((await get('/admin/schedule')).status,401)
  assert.equal((await send(closed,{Authorization:'Basic wrong'})).status,401)
  assert.equal((await send(closed,{origin:'https://other.test'})).status,403)
  assert.equal((await send(closed,{origin:'null'})).status,403)
  assert.equal((await send({...closed,note:'я'.repeat(3000)})).status,400)
  const base=await open()
  assert.equal(base.sessions.length,8)
  assert.deepEqual(base.days,[])
  for(const bad of [{day:shift(today,-1)},{day:'2026-02-30'},{day:'default'},{until:today},{until:shift(next,31)},{note:'я'.repeat(161)},{action:'special',sessions:'з десятої'},{action:'special',sessions:'11:00-10:00'},{action:'special',sessions:''}])
    assert.equal((await send({...closed,...bad})).status,400,JSON.stringify(bad))
  assert.equal(sql.prepare('SELECT count(*) n FROM schedule').get().n,0)

  assert.equal((await send({...closed,until:shift(next,1)})).status,303)
  assert.equal((await send({action:'special',day:later,sessions:'12:00 - 13:00\r\n9.30-10.30'})).status,303)
  assert.deepEqual((await open()).days,[
    {day:next,sessions:[],note:'<b>Відлига</b>'},
    {day:shift(next,1),sessions:[],note:'<b>Відлига</b>'},
    {day:later,sessions:['09:30–10:30','12:00–13:00'],note:''}])
  const page=await get('/admin/schedule',{Authorization})
  assert.match(page.headers.get('Referrer-Policy'),/same-origin/)
  const text=await page.text()
  assert.match(text,/&lt;b&gt;Відлига/)
  assert.doesNotMatch(text,/<b>Відлига/)

  await send({action:'remove',day:next})
  await send({action:'default',sessions:'10:00–11:00'})
  assert.equal((await send({action:'default',sessions:''})).status,400)
  assert.equal((await send({action:'remove',day:'default'})).status,400)
  const after=await open()
  assert.deepEqual(after.sessions,['10:00–11:00'])
  assert.equal(after.days.length,2)
  await worker.scheduled({scheduledTime:Date.parse(shift(today,40)+'T12:00Z')},env)
  assert.deepEqual(sql.prepare('SELECT day FROM schedule').all().map(x=>x.day),['default'])
})

test('owner prices: everyday price, dated offers, validation, cleanup',async t=>{
  const {get,sql,env}=setup(t)
  const today=kyiv(new Date()).day,next=shift(today,1)
  const send=fields=>{
    const body=new URLSearchParams(fields).toString()
    return worker.fetch(new Request(origin+'/admin/schedule',{method:'POST',body,headers:{origin,Authorization,
      'content-type':'application/x-www-form-urlencoded','content-length':String(body.length)}}),env)
  }
  const open=async()=>(await get('/api/schedule')).json()
  const base=await open()
  assert.equal(base.price,700)
  assert.deepEqual(base.promos,[])
  const offer={action:'promo',day:next,price:'500',note:'<i>Свято</i>'}
  for(const bad of [{price:''},{price:'0'},{price:'-5'},{price:'5.5'},{price:'700'},{price:'abc'},{day:shift(today,-1)},{until:today},{action:'price',price:'x'}])
    assert.equal((await send({...offer,...bad})).status,400,JSON.stringify(bad))
  assert.equal(sql.prepare('SELECT count(*) n FROM prices').get().n,0)
  assert.equal((await send({...offer,until:shift(next,1)})).status,303)
  assert.deepEqual((await open()).promos.map(p=>[p.day,p.price]),[[next,500],[shift(next,1),500]])
  assert.doesNotMatch(await (await get('/admin/schedule',{Authorization})).text(),/<i>Свято/)
  await send({action:'unpromo',day:next})
  await send({action:'price',price:'650'})
  const after=await open()
  assert.equal(after.price,650)
  assert.equal(after.promos.length,1)
  assert.deepEqual(after.days,[])
  await worker.scheduled({scheduledTime:Date.parse(shift(today,40)+'T12:00Z')},env)
  assert.deepEqual(sql.prepare('SELECT day FROM prices').all().map(x=>x.day),['default'])
})
