export const css = `
*{box-sizing:border-box}
body{margin:0;background:#f6f5ed;color:#113f32;font:16px/1.45 system-ui,sans-serif}
main{max-width:960px;margin:auto;padding:22px clamp(14px,4vw,36px) 48px}
header,.row,nav,.chart{display:flex;align-items:center;justify-content:space-between}
header b{letter-spacing:-.05em;font-size:19px;font-weight:950}
header b:before{content:"";display:inline-block;border-radius:50%;background:#ff873c;width:12px;height:12px;margin-right:7px}
a{color:inherit;font-size:14px;font-weight:700;padding:12px 0;text-underline-offset:4px}
h1{font-size:clamp(27px,5vw,42px);letter-spacing:-.045em;margin:22px 0 0}
h2{font-size:18px;letter-spacing:-.025em;margin:0}
p,small{font-size:14px;color:#52665e;margin:6px 0 12px}
nav{max-width:470px;padding:4px;background:#e5e9de;border-radius:30px;margin:20px 0}
nav a{text-decoration:none;text-align:center;flex:1;border-radius:24px}
nav a:first-child{flex:1.35}
[aria-current]{color:white;background:#123f32}
.cards,.grid{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));margin:14px 0}
article,section{background:white;border:1px solid #e1e6db;padding:18px;border-radius:18px}
article{font-size:14px;font-weight:600;padding:14px}
strong{display:block;font-size:clamp(23px,5vw,34px);letter-spacing:-.04em;overflow-wrap:anywhere}
article:first-child{background:#123f32;color:white}
article:first-child small{color:#e1eddb}
.row{margin:15px 0 5px;font-size:15px}
.track{height:6px;background:#eff2ea;border-radius:6px}
i{display:block;background:#358462;border-radius:6px;height:100%}
.chart{align-items:end;height:130px;border-bottom:1px solid #c5cec6;gap:4px;margin:20px 0 38px}
.chart div{flex:1;position:relative;height:100%;display:flex;align-items:end;justify-content:center}
.chart i{width:100%;max-width:55px;border-radius:4px 4px 0 0}
.chart div:last-child i{background:#ff873c}
span{position:absolute;top:105%;font-size:12px}
.chart div:first-child span{left:0}
.chart div:last-child span{right:0}
@media(min-width:720px){.cards{grid-template-columns:repeat(4,1fr)}}
@media(max-width:650px){.grid{grid-template-columns:1fr}header a,nav a,small{font-size:13px}article{padding:11px;font-size:13px}.cards{gap:8px}}
`
