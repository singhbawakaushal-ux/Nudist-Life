import fs from 'node:fs'
import path from 'node:path'

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v'])
const MAX_IMAGE = 20 * 1024 * 1024
const MAX_VIDEO = 80 * 1024 * 1024
const MAX_BODY = 90 * 1024 * 1024

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('That upload is too large.'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function cleanFolder(value) {
  const folder = String(value || '').trim().replace(/\s+/g, ' ')
  if (!folder || folder.length > 40) return ''
  if (folder === '.' || folder === '..' || /[\\/]/.test(folder)) return ''
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'’-]*$/u.test(folder)) return ''
  return folder
}

function cleanName(value) {
  const base = path.basename(String(value || 'photo')).replace(/[^\p{L}\p{N}._ -]+/gu, '').trim()
  return base || 'photo'
}

function cleanPerson(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 40)
}

function uniqueName(dir, filename) {
  const ext = path.extname(filename)
  const stem = path.basename(filename, ext) || 'photo'
  let candidate = `${stem}${ext}`
  let n = 2
  while (fs.existsSync(path.join(dir, candidate))) {
    candidate = `${stem}-${n}${ext}`
    n += 1
  }
  return candidate
}

function readCatalog(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function writeCatalog(file, catalog) {
  const folders = new Map()
  for (const item of catalog.items) {
    const id = item.folder || 'other'
    folders.set(id, (folders.get(id) || 0) + 1)
  }
  catalog.count = catalog.items.length
  catalog.generatedAt = Date.now()
  catalog.folders = [...folders.entries()]
    .sort((a, b) => {
      if (a[0] === 'other') return 1
      if (b[0] === 'other') return -1
      return a[0].localeCompare(b[0], undefined, { numeric: true })
    })
    .map(([id, count]) => ({
      id,
      label: id === 'other' ? 'Other' : id === 'face-5' ? 'Face 5' : id,
      count,
    }))
  fs.writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`)
}

async function handleUpload(req, res, root) {
  const catalogPath = path.join(root, 'content', 'photos.json')
  const photosRoot = path.join(root, 'content', 'photos')
  const body = await readBody(req)
  const request = new Request('http://localhost/api/gallery/upload', {
    method: 'POST',
    headers: { 'content-type': req.headers['content-type'] || '' },
    body,
  })
  const form = await request.formData()
  const folder = cleanFolder(form.get('folder'))
  const addedBy = cleanPerson(form.get('addedBy'))
  const files = form.getAll('files').filter((file) => file && typeof file.arrayBuffer === 'function')

  if (!folder) {
    send(res, 400, { error: 'Choose a folder, or type a new folder name.' })
    return
  }
  if (!files.length) {
    send(res, 400, { error: 'Choose at least one photo or video.' })
    return
  }
  if (files.length > 12) {
    send(res, 400, { error: 'Add up to 12 files at a time.' })
    return
  }

  for (const file of files) {
    const original = cleanName(file.name)
    const ext = path.extname(original).toLowerCase()
    const video = VIDEO_EXT.has(ext)
    const image = IMAGE_EXT.has(ext)
    if (!video && !image) {
      send(res, 400, { error: `${original} is not a photo or video the gallery can show.` })
      return
    }
    const limit = video ? MAX_VIDEO : MAX_IMAGE
    if (file.size > limit) {
      send(res, 400, { error: `${original} is too large.` })
      return
    }
  }

  const dir = path.join(photosRoot, folder)
  fs.mkdirSync(dir, { recursive: true })
  const catalog = readCatalog(catalogPath)
  let order = catalog.items.reduce((max, item) => Math.max(max, item.order || 0), 0)
  const added = []

  for (const file of files) {
    const original = cleanName(file.name)
    const ext = path.extname(original).toLowerCase()
    const video = VIDEO_EXT.has(ext)
    const filename = uniqueName(dir, original)
    const bytes = Buffer.from(await file.arrayBuffer())
    fs.writeFileSync(path.join(dir, filename), bytes)
    order += 1
    const item = {
      src: `/photos/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`,
      name: filename,
      order,
      folder,
    }
    if (addedBy) item.addedBy = addedBy
    if (video) item.type = 'video'
    catalog.items.push(item)
    added.push(item)
  }

  writeCatalog(catalogPath, catalog)
  send(res, 200, { added: added.length, items: added })
}

function attach(server, root) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0]
    if (url === '/api/gallery/mode') {
      send(res, 200, { storage: 'local', ready: true })
      return
    }
    if (url === '/api/gallery/items') {
      send(res, 200, { items: [] })
      return
    }
    if (url !== '/api/gallery/upload') {
      next()
      return
    }
    if (req.method !== 'POST') {
      send(res, 405, { error: 'Use the gallery form to add photos.' })
      return
    }
    try {
      await handleUpload(req, res, root)
    } catch (error) {
      send(res, error.status || 500, { error: error.message || 'The upload did not finish.' })
    }
  })
}

export function galleryUpload() {
  const root = process.cwd()
  return {
    name: 'gallery-upload',
    configureServer(server) {
      attach(server, root)
    },
    configurePreviewServer(server) {
      attach(server, root)
    },
  }
}
