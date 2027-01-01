const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v'])

export const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]

export const MAX_IMAGE = 20 * 1024 * 1024
export const MAX_VIDEO = 80 * 1024 * 1024

export function cleanFolder(value) {
  const folder = String(value || '').trim().replace(/\s+/g, ' ')
  if (!folder || folder.length > 40) return ''
  if (folder === '.' || folder === '..' || /[\\/]/.test(folder)) return ''
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'’-]*$/u.test(folder)) return ''
  return folder
}

export function cleanName(value) {
  const base = String(value || 'photo').split(/[/\\]/).pop().replace(/[^\p{L}\p{N}._ -]+/gu, '').trim()
  return base || 'photo'
}

export function cleanPerson(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 40)
}

export function fileKind(name) {
  const ext = `.${String(name || '').split('.').pop()}`.toLowerCase()
  if (VIDEO_EXT.has(ext)) return 'video'
  if (IMAGE_EXT.has(ext)) return 'image'
  return ''
}

export function parseUploadMeta(payload) {
  let data = payload
  if (typeof payload === 'string') {
    try {
      data = JSON.parse(payload)
    } catch {
      data = null
    }
  }
  const folder = cleanFolder(data?.folder)
  const name = cleanName(data?.name)
  const addedBy = cleanPerson(data?.addedBy)
  const kind = fileKind(name)
  if (!folder || !kind) return null
  return { folder, name, addedBy, kind }
}
