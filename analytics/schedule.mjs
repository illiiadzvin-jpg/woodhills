import park from '../content/park.json' with {type:'json'}
import {css} from './style.mjs'
import {shift} from './dashboard.mjs'

export class UserError extends Error {}
const MAX_RANGE = 31
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const longDate = new Intl.DateTimeFormat('uk-UA',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'})
const human = day => longDate.format(new Date(day+'T00:00Z'))
const validPrice = x => /^\d{1,5}$/.test(x) && Number(x)>0
const lines = x => x ? x.split('\n') : []

function validDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day+'T00:00Z')) && shift(day,0)===day
}
// Accepts «10:00-11:00», «10:00 – 11:00» or «10.00 11.00», one session per line.
export function parseSessions(text) {
  const rows = String(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if (rows.length>24) throw new UserError('Забагато сеансів. Можна щонайбільше 24.')
  return rows.map(row=>{
    const m = /^(\d{1,2})[:.](\d{2})\s*[-–—\s]\s*(\d{1,2})[:.](\d{2})$/.exec(row)
    const [from,to] = m ? [m[1].padStart(2,'0')+':'+m[2],m[3].padStart(2,'0')+':'+m[4]] : []
    const ok = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)
    if (!m || !ok(from) || !ok(to) || from>=to) throw new UserError(`Не вдалося прочитати сеанс «${row.slice(0,40)}». Приклад: 10:00–11:00`)
    return from+'–'+to
  }).sort()
}

export async function readSchedule(db,today) {
  const {results} = await db.prepare(`SELECT day,sessions,note FROM schedule
    WHERE day='default' OR day>=? ORDER BY day LIMIT 100`).bind(today).all()
  const {results:prices} = await db.prepare(`SELECT day,price,note FROM prices
    WHERE day='default' OR day>=? ORDER BY day LIMIT 100`).bind(today).all()
  const base = results.find(r=>r.day==='default')
  return {
    today,
    sessions: base ? lines(base.sessions) : park.sessions,
    days: results.filter(r=>r.day!=='default').map(r=>({day:r.day,sessions:lines(r.sessions),note:r.note})),
    price: prices.find(r=>r.day==='default')?.price ?? park.price,
    promos: prices.filter(r=>r.day!=='default').map(r=>({day:r.day,price:r.price,note:r.note}))
  }
}

export async function saveSchedule(db,today,form) {
  const value = key => String(form.get(key) ?? '').trim()
  const put = (day,sessions,note='') => db.prepare(`INSERT INTO schedule(day,sessions,note) VALUES (?,?,?)
    ON CONFLICT(day) DO UPDATE SET sessions=excluded.sessions,note=excluded.note`).bind(day,sessions.join('\n'),note)
  const action = value('action')
  if (action==='default') {
    const sessions = parseSessions(value('sessions'))
    if (!sessions.length) throw new UserError('Додайте хоча б один сеанс. Щоб закрити парк, позначте дату нижче.')
    await db.batch([put('default',sessions)])
    return
  }
  const setPrice = (day,price,note='') => db.prepare(`INSERT INTO prices(day,price,note) VALUES (?,?,?)
    ON CONFLICT(day) DO UPDATE SET price=excluded.price,note=excluded.note`).bind(day,price,note)
  if (action==='price') {
    if (!validPrice(value('price'))) throw new UserError('Вкажіть ціну в гривнях цілим числом.')
    await db.batch([setPrice('default',Number(value('price')))])
    return
  }
  const day = value('day')
  if (!validDay(day)) throw new UserError('Виберіть дату.')
  if (action==='remove') {
    await db.batch([db.prepare(`DELETE FROM schedule WHERE day=? AND day<>'default'`).bind(day)])
    return
  }
  if (action==='unpromo') {
    await db.batch([db.prepare(`DELETE FROM prices WHERE day=? AND day<>'default'`).bind(day)])
    return
  }
  if (!['closed','special','promo'].includes(action)) throw new UserError('Невідома дія.')
  const last = value('until') || day
  if (day<today) throw new UserError('Ця дата вже минула.')
  if (!validDay(last) || last<day) throw new UserError('Остання дата має бути не раніше за першу.')
  if (last>shift(day,MAX_RANGE-1)) throw new UserError(`За один раз можна позначити щонайбільше ${MAX_RANGE} день.`)
  const note = value('note').replace(/\s+/g,' ')
  if (note.length>160) throw new UserError('Примітка задовга. Можна щонайбільше 160 знаків.')
  if (action==='promo') {
    if (!validPrice(value('price'))) throw new UserError('Вкажіть акційну ціну в гривнях цілим числом.')
    const price = Number(value('price')), {price:usual} = await readSchedule(db,today)
    if (price>=usual) throw new UserError(`Акційна ціна має бути меншою за звичайну (${usual} грн).`)
    const offers = []
    for (let d=day; d<=last; d=shift(d,1)) offers.push(setPrice(d,price,note))
    await db.batch(offers)
    return
  }
  const sessions = action==='special' ? parseSessions(value('sessions')) : []
  if (action==='special' && !sessions.length) throw new UserError('Вкажіть сеанси на цей день.')
  const batch = []
  for (let d=day; d<=last; d=shift(d,1)) batch.push(put(d,sessions,note))
  await db.batch(batch)
}

