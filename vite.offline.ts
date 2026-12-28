import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin } from 'vite'

/** Files in public/ that the offline app needs besides the bundle. */
const PUBLIC_FILES = ['/favicon.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']

/**
 * The app promises that images never leave the device. The policy makes the
 * browser enforce it: no request may go anywhere but this origin.
 */
function contentSecurityPolicy(html: string): string {
  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
  )
  return [
    "default-src 'none'",
    `script-src 'self' ${inlineScripts.join(' ')}`.trim(),
    "style-src 'self'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

/**
 * Production-only build step: adds the security policy and hands the service
 * worker the exact list of built files, so the app works offline after one
 * visit and every release gets its own cache.
 */
export function offlineApp(): Plugin {
  let outDir = 'dist'
  return {
    name: 'avedan-offline',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const htmlPath = path.join(outDir, 'index.html')
      const source = await readFile(htmlPath, 'utf8')
      const charset = '<meta charset="UTF-8" />'
      if (!source.includes(charset)) throw new Error('index.html is missing its charset tag')
      const html = source.replace(
        charset,
        `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(source)}" />`,
      )
      await writeFile(htmlPath, html)

      const assets = (await readdir(path.join(outDir, 'assets'))).map((name) => `/assets/${name}`)
      const swPath = path.join(outDir, 'sw.js')
      const sw = await readFile(swPath, 'utf8')
      const files = ['/', ...PUBLIC_FILES, ...assets.sort()]
      const version = createHash('sha256').update(html + sw + files.join()).digest('hex').slice(0, 10)
      const built = sw
        .replace(/const CACHE = '([^']+)'/, `const CACHE = '$1-${version}'`)
        .replace(/const PRECACHE = \[[^\]]*\]/, `const PRECACHE = ${JSON.stringify(files)}`)
      if (built === sw) throw new Error('sw.js no longer contains the CACHE/PRECACHE placeholders')
      await writeFile(swPath, built)
    },
  }
}
