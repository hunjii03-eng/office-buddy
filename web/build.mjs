// Builds docs/index.html, the page that runs the office and the game without installing anything.
// It uses the plugin's own code, so run it again after changing hooks/. Usage: node web/build.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
// Each module comes after the ones it imports
const MODULES = ['i18n', 'problems', 'scene', 'game', 'game-scene']
const nameOf = module => module.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())

const bundle = MODULES.map(module => {
  const code = stripTypeScriptTypes(readFileSync(join(root, 'hooks', `${module}.ts`), 'utf8'))
    .replace(/^import \{([^}]*)\} from '\.\/([\w-]+)'/gm, (_, names, from) => `const {${names}} = ${nameOf(from)}`)
    .replace(/^export (?=\{)[^\n]*$/gm, '')
  const names = [...code.matchAll(/^export const (\w+)/gm)].map(match => match[1])
  const body = code.replace(/^export const /gm, 'const ')
  if (/^(import|export)\b/m.test(body)) throw new Error(`${module}.ts has an import or export this build cannot read`)

  return `const ${nameOf(module)} = (() => {\n${body}\nreturn { ${names.join(', ')} }\n})()`
}).join('\n')

const page = readFileSync(join(root, 'web', 'page.html'), 'utf8')
const script = `${bundle}\n${readFileSync(join(root, 'web', 'page.js'), 'utf8')}`
if (/<\/script/i.test(script)) throw new Error('the script would end early')
new Function(script)
writeFileSync(join(root, 'docs', 'index.html'), page.replace('/* SCRIPT */', () => `{\n${script}\n}`))
console.log('docs/index.html', page.length + script.length)
