import mammoth from 'mammoth'
import { encodePublicPath } from './books'

const cache = new Map()

function polishHtml(html, filePath) {
  let next = html
  if (filePath.endsWith('Books/Naked Family/1.docx')) {
    next = next.replace(
      /<h3>\s*My best friend, Asher, and I had a school project to finish\.[\s\S]*?the usual teenage banter\.\s*Instead, Asher opened the door completely naked\.\s*<\/h3>/i,
      (match) => `<p>${match.replace(/^<h3>|<\/h3>$/gi, '')}</p>`,
    )
  }
  return next
}

export async function loadChapterHtml(filePath) {
  if (cache.has(filePath)) return cache.get(filePath)
  const response = await fetch(encodePublicPath(filePath), { cache: 'no-store' })
  if (!response.ok) throw new Error(`Failed to load chapter (${response.status})`)
  const arrayBuffer = await response.arrayBuffer()
  const { value } = await mammoth.convertToHtml({ arrayBuffer })
  const html = polishHtml(value, filePath)
  cache.set(filePath, html)
  return html
}

export function htmlToText(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function wordCount(html) {
  const text = htmlToText(html)
  return text ? text.split(/\s+/).length : 0
}
