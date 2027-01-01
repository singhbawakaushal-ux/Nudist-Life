import { upload } from '@vercel/blob/client'

function fileKind(name) {
  return /\.(mp4|webm|mov|m4v)$/i.test(name) ? 'video' : 'image'
}

export async function readGalleryMode() {
  try {
    const res = await fetch('/api/gallery/mode', { cache: 'no-store' })
    if (!res.ok) return { storage: 'local', ready: true }
    return res.json()
  } catch {
    return { storage: 'local', ready: true }
  }
}

export async function uploadGalleryFiles({ files, folder, addedBy }) {
  const mode = await readGalleryMode()
  if (mode.storage === 'blob') {
    if (!mode.ready) throw new Error('Photo storage is not connected on Vercel yet.')
    const items = []
    for (const file of files) {
      const id = crypto.randomUUID()
      const pathname = `gallery/files/${id}`
      const payload = JSON.stringify({ folder, addedBy, name: file.name })
      const blob = await upload(pathname, file, {
        access: 'public',
        handleUploadUrl: '/api/gallery/upload',
        clientPayload: payload,
        multipart: file.size > 8 * 1024 * 1024,
        contentType: file.type || undefined,
      })
      const recorded = await fetch('/api/gallery/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pathname: blob.pathname,
          folder,
          addedBy,
          name: file.name,
        }),
      })
      const data = await recorded.json().catch(() => ({}))
      if (!recorded.ok) throw new Error(data.error || 'The gallery could not save that file.')
      items.push(data.item || { src: blob.url, name: file.name, folder, type: fileKind(file.name) })
    }
    return { added: items.length, items }
  }

  const body = new FormData()
  body.set('folder', folder)
  body.set('addedBy', addedBy)
  for (const file of files) body.append('files', file)
  const res = await fetch('/api/gallery/upload', { method: 'POST', body })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'The upload did not finish.')
  return data
}
