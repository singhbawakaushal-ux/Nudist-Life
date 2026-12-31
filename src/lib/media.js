const VIDEO_RE = /\.(mp4|webm|mov|m4v|ogv)$/i

export function isVideoSrc(src) {
  return typeof src === 'string' && VIDEO_RE.test(src.split('?')[0])
}

export function isVideoItem(item) {
  if (!item) return false
  if (item.type === 'video') return true
  return isVideoSrc(item.src) || isVideoSrc(item.name)
}
