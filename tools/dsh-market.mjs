// Build from a public release tag, never from an installed DSH profile.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const [tag, published, output, previous] = process.argv.slice(2)
assert.match(tag, /^v\d+\.\d+\.\d+$/)
if (previous) assert.match(previous, /^[0-9a-f]{40}$/)
const stamp = Math.floor(Date.parse(published) / 1000)
assert.ok(stamp > 0)
const dir = resolve(output)
const load = createRequire(resolve(dir, 'package.json'))
const { parseMarketIndex, marketInstallTarget } = load('@deepseek-ai/dsh-plugin-market-index')
const yaml = load('yaml')
const repo = 'https://github.com/Ralirael/dsh-life-planner'
const [, author] = new URL(repo).pathname.split('/')
const url = 'https://ralirael.github.io/dsh-life-planner/index.json'
const env = { ...process.env }
for (const role of ['AUTHOR', 'COMMITTER']) {
  env['GIT_' + role + '_NAME'] = author
  env['GIT_' + role + '_EMAIL'] = author + '@users.noreply.github.com'
  env['GIT_' + role + '_DATE'] = stamp + ' +0000'
}
const git = (args, input) => execFileSync('git', args, { env, input, maxBuffer: 16777216 })
const line = (args, input) => git(args, input).toString().trim()
const sha = line(['rev-parse', 'refs/tags/' + tag + '^{commit}'])
const read = path => git(['show', sha + ':' + path])
const manifest = JSON.parse(read('plugin/package.json'))
assert.equal(tag, 'v' + manifest.version)
assert.equal(manifest.name, '@local/dsh-life-planner')
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
assert.ok(!manifest.scripts)
const patch = ['plugin', 'study-preset'].map(folder =>
  read(folder + '/cordis.patch.yml').toString().trimEnd()).join('\n') + '\n'
const rows = yaml.parse(patch, { logLevel: 'silent' }).flatMap(section => section.insert)
assert.equal(rows.length, 2)
assert.equal(rows[0].name, manifest.name)
assert.equal(rows[1].config.id, 'study-teach')
assert.equal(rows[1].name, '@deepseek-ai/dsh-agent-preset')
const files = new Map()
for (const path of line(['ls-tree', '-r', '--name-only', sha, 'plugin']).split('\n')) {
  const name = path.slice('plugin/'.length)
  if (/^(index\.js|client\.js|icon\.svg|locale\/[\w-]+\.json|assets\/default-background\.webp|src\/host\/[\w-]+\.m?js|templates\/[\w-]+\.md)$/.test(name)) {
    files.set(name, read(path))
  }
}
assert.ok(files.get('client.js').includes(tag))
assert.ok(files.has('index.js') && files.has('assets/default-background.webp'))
delete manifest.private
delete manifest.files
Object.assign(manifest, { author, license: 'MIT', homepage: repo,
  description: 'Life Planner · 个人规划、学习面板与学习模式预设' })
const json = value => JSON.stringify(value, null, 2) + '\n'
files.set('package.json', json(manifest))
files.set('cordis.patch.yml', patch)
files.set('LICENSE', read('LICENSE'))
files.set('README.md', '# Life Planner\n\n[安装与更新说明](' + repo + '#dsh-market) · [源码](' + repo + '/tree/' + tag + ')\n')
const tree = (entries) => {
  const index = resolve(dir, 'git-index')
  env.GIT_INDEX_FILE = index
  git(['read-tree', '--empty'])
  const records = [...entries].map(([name, data]) =>
    '100644 ' + line(['hash-object', '-w', '--stdin'], data) + '\t' + name + '\n')
  git(['update-index', '--index-info'], records.join(''))
  return line(['write-tree'])
}
function commit(entries, parent, message) {
  return line(['commit-tree', tree(entries), ...(parent ? ['-p', parent] : []), '-m', message])
}
const versions = previous ? JSON.parse(git(['show', previous + ':index.json'])).plugins[0].versions : []
const existing = versions.find(entry => entry.version === manifest.version)
const bundle = existing?.source.commit || commit(files, previous, 'DSH bundle ' + tag + ' from ' + sha)
if (existing) assert.equal(line(['rev-parse', bundle + '^{tree}']), tree(files), 'Published versions are immutable')
else versions.unshift({ version: manifest.version, publishTimestamp: stamp,
  engines: { dsh: manifest.engines.dsh }, source: { type: 'git', url: repo, commit: bundle } })
const index = { format: 1, title: { en: 'Life Planner', zh: 'Life Planner · 规划与学习' },
  plugins: [{ name: manifest.name, author, homepage: repo, repository: { url: repo },
    title: { en: 'Life Planner', zh: '个人规划与学习' },
    description: { en: 'Calendar, tasks, study progress and study mode in one bundle. Disable the separate study preset first.',
      zh: '日历、工作树、看板、学习规划、书架、错题和习惯。已含学习模式，请勿同时启用独立学习预设。' },
    keywords: ['planner', 'study', 'calendar', '任务', '学习'],
    icon: 'data:image/svg+xml;base64,' + files.get('icon.svg').toString('base64'), versions }] }
const parsed = parseMarketIndex(index, url)
const target = marketInstallTarget(manifest.name, parsed.plugins[0].versions.find(v => v.version === manifest.version))
assert.equal(target.spec, 'git+' + repo + '.git#' + bundle)
for (const [name, content] of files) {
  const dest = resolve(dir, 'bundle', name)
  mkdirSync(resolve(dest, '..'), { recursive: true })
  writeFileSync(dest, content)
}
mkdirSync(resolve(dir, 'site'), { recursive: true })
writeFileSync(resolve(dir, 'site/index.json'), json(index))
writeFileSync(resolve(dir, 'site/index.html'), '<!doctype html><meta charset="utf-8"><title>Life Planner</title><h1>Life Planner</h1><p>DSH → 插件 → 自定义插件索引 → 发现 → 添加索引源</p><a href="index.json">' + url + '</a><p><a href="' + repo + '#dsh-market">安装与升级说明</a></p>')
// Keep the install commit reachable and the raw index usable even without Pages.
const head = existing ? previous : commit(new Map([['index.json', json(index)], ['README.md', files.get('README.md')]]), bundle, 'Index ' + tag)
writeFileSync(resolve(dir, 'head'), head)
console.log(target.spec, head)
