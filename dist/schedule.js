// The page already lists the everyday sessions. This adds the owner's latest changes from /admin/schedule.
(() => {
  const box = document.getElementById('schedule'), notice = document.getElementById('notice')
  if (!box || !notice) return
  const make = (tag,text,name) => {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    if (name) el.className = name
    return el
  }
  const DAY = 86400000
  const format = (day,options) => new Intl.DateTimeFormat('uk-UA',{timeZone:'UTC',...options}).format(new Date(day+'T00:00Z'))
  const list = sessions => {
    const ul = make('ul','','sessions')
    sessions.forEach(x=>ul.append(make('li',x)))
    return ul
  }
  // Join neighbouring dates that share the same schedule and note.
  function periods(days) {
    const out = []
    for (const d of days) {
      const p = out.at(-1), key = JSON.stringify([d.sessions,d.price,d.note])
      if (p && p.key===key && Date.parse(d.day)-Date.parse(p.to)===DAY) p.to = d.day
      else out.push({key,from:d.day,to:d.day,sessions:d.sessions,price:d.price,note:d.note})
    }
    return out
  }
  function name(p,today) {
    const full = {day:'numeric',month:'long'}
    if (p.from!==p.to) return format(p.from,full)+' – '+format(p.to,full)
    const gap = (Date.parse(p.from)-Date.parse(today))/DAY
    const text = format(p.from,gap<2?full:{...full,weekday:'long'})
    return gap===0?'Сьогодні, '+text:gap===1?'Завтра, '+text:text[0].toUpperCase()+text.slice(1)
  }
  // Offers sit next to the usual price. Closed days never advertise one.
  function offers({today,days,price,promos}) {
    const box = document.getElementById('price')
    if (!box || !price) return []
    box.querySelector('.amount strong').textContent = price+' грн'
    box.querySelector('.promos')?.remove()
    const closed = new Set(days.filter(d=>!d.sessions.length).map(d=>d.day))
    const list = periods(promos.filter(p=>p.price<price && !closed.has(p.day)))
    if (!list.length) return list
    const wrap = make('div','','promos')
    for (const p of list) {
      const item = make('div')
      item.append(make('b',name(p,today)),make('strong','Акція: '+p.price+' грн'),make('s',price+' грн'))
      if (p.note) item.append(make('span',p.note))
      wrap.append(item)
    }
    box.querySelector('.amount').after(wrap)
    return list
  }
  function show(data) {
    const {today,sessions,days} = data
    if (sessions.length) box.querySelector('.sessions')?.replaceWith(list(sessions))
    const all = periods(days)
    box.querySelector('.dates')?.remove()
    notice.replaceChildren()
    const soon = all.filter(p=>Date.parse(p.from)-Date.parse(today)<14*DAY)
    for (const p of soon.slice(0,3)) {
      const row = make('p','',p.sessions.length?'changed':'closed')
      row.append(make('span',name(p,today)),make('strong',p.sessions.length?'Змінено розклад':'НЕ ПРАЦЮЄМО'))
      if (p.note) row.append(make('span',p.note))
      notice.append(row)
    }
    const sale = offers({...data,promos:data.promos??[]}).filter(p=>Date.parse(p.from)-Date.parse(today)<14*DAY)
    for (const p of sale.slice(0,2)) {
      const row = make('p','','sale')
      row.append(make('span',name(p,today)),make('strong','Акція: '+p.price+' грн'),make('span','замість '+data.price+' грн'+(p.note?'. '+p.note:'')))
      notice.append(row)
    }
    notice.hidden = !soon.length && !sale.length
    if (!all.length) return
    const dates = make('div','','dates')
    for (const p of all) {
      const item = make('div','',p.sessions.length?'':'closed')
      item.append(make('b',name(p,today)))
      item.append(p.sessions.length?list(p.sessions):make('strong','НЕ ПРАЦЮЄМО'))
      if (p.note) item.append(make('span',p.note))
      dates.append(item)
    }
    box.prepend(dates)
  }
  let last = 0
  async function update() {
    if (document.visibilityState!=='visible' || Date.now()-last<60000) return
    last = Date.now()
    try {
      const r = await fetch('/api/schedule',{cache:'no-store',credentials:'omit'})
      if (r.ok) show(await r.json())
    } catch {}
  }
  document.addEventListener('visibilitychange',update)
  update()
})()
