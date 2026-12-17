import {execFileSync,spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
for (const args of [['--check','dist/park.js'],['tools/site.mjs','check'],['tools/agent-files.mjs']]){
 execFileSync(process.execPath,args,{stdio:'inherit'})
}
const existing=spawnSync('git',['config','--get','core.hooksPath'],{encoding:'utf8'})
if(existing.status===1){
 execFileSync('git',['config','--local','core.hooksPath','.githooks'])
}else if(existing.status!==0||existing.stdout.trim()!=='.githooks'){
 throw Error('Перевірте попередні налаштування Git hooks. Їх не змінено.')
}
console.log('Готово. Для перегляду виконайте node tools/site.mjs preview')
