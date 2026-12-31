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
