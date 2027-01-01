import { list } from '@vercel/blob'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Use GET.' })
    return
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(200).json({ items: [] })
    return
  }

  try {
    const items = []
    let cursor
    do {
      const page = await list({ prefix: 'gallery/meta/', cursor, limit: 1000 })
      const metas = await Promise.all(
        page.blobs.map(async (blob) => {
          const response = await fetch(blob.url, { cache: 'no-store' })
          if (!response.ok) return null
          return response.json()
        }),
      )
      for (const item of metas) {
        if (item?.src && item?.name) items.push(item)
      }
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
    items.sort((a, b) => (a.order || 0) - (b.order || 0))
    res.status(200).json({ items })
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not load added photos.', items: [] })
  }
}
