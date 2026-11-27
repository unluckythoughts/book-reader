// Vite plugin: a small fetch proxy for the dev and preview servers.
// Browsers block reading other websites (CORS); the app calls /__proxy?url=<page> instead,
// and this server-side handler fetches the page and returns it.
//
// Pages are fetched with the `curl` command when it's installed: some sites (Cloudflare) reject
// Node's own HTTP client but accept curl. Without curl it falls back to Node's fetch.
//
// It only serves GET requests for public http(s) pages. It is meant for local use: don't
// expose it with `--host` on an untrusted network, because anyone who can reach the server
// could use it to fetch pages.

import { execFile } from 'node:child_process'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i

const HEADERS = { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'en' }
const MAX_BYTES = 20 * 1024 * 1024
let hasCurl = true

/** Fetch with curl. Arguments go straight to the program (no shell), so the URL can't inject commands. */
function curlFetch(url) {
  return new Promise((resolve, reject) => {
    const args = ['-sSL', '--compressed', '--max-time', '20', '--max-filesize', String(MAX_BYTES),
      '--proto', '=http,https', '--proto-redir', '=http,https',
      '-w', '%{stderr}%{http_code}\t%{content_type}\t%{url_effective}\t%header{retry-after}']
    for (const [k, v] of Object.entries(HEADERS)) args.push('-H', `${k}: ${v}`)
    args.push('--', url)
    execFile('curl', args, { encoding: 'buffer', maxBuffer: MAX_BYTES + 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return reject(Object.assign(new Error('curl not found'), { noCurl: true }))
      const [code, type, finalUrl, retryAfter] = stderr.toString().trim().split('\n').pop().split('\t')
      if (err && !Number(code)) return reject(new Error(stderr.toString().trim() || err.message))
      resolve({ status: Number(code) || 502, type, finalUrl: finalUrl || url, retryAfter, body: stdout })
    })
  })
}

async function nodeFetch(url) {
  const r = await fetch(url, { redirect: 'follow', headers: HEADERS, signal: AbortSignal.timeout(20000) })
  return { status: r.status, type: r.headers.get('content-type'), finalUrl: r.url, retryAfter: r.headers.get('retry-after'), body: Buffer.from(await r.arrayBuffer()) }
}

async function get(url) {
  if (hasCurl) {
    try {
      return await curlFetch(url)
    } catch (e) {
      if (!e.noCurl) throw e
      hasCurl = false
    }
  }
  return nodeFetch(url)
}

async function handle(req, res) {
  const u = new URL(req.url, 'http://local')
  if (u.searchParams.has('ping')) {
    res.statusCode = 204
    return res.end()
  }
  const send = (code, msg) => {
    res.statusCode = code
    res.setHeader('content-type', 'text/plain; charset=utf-8')
    res.end(msg)
  }
  if (req.method !== 'GET') return send(405, 'Only GET is supported')
  let target
  try {
    target = new URL(u.searchParams.get('url') || '')
  } catch {
    return send(400, 'Missing or invalid ?url=')
  }
  if (!/^https?:$/.test(target.protocol)) return send(400, 'Only http and https URLs are allowed')
  if (PRIVATE_HOST.test(target.hostname)) return send(403, 'Private and local addresses are not allowed')

  try {
    const r = await get(target.toString())
    res.statusCode = r.status
    res.setHeader('content-type', r.type || 'text/html; charset=utf-8')
    res.setHeader('x-final-url', r.finalUrl)
    res.setHeader('cache-control', 'no-store')
    if (r.retryAfter) res.setHeader('retry-after', r.retryAfter)
    res.end(r.body)
  } catch (e) {
    send(502, `Could not fetch ${target}: ${e.cause?.code || e.message}`)
  }
}

export default function proxyPlugin() {
  const mount = (server) => {
    server.middlewares.use('/__proxy', (req, res, next) => handle(req, res).catch(next))
  }
  return {
    name: 'chapterly-proxy',
    configureServer: mount,
    configurePreviewServer: mount
  }
}