const extra = `
form{display:grid;gap:12px;margin:0}
label{font-size:14px;font-weight:700;display:grid;gap:5px}
input,textarea{font:16px/1.5 system-ui,sans-serif;color:inherit;width:100%;min-width:0;padding:11px 12px;border:1px solid #b9c5bb;border-radius:12px;background:#fff}
input[type=date]{-webkit-appearance:none;appearance:none;min-height:50px}
button{font:700 16px system-ui,sans-serif;min-height:48px;padding:10px 16px;border:0;border-radius:14px;background:#123f32;color:#fff;cursor:pointer}
button.stop{background:#c2281d}
button.plain{background:#e5e9de;color:#113f32;min-height:44px;font-size:14px}
section{margin:14px 0;display:grid;gap:12px}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.msg{border-radius:14px;padding:14px;font-weight:700;background:#dcefdc;font-size:16px;color:#113f32}
.msg.bad{background:#fde0dc;color:#8d1a11}
.day{display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid #e1e6db;padding-top:12px}
.day b{display:block}.day .off{color:#c2281d}.day .sale{color:#1c7a45}
.day p{margin:2px 0 0;overflow-wrap:anywhere}
details summary{cursor:pointer;font-weight:700;padding:8px 0}
`
export function schedulePage({today,sessions,days,price,promos},{message='',error=''}={}) {
  const rows = days.map(d=>`<div class="day"><div><b>${human(d.day)}</b>
    ${d.sessions.length?`Інший розклад: ${d.sessions.join(', ')}`:'<b class="off">НЕ ПРАЦЮЄМО</b>'}${d.note?`<p>${esc(d.note)}</p>`:''}</div>
    <form method="post"><input type="hidden" name="day" value="${d.day}"><button class="plain" name="action" value="remove">Прибрати</button></form></div>`).join('')
  const offers = promos.map(d=>`<div class="day"><div><b>${human(d.day)}</b>
    <b class="sale">Акція: ${d.price} грн</b>${d.note?`<p>${esc(d.note)}</p>`:''}</div>
    <form method="post"><input type="hidden" name="day" value="${d.day}"><button class="plain" name="action" value="unpromo">Прибрати</button></form></div>`).join('')
  const dates = `<div class="two"><label>Дата<input type="date" name="day" required min="${today}" value="${today}"></label>
    <label>По яку дату<input type="date" name="until" min="${today}"></label></div>`
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Розклад і ціни · Wood Hills</title><style>${css}${extra}</style></head>
    <body><main><header><b>WOOD HILLS</b><a href="/admin/">Статистика</a></header>
    <h1>Розклад і ціни</h1><p>Сьогодні ${human(today)}. Зміни одразу видно на сайті.</p>
    ${error?`<div class="msg bad" role="alert">${esc(error)} Зміни не збережено.</div>`:message?`<div class="msg" role="status">${esc(message)}</div>`:''}
    <section><h2>Не працюємо</h2><form method="post">${dates}
      <label>Примітка для гостей<input name="note" maxlength="160" placeholder="Наприклад: через відлигу"></label>
      <button class="stop" name="action" value="closed">Поставити «НЕ ПРАЦЮЄМО»</button></form>
      <p>Якщо закриваєтеся на один день, друге поле дати залиште порожнім.</p></section>
    <section><h2>Акційна ціна</h2><form method="post">${dates}
      <label>Ціна за сеанс, грн<input name="price" inputmode="numeric" pattern="[0-9]{1,5}" required placeholder="Звичайна: ${price}"></label>
      <label>Примітка для гостей<input name="note" maxlength="160" placeholder="Наприклад: до Дня студента"></label>
      <button name="action" value="promo">Поставити акційну ціну</button></form>
      <p>Ставте ціну щонайпізніше напередодні: за офертою упродовж робочого дня вона не змінюється.</p></section>
    <section><h2>Позначені дати</h2>${rows+offers||'<p>Немає. Щодня діють звичайні розклад і ціна.</p>'}</section>
    <section><details><summary>Інший розклад на окремий день</summary><form method="post">${dates}
      <label>Сеанси, кожен з нового рядка<textarea name="sessions" rows="8">${sessions.join('\n')}</textarea></label>
      <label>Примітка для гостей<input name="note" maxlength="160"></label>
      <button name="action" value="special">Зберегти для цієї дати</button></form></details></section>
    <section><details><summary>Звичайний розклад на щодень</summary><form method="post">
      <label>Сеанси, кожен з нового рядка<textarea name="sessions" rows="8">${sessions.join('\n')}</textarea></label>
      <button name="action" value="default">Зберегти звичайний розклад</button></form></details></section>
    <section><details><summary>Звичайна ціна: ${price} грн</summary><form method="post">
      <label>Ціна за сеанс щодня, грн<input name="price" inputmode="numeric" pattern="[0-9]{1,5}" required value="${price}"></label>
      <button name="action" value="price">Зберегти звичайну ціну</button></form></details></section>
    </main></body></html>`
}
