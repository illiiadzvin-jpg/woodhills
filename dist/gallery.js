// Adds buttons and position dots to the photo carousels. Nothing moves on its own.
for (const gallery of document.querySelectorAll('.gallery')) {
  const track = gallery.querySelector('.slides'), slides = [...track.children]
  const calm = matchMedia('(prefers-reduced-motion:reduce)')
  let now = 0
  const go = i => track.scrollTo({left:slides[i].offsetLeft-slides[0].offsetLeft,behavior:calm.matches?'auto':'smooth'})
  const button = (name,label,path,step) => {
    const b = document.createElement('button')
    b.type = 'button'; b.className = name; b.setAttribute('aria-label',label)
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
    b.addEventListener('click',()=>go(Math.max(0,Math.min(slides.length-1,now+step))))
    return b
  }
  const prev = button('prev','Попереднє фото','M15 4l-8 8 8 8',-1), next = button('next','Наступне фото','M9 4l8 8-8 8',1)
  const dots = document.createElement('div')
  dots.className = 'dots'; dots.setAttribute('aria-hidden','true')
  slides.forEach(()=>dots.append(document.createElement('i')))
  const mark = () => {
    now = Math.max(0,Math.min(slides.length-1,Math.round(track.scrollLeft/track.clientWidth)||0))
    prev.disabled = now===0
    next.disabled = now===slides.length-1
    ;[...dots.children].forEach((d,i)=>d.classList.toggle('on',i===now))
  }
  track.addEventListener('scroll',mark,{passive:true})
  track.addEventListener('keydown',e=>{
    const step = {ArrowLeft:-1,ArrowRight:1}[e.key]
    if (!step || e.target!==track) return
    e.preventDefault()
    go(Math.max(0,Math.min(slides.length-1,now+step)))
  })
  gallery.append(prev,next,dots)
  mark()
}
