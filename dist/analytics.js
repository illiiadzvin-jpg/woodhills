// Fixed event names only. Never transmit URLs, query strings or free text.
(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || navigator.webdriver) return
  const send = event => {
    fetch('/api/count', {
      method:'POST', body:event, credentials:'omit', keepalive:true,
      referrerPolicy:'origin', mode:'same-origin'
    }).catch(()=>{})
  }
  function source() {
    if (!document.referrer) return 'direct'
    const host = new URL(document.referrer).hostname
    if (host === location.hostname) return 'direct'
    const groups = {
      instagram:['instagram.com'], facebook:['facebook.com','fb.com'],
      google:['google.com','google.com.ua'], ai:['chatgpt.com','chat.openai.com','claude.ai','perplexity.ai','gemini.google.com','copilot.microsoft.com']
    }
    for (const key of ['ai','instagram','facebook','google']) {
      if (groups[key].some(domain=>host===domain || host.endsWith('.'+domain))) return key
    }
    return 'other'
  }
  function start() {
    if (document.visibilityState !== 'visible') return
    document.removeEventListener('visibilitychange',start)
    send('view:'+source()+':'+(matchMedia('(max-width: 800px), (pointer: coarse)').matches?'mobile':'desktop'))
    document.addEventListener('click', e => {
      const a=e.target.closest('a')
      if (!a) return
      if (a.matches('.tel')) send('phone')
      else if (a.matches('#visit .cta')) send('route')
      else if (a.hostname==='www.instagram.com') send('instagram')
    },true)
    document.addEventListener('woodhills:season',e=>send('season:'+e.detail))
    if (!window.IntersectionObserver) return
    const observer=new IntersectionObserver(entries=>{
      for (const {target,isIntersecting,intersectionRatio} of entries) {
        if (!isIntersecting || intersectionRatio < .25) continue
        send('section:'+(target.id==='cafe'?'food':target.id))
        observer.unobserve(target)
      }
    },{threshold:.25})
    document.querySelectorAll('#fun,#winter,#food,#cafe').forEach(el=>observer.observe(el))
  }
  document.addEventListener('visibilitychange',start)
  start()
})()
