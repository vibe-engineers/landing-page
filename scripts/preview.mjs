import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import sirv from 'sirv'

const { values } = parseArgs({
  options: {
    host: { type: 'string', short: 'H' },
    port: { type: 'string', short: 'p' },
    quiet: { type: 'boolean', short: 'q' },
    slides: { type: 'string' },
  },
})
const host = values.host ?? process.env.HOST ?? 'localhost'
const port = Number(values.port ?? process.env.PORT ?? 8080)
// Rebuilds change asset names and HTML sizes while the local preview is running.
const previewOptions = { dev: true }
const serveFile = sirv(
  fileURLToPath(new URL('../build/', import.meta.url)),
  previewOptions
)

// Serving the archive on the homepage origin lets both previews use one model cache.
const serveSlides = values.slides && sirv(values.slides, previewOptions)

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  if (serveSlides && /^\/presentation(?:[/?]|$)/.test(req.url)) {
    req.url = '/' + req.url.slice('/presentation'.length).replace(/^\//, '')
    serveSlides(req, res, () => {
      const path = req.url.split('?', 1)[0]
      if (/^\/(?:art|assets|fonts|licenses)(?:\/|$)|\.[^/]+$/.test(path)) {
        res.writeHead(404).end()
        return
      }
      req.url = '/en.html'
      serveFile(req, res)
    })
    return
  }

  serveFile(req, res, () => {
    let pathname
    try {
      pathname = decodeURIComponent(req.url.split('?', 1)[0])
    } catch {
      res.writeHead(400).end()
      return
    }

    if (
      pathname.startsWith('/_next/static/') ||
      pathname.startsWith('/images/')
    ) {
      res.writeHead(404).end()
      return
    }

    req.url = pathname.startsWith('/zh/') ? '/zh.html' : '/en.html'
    serveFile(req, res)
  })
})

server.listen(port, host, () => {
  if (!values.quiet) {
    const hostname = host.includes(':') ? `[${host}]` : host
    console.log(
      `Preview available at http://${hostname}:${server.address().port}`
    )
  }
})
