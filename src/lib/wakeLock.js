import { useEffect } from 'react'

export function useWakeLock(enabled) {
  useEffect(() => {
    if (!enabled || !navigator.wakeLock?.request) return undefined
    let lock = null
    let stopped = false

    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        lock = null
      }
    }

    const onVisible = () => {
      if (!stopped && document.visibilityState === 'visible') request()
    }

    request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release?.().catch(() => {})
    }
  }, [enabled])
}
