import {css} from './style.mjs'

const periods = {1:'Сьогодні',7:'7 днів',30:'30 днів',365:'Рік'}
const core = {visitors:'Відвідувачі за день',views:'Перегляди',phone:'Натискання на телефон',route:'Маршрути',instagram:'Переходи в Instagram'}
const weekdays = ['Неділя','Понеділок','Вівторок','Середа','Четвер','П’ятниця','Субота']
const fmt = n => n.toLocaleString('uk-UA')
const date = day => day.split('-').reverse().join('.')
export const shift = (day,delta) => new Date(Date.parse(day+'T00:00Z')+86400000*delta).toISOString().slice(0,10)

export async function report(db,today,days,csv) {
  const first = shift(today,1-days)
  const start = shift(first,-days)
  const daily = Array.from({length:days*2},(_,i)=>({day:shift(start,i)}))
  const byDay = new Map(daily.map(d=>[d.day,d]))
  const totals = {}
  const {results} = await db.prepare(`SELECT day,metric,n FROM counters
    WHERE day BETWEEN ? AND ? AND metric IN ('visitors','views','phone','route','instagram')
    UNION ALL SELECT '',metric,SUM(n) FROM counters
    WHERE day BETWEEN ? AND ? AND metric LIKE '%:%' GROUP BY metric`).bind(start,today,first,today).all()
  for (const {day,metric,n} of results) {
    if (day) byDay.get(day)[metric] = n
    else totals[metric] = n
  }
  const current = daily.slice(days)
  if (csv) return '\ufeffДата;'+Object.values(core).join(';')+'\r\n'+current.map(d=>
    [d.day,...Object.keys(core).map(k=>d[k]||0)].join(';')).join('\r\n')+'\r\n'

  const sum = (rows,k) => rows.reduce((s,d)=>s+(d[k]||0),0)
  const previous = daily.slice(0,days)
  const compare = previous.some(d=>d.views)
  function card(key,label) {
    const n = sum(current,key)
    const delta = n-sum(previous,key)
    return `<article>${label}<strong>${fmt(n)}</strong>${compare?`<small>${delta>0?'+':''}${fmt(delta)} до попереднього</small>`:''}</article>`
  }
  function list(title,entries) {
    const max = Math.max(1,...entries.map(([,v])=>v))
    return `<section><h2>${title}</h2>${entries.map(([name,n])=>
      `<div class="row">${name}<b>${fmt(n)}</b></div><div class="track"><i style="width:${100*n/max}%"></i></div>`).join('')}</section>`
  }
  const breakdown = (title,prefix,labels) => list(title,Object.entries(labels)
    .map(([k,label])=>[label,totals[prefix+':'+k]||0]).sort((a,b)=>b[1]-a[1]))
  const hours = Array.from({length:24},(_,i)=>{
    const h = String(i).padStart(2,'0')
    return [h+':00',totals['hour:'+h]||0]
  })
  const weekday = weekdays.map((name,i)=>[name,sum(current.filter(d=>new Date(d.day).getUTCDay()===i),'views')])
  const series = {}
  for (const d of current) {
    const label = days===365 ? d.day.slice(0,7).split('-').reverse().join('.') : date(d.day).slice(0,5)
    series[label] = (series[label]||0)+(d.visitors||0)
  }
  const points = days===1 ? hours : Object.entries(series)
  const max = Math.max(1,...points.map(([,n])=>n))
  const bars = points.map(([name,n],i)=>`<div title="${name} · ${n}" aria-label="${name} · ${n}" role="img">
    <i style="height:${100*n/max}%"></i>${points.length<=7 || i===0 || i===points.length-1 || i===Math.floor(points.length/2)?`<span>${name}</span>`:''}</div>`).join('')
  const topHours = hours.filter(([,v])=>v).sort((a,b)=>b[1]-a[1]).slice(0,3)
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Статистика · Wood Hills</title><style>${css}</style></head>
    <body><main><header><b>WOOD HILLS</b><a href="/admin/schedule">Розклад і ціни</a><a download href="export.csv?days=${days}">Завантажити CSV ↓</a></header>
    <h1>Статистика сайту</h1>
    <p>${days>1?date(first)+' — ':''}${date(today)} · Київ</p>
    <nav>${Object.entries(periods).map(([value,label])=>`<a href="?days=${value}" ${Number(value)===days?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
    <div class="cards">${card('visitors',days===1?'Відвідувачі':'Відвідувачі за днями')}${card('views','Перегляди')}${card('phone','Кліки на номер')}${card('route','Кліки на маршрут')}</div>
    <p>Кожного дня рахуємо відвідувачів приблизно. Якщо людина зайшла у два різні дні, у сумі вона врахована двічі. Сьогоднішні дані ще поповнюються.</p>
    <p>${compare?`Зміна порівняно з ${date(start)} — ${date(shift(first,-1))}.`:'За попередній період немає переглядів.'} Дні без записів показано як нулі.</p>
    ${!sum(current,'views')?'<section>За цей період переглядів ще немає.</section>':`
    <section><h2>${days===1?'Перегляди за годинами':days===365?'Сума денних відвідувачів за місяцями':'Відвідувачі за днями'}</h2>
    <div class="chart">${bars}</div><p>Популярні години за кількістю переглядів · ${topHours.map(([h,v])=>h+' ('+fmt(v)+')').join(', ')||'—'}</p></section>`}
    <div class="grid">
    ${breakdown('Звідки прийшли','source',{direct:'Прямі або невідомі',google:'Google',instagram:'Instagram',facebook:'Facebook',ai:'ШІ-асистенти',other:'Інші сайти'})}
    ${list('Натискання',[['Маршрут','route'],['Телефон','phone'],['Instagram','instagram']].map(([label,k])=>[label,sum(current,k)]))}
    ${breakdown('Переглянуті розділи','section',{fun:'Літні розваги',winter:'Зимові гірки',food:'Їжа та відпочинок'})}
    ${breakdown('Вибір сезону вручну','season',['Весна','Літо','Осінь','Зима'])}
    ${list('Перегляди за днями тижня',weekday.sort((a,b)=>b[1]-a[1]))}
    ${breakdown('Перегляди за пристроєм','device',{mobile:'Телефон або планшет',desktop:'Комп’ютер'})}
    </div><p>Натискання на номер не підтверджує дзвінок. Джерело переходу й тип пристрою визначаємо приблизно.</p>
    </main></body></html>`
}
