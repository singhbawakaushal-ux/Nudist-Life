import { handleUpload } from '@vercel/blob/client'
import { ALLOWED_TYPES, MAX_VIDEO, parseUploadMeta } from '../../server/galleryRules.js'

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body)
  return {}
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use the gallery form to add photos.' })
    return
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(503).json({ error: 'Photo storage is not connected on Vercel yet.' })
    return
  }

  try {
    const jsonResponse = await handleUpload({
      body: readBody(req),
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const meta = parseUploadMeta(clientPayload)
        if (!meta || !pathname.startsWith('gallery/files/')) {
          throw new Error('That upload is not allowed.')
        }
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: meta.kind === 'video' ? MAX_VIDEO : 20 * 1024 * 1024,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify(meta),
        }
      },
    })
    res.status(200).json(jsonResponse)
  } catch (error) {
    res.status(400).json({ error: error.message || 'The upload did not finish.' })
  }
}
