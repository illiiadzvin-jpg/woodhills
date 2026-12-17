import { report, shift } from './dashboard.mjs'
import { readSchedule, saveSchedule, schedulePage, UserError } from './schedule.mjs'

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone:'Europe/Kyiv', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', hourCycle:'h23'
})
export function kyiv(now) {
  const {year,month,day,hour} = Object.fromEntries(clock.formatToParts(now).map(p=>[p.type,p.value]))
  return {day:`${year}-${month}-${day}`, hour}
}
const bytes = str => new TextEncoder().encode(str)
const keyFor = secret => crypto.subtle.importKey('raw',bytes(secret),
  {name:'HMAC',hash:'SHA-256'},false,['sign','verify'])

async function authorized(request,password) {
  const header = request.headers.get('Authorization')
  if (!header || header.length>512) return false
  const key = await keyFor(password)
  const signature = await crypto.subtle.sign('HMAC',key,bytes('Basic '+btoa('owner:'+password)))
  return crypto.subtle.verify('HMAC',key,signature,bytes(header))
}

const headers = {
  'Cache-Control':'private, no-store',
  'X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff'
}
const html = (body,status=200) => new Response(body,{status,headers:{...headers,
  // Browsers send «Origin: null» with forms on no-referrer pages, so keep it for the same site.
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':headers['Content-Security-Policy']+"; form-action 'self'",
  'Content-Type':'text/html; charset=utf-8'}})
const empty = status => new Response(null,{status,headers})

async function count(request,env,url) {
  const h = request.headers
  if (request.method!=='POST') return empty(405)
  if (h.get('Origin')!==url.origin) return empty(403)
  const agent = h.get('User-Agent') || ''
  if (!agent || /bot|crawler|spider|headless|preview/i.test(agent) ||
      h.get('Sec-GPC')==='1' || h.get('DNT')==='1') return empty(204)
  if (!/^text\/plain(;|$)/i.test(h.get('Content-Type')||'') ||
      !Number(h.get('Content-Length')) || Number(h.get('Content-Length'))>64 ||
      h.has('Content-Encoding')) return empty(400)

  const event = await request.text()
  const view = /^view:(direct|instagram|facebook|google|ai|other):(mobile|desktop)$/.exec(event)
  if (!view && !/^(phone|route|instagram|season:[0-3]|section:(fun|winter|food))$/.test(event)) return empty(400)
  const {day,hour} = kyiv(new Date())
  const db = env.DB
  const batch = []
  const metrics = view ? ['views','source:'+view[1],'device:'+view[2],'hour:'+hour] : [event]
  if (view) {
    const ip = h.get('CF-Connecting-IP')
    if (!ip || !(env.ANALYTICS_KEY?.length>=32) || env.ANALYTICS_KEY===env.ADMIN_PASSWORD) return empty(503)
    const key = await keyFor(env.ANALYTICS_KEY)
    const digest = await crypto.subtle.sign('HMAC',key,bytes(JSON.stringify([day,ip,agent])))
    const token = btoa(String.fromCharCode(...new Uint8Array(digest)))
    // The insert trigger increments visitors only for a new daily token.
    batch.push(db.prepare('INSERT OR IGNORE INTO daily_seen(day,token) VALUES (?,?)').bind(day,token))
  }
  batch.push(db.prepare(`INSERT INTO counters(day,metric) VALUES ${metrics.map(()=>'(?,?)').join(',')}
    ON CONFLICT(day,metric) DO UPDATE SET n=n+1`).bind(...metrics.flatMap(m=>[day,m])))
  await db.batch(batch)
  return empty(204)
}

async function schedule(request,env,url) {
  const {day} = kyiv(new Date())
  if (request.method==='GET') {
    const saved = url.searchParams.has('saved')
    return html(schedulePage(await readSchedule(env.DB,day),{message:saved?'Збережено. На сайті вже видно.':''}))
  }
  if (request.method!=='POST') return empty(405)
  if (request.headers.get('Origin')!==url.origin) return empty(403)
  if (!/^application\/x-www-form-urlencoded(;|$)/i.test(request.headers.get('Content-Type')||'') ||
      !(Number(request.headers.get('Content-Length'))<=8192)) return empty(400)
  let error=''
  try { await saveSchedule(env.DB,day,new URLSearchParams(await request.text())) }
  catch (e) {
    if (!(e instanceof UserError)) throw e
    error = e.message
  }
  if (!error) return new Response(null,{status:303,headers:{...headers,Location:'/admin/schedule?saved'}})
  return html(schedulePage(await readSchedule(env.DB,day),{error}),400)
}

export default {
  async fetch(request,env) {
    const url = new URL(request.url)
    const path = url.pathname
    if (!path.startsWith('/api/') && path!=='/admin' && !path.startsWith('/admin/')) return env.ASSETS.fetch(request)
    if (url.protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) return empty(403)
    try {
      if (path==='/api/count') return await count(request,env,url)
      if (path==='/api/schedule') {
        if (request.method!=='GET') return empty(405)
        return Response.json(await readSchedule(env.DB,kyiv(new Date()).day),{headers:{...headers,'Cache-Control':'no-store'}})
      }
      if (path==='/admin') return new Response(null,{status:302,headers:{...headers,Location:'/admin/'+url.search}})
      if (!['/admin/','/admin/export.csv','/admin/schedule'].includes(path)) return empty(404)
      if (path!=='/admin/schedule' && request.method!=='GET') return empty(405)
      if (!/^[!-\x7e]{24,128}$/.test(env.ADMIN_PASSWORD || '') || env.ADMIN_PASSWORD===env.ANALYTICS_KEY) return empty(503)
      if (!await authorized(request,env.ADMIN_PASSWORD)) {
        return new Response('Увійдіть, щоб переглянути статистику.',{status:401,
          headers:{...headers,'WWW-Authenticate':'Basic realm="Wood Hills"'}})
      }
      if (path==='/admin/schedule') return await schedule(request,env,url)
      const days = [1,7,30,365].find(n=>String(n)===url.searchParams.get('days')) || 7
      const today = kyiv(new Date()).day
      const csv = path.endsWith('.csv')
      const body = await report(env.DB,today,days,csv)
      return new Response(body,{headers:{...headers,...(csv ? {
        'Content-Type':'text/csv; charset=utf-8',
        'Content-Disposition':`attachment; filename="woodhills-${today}-${days}.csv"`
      } : {'Content-Type':'text/html; charset=utf-8'})}})
    } catch {
      return new Response('Статистика тимчасово недоступна.',{status:503,headers})
    }
  },
  async scheduled(event,{DB}) {
    const today = kyiv(new Date(event.scheduledTime)).day
    await DB.batch([
      DB.prepare('DELETE FROM daily_seen WHERE day < ?').bind(today),
      DB.prepare('DELETE FROM counters WHERE day < ?').bind(shift(today,-729)),
      DB.prepare("DELETE FROM schedule WHERE day < ? AND day <> 'default'").bind(today),
      DB.prepare("DELETE FROM prices WHERE day < ? AND day <> 'default'").bind(today)
    ])
  }
}
