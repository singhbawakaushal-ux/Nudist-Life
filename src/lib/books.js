export function flattenChapters(book) {
  return (book?.sections || []).flatMap((section) =>
    (section.chapters || []).map((chapter) => ({
      ...chapter,
      sectionId: section.id,
      sectionTitle: section.title,
    })),
  )
}

export function chapterCount(book) {
  return flattenChapters(book).length
}

const WORDS_PER_MINUTE = 220

export function readingTimeLabel(book) {
  const words = book?.words || flattenChapters(book).reduce((sum, chapter) => sum + (chapter.words || 0), 0)
  if (!words) return ''
  const minutes = Math.max(5, Math.round(words / WORDS_PER_MINUTE / 5) * 5)
  if (minutes < 60) return `about ${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!rest) return `about ${hours} hr`
  return `about ${hours} hr ${rest} min`
}

export function encodePublicPath(filePath) {
  const clean = String(filePath || '').replace(/^\/+/, '')
  if (!clean) return '/'
  return `/${clean.split('/').map(encodeURIComponent).join('/')}`
}

export function findBook(books, bookId) {
  return books.find((book) => book.id === bookId)
}

export function splitChapterTitle(title) {
  const match = String(title || '').match(/^(Chapter\s+\d+)\s+(.+)$/i)
  if (!match) return { lead: title, tail: '' }
  return { lead: match[1], tail: match[2] }
}
