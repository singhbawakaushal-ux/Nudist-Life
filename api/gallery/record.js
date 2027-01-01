import { head, put } from '@vercel/blob'
import { parseUploadMeta } from '../../server/galleryRules.js'

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body)
  return {}
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' })
    return
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(503).json({ error: 'Photo storage is not connected on Vercel yet.' })
    return
  }

  try {
    const body = readBody(req)
    const meta = parseUploadMeta(body)
    const pathname = String(body.pathname || '')
    if (!meta || !/^gallery\/files\/[a-zA-Z0-9-]+$/.test(pathname)) {
      res.status(400).json({ error: 'That upload is not allowed.' })
      return
    }
    const blob = await head(pathname)
    const id = pathname.split('/').pop()
    const item = {
      src: blob.url,
      name: meta.name,
      folder: meta.folder,
      order: Date.now(),
    }
    if (meta.addedBy) item.addedBy = meta.addedBy
    if (meta.kind === 'video') item.type = 'video'
    await put(`gallery/meta/${id}.json`, JSON.stringify(item), {
      access: 'public',
      addRandomSuffix: false,
      contentType: 'application/json',
      allowOverwrite: true,
    })
    res.status(200).json({ item })
  } catch (error) {
    res.status(400).json({ error: error.message || 'The gallery could not save that file.' })
  }
}
