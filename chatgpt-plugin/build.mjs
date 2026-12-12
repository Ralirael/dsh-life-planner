import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { buildPortableClient } from '../plugin/build-client.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, 'dist')
const planner = join(dist, 'planner')
const shared = join(here, '..', 'plugin')
await mkdir(join(planner, 'src'), { recursive: true })
await Promise.all([
  ...['assets', 'templates'].map((folder) => cp(join(shared, folder), join(planner, folder), { recursive: true })),
  cp(join(shared, 'src/host'), join(planner, 'src/host'), { recursive: true }),
  cp(join(shared, 'package.json'), join(planner, 'package.json')),
])
const host = await readFile(join(shared, 'index.js'), 'utf8')
await writeFile(join(planner, 'index.js'), host.replace("from '@deepseek-ai/schemastery'", "from './dependencies.mjs'"))

const { version } = JSON.parse(await readFile(join(here, 'plugin.json'), 'utf8'))
const versionDefine = { LIFE_PLANNER_PLUGIN_VERSION: JSON.stringify(version) }
const options = { bundle: true, minify: true, absWorkingDir: here }
const [, , browser] = await Promise.all([
  build({ ...options, platform: 'node', target: 'node22', format: 'cjs', entryPoints: ['src/main.mjs'], outfile: join(dist, 'server.cjs'),
    define: { ...versionDefine, 'import.meta.url': '__plannerEntryUrl' },
    banner: { js: 'const __plannerEntryUrl = require("node:url").pathToFileURL(__filename).href;' },
  }),
  build({ ...options, platform: 'node', target: 'node22', format: 'esm', outfile: join(planner, 'dependencies.mjs'),
    stdin: { contents: "export { default } from '@deepseek-ai/schemastery'", resolveDir: here },
  }),
  build({ ...options, platform: 'browser', target: 'es2022', format: 'esm', write: false, entryPoints: ['src/view.js'],
    define: { ...versionDefine, 'process.env.NODE_ENV': '"production"' },
    plugins: [{ name: 'life-planner-shared-panels', setup(build) {
      build.onResolve({ filter: /^life-planner-panels$/ }, () => ({ path: 'panels', namespace: 'life-planner' }))
      build.onLoad({ filter: /.*/, namespace: 'life-planner' }, () => ({ contents: buildPortableClient(version), loader: 'js' }))
    } }],
  }),
])
const css = await readFile(join(here, 'src/view.css'), 'utf8')
const js = browser.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
for (const [page, title] of [['planning', '规划'], ['study', '学习'], ['permissions', '对话权限']]) {
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style><main id="root" data-panel="${page}">正在连接本机插件…</main><script type="module">${js}</script></html>`
  await writeFile(join(dist, `${page}.html`), html)
}
await writeFile(join(dist, 'server.mjs'), "import './server.cjs'\n")
console.log('Built the ChatGPT Desktop server, shared planner panels and chat permissions view.')
