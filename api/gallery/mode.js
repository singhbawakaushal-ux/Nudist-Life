export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Use GET.' })
    return
  }
  res.status(200).json({
    storage: 'blob',
    ready: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  })
}
