import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const sprites = 'apps/pokemon-sprite/sprites/'
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 128 * 1024 ** 2 })
}

export function notes(subjects, changes) {
  const features = []
  const fixes = []
  for (const subject of subjects.split('\n')) {
    const match = /^(feat|fix)(\([^)]+\))?(!)?: (\S.*)$/.exec(subject)
    if (!match) continue
    const [, type, scope, breaking, description] = match
    const list = type === 'feat' ? features : fixes
    list.push((scope ? scope + ' ' : '') + (breaking ? 'Breaking change — ' : '') + description)
  }

  // --name-status -z --no-renames emits alternating status and path fields.
  const fields = changes.split('\0')
  const priority = ['M', 'A', 'D']
  const labels = { M: 'Changed', A: 'Added', D: 'Deleted' }
  const updates = new Map()
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const status = fields[i]
    const path = fields[i + 1]
    if (!path.startsWith(sprites) || !path.endsWith('.png')) continue
    const name = path.slice(sprites.length, -4)
    if (priority.indexOf(status) > priority.indexOf(updates.get(name))) updates.set(name, status)
  }
  const entries = [...updates.keys()].sort().map(name => labels[updates.get(name)] + ' ' + name)
  return [['Features', features], ['Fixes', fixes], ['Sprite updates', entries]]
    .filter(([, items]) => items.length)
    .map(([title, items]) => '### ' + title + '\n\n- ' + items.join('\n- '))
    .join('\n\n')
}

if (import.meta.main) {
  const version = process.argv[2]
  if (!stable.test(version)) throw new Error('Expected a stable version like 1.0.0')
  const compare = new Intl.Collator('en', { numeric: true }).compare
  const untag = tag => tag.replace(/^v/, '')
  const tag = git('tag', '--merged', 'HEAD').split('\n')
    .filter(tag => stable.test(untag(tag)))
    .sort((a, b) => compare(untag(b), untag(a)))[0]
  const manifest = 'apps/pokemon-sprite/package.json'
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
  if (compare(version, pkg.version) < 0 || (tag && compare(version, untag(tag)) <= 0)) {
    throw new Error('Version must advance the release and cannot downgrade the package')
  }
  const range = tag ? 'refs/tags/' + tag + '..HEAD' : 'HEAD'
  const subjects = git('log', '--format=%s', range)
  const changes = tag ? git('log', '--format=', '--name-status', '-z', '--no-renames',
    '--diff-filter=AMD', '--diff-merges=first-parent', range, '--', sprites) : ''
  const body = notes(subjects, changes)
  const history = readFileSync('CHANGELOG.md', 'utf8').replace(/^# Changelog\s*/, '')
  const heading = '## ' + version + ' - ' + new Date().toISOString().slice(0, 10)
  const sections = ['# Changelog', heading, !tag && 'Initial release.', body, history.trim()]

  const lock = readFileSync('bun.lock', 'utf8')
  const workspace = /("apps\/pokemon-sprite":\s*\{\s*"name":\s*"pokemon-sprites",\s*"version":\s*")[^"]+"/
  if (!workspace.test(lock)) throw new Error('Missing pokemon-sprites workspace in bun.lock')
  writeFileSync('bun.lock', lock.replace(workspace, (_, prefix) => prefix + version + '"'))
  writeFileSync(manifest, JSON.stringify({ ...pkg, version }, null, 2) + '\n')
  writeFileSync('CHANGELOG.md', sections.filter(Boolean).join('\n\n') + '\n')
}
