import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const links = [['AGENTS.md','CLAUDE.md']]
for (const name of fs.readdirSync('.agents/skills')) {
  if (fs.existsSync('.agents/skills/'+name+'/SKILL.md'))
    links.push(['.agents/skills/'+name+'/SKILL.md','.claude/skills/'+name+'/SKILL.md'])
}
for (const [source,target] of links) {
  const rel=path.relative(path.dirname(target),source).replaceAll('\\','/')
  const stat=fs.lstatSync(target,{throwIfNoEntry:false})
  if (stat?.isSymbolicLink()) {
    if (fs.realpathSync(target)!==fs.realpathSync(source)) throw Error('Unexpected link: '+target)
    continue
  }
  const current=stat && fs.readFileSync(target,'utf8')
  if (current!==rel) throw Error('Unexpected or missing link: '+target)
  console.warn('Git pointer: read '+source+' directly')
}
console.log('OK · '+links.length+' shared instructions')
