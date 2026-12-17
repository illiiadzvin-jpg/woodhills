// Winter branding follows the season that the visitor sees. The player in park.js marks it on the season buttons.
(() => {
  const buttons = [...document.querySelectorAll('nav button')], root = document.documentElement
  const apply = () => {
    const i = buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')
    if (i<0) return
    if (i===3) root.dataset.theme = 'winter'
    else delete root.dataset.theme
  }
  const watch = new MutationObserver(apply)
  buttons.forEach(b=>watch.observe(b,{attributes:true,attributeFilter:['aria-pressed']}))
  apply()
})()
