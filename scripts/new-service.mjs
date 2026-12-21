#!/usr/bin/env node
// Creates services/<name> from templates/service and wires it into the workspace.
// Usage: mise run new:service <name>
import { cp, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const name = process.argv[2]

if (!name || !/^[a-z][a-z0-9-]{1,30}$/.test(name)) {
  console.error('usage: mise run new:service <name>   (kebab-case, 2-31 chars, e.g. "transfer")')
  process.exit(1)
}

const target = join(root, 'services', name)
try {
  await stat(target)
  console.error(`services/${name} already exists`)
  process.exit(1)
} catch {}

await cp(join(root, 'templates', 'service'), target, { recursive: true })

const subject = name.replaceAll('-', '_')
async function substitute(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      await substitute(path)
    } else {
      const text = await readFile(path, 'utf8')
      await writeFile(path, text.replaceAll('__NAME__', name).replaceAll('__SUBJECT__', subject))
    }
  }
}
await substitute(target)

const tsconfigPath = join(root, 'tsconfig.json')
const tsconfig = JSON.parse(await readFile(tsconfigPath, 'utf8'))
const ref = `services/${name}`
if (!tsconfig.references.some((r) => r.path === ref)) {
  tsconfig.references.push({ path: ref })
  await writeFile(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`)
}

console.log(`Created services/${name}. Next:
  pnpm install
  mise run check
  - describe the service in services/${name}/AGENTS.md
  - add its contracts to packages/contracts
  - add it to deploy/compose and the Helm chart`)
