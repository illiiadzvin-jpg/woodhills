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
  if (current===fs.readFileSync(source,'utf8')) continue
  if (!process.argv.includes('--sync')) throw Error('Check '+target+' then run node tools/agent-files.mjs --sync')
  fs.mkdirSync(path.dirname(target),{recursive:true})
  if (stat && current!==rel) fs.copyFileSync(target,target+'.backup',fs.constants.COPYFILE_EXCL)
  if (stat) fs.unlinkSync(target)
  try {fs.symlinkSync(rel,target,'file')}
  catch {fs.copyFileSync(source,target)}
}
console.log('OK · '+links.length+' shared instructions')
