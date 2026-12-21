#!/usr/bin/env node
// Prints the JSON list of container images to build: every app or service whose
// package.json has "main": "./dist/main.js" (Node processes). Used by CI.
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const images = []
for (const group of ['apps', 'services']) {
  let entries = []
  try {
    entries = await readdir(join(root, group), { withFileTypes: true })
  } catch {
    continue
  }
  for (const entry of entries.filter((e) => e.isDirectory())) {
    try {
      const pkg = JSON.parse(await readFile(join(root, group, entry.name, 'package.json'), 'utf8'))
      if (pkg.main === './dist/main.js')
        images.push({ name: entry.name, path: `${group}/${entry.name}` })
    } catch {}
  }
}
console.log(JSON.stringify(images))
