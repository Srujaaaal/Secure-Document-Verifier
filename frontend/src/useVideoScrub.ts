import { useEffect, useRef, useState } from 'react'

const clamp = (value: number, min: number, max: number) => {
  return Math.min(max, Math.max(min, value))
}

export function useVideoScrub(videoUrl: string) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return

    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return

    const syncVideoToScroll = () => {
      const total = Math.max(document.body.scrollHeight - window.innerHeight, 1)
      const nextProgress = clamp(window.scrollY / total, 0, 1)
      setProgress(nextProgress)

      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        return
      }

      const nextTime = nextProgress * video.duration
      if (Math.abs(video.currentTime - nextTime) > 0.05) {
        video.currentTime = nextTime
      }

      const ratio = window.devicePixelRatio || 1
      const width = Math.max(window.innerWidth * ratio, 1)
      const height = Math.max(window.innerHeight * ratio, 1)
      canvas.width = width
      canvas.height = height
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
    }

    video.src = videoUrl
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.loop = false
    video.addEventListener('loadedmetadata', () => setIsReady(true))
    video.addEventListener('canplay', syncVideoToScroll)
    video.addEventListener('seeked', syncVideoToScroll)
    window.addEventListener('scroll', syncVideoToScroll, { passive: true })
    window.addEventListener('resize', syncVideoToScroll)

    syncVideoToScroll()

    return () => {
      video.removeAttribute('src')
      video.load()
      window.removeEventListener('scroll', syncVideoToScroll)
      window.removeEventListener('resize', syncVideoToScroll)
    }
  }, [videoUrl])

  return { canvasRef, videoRef, isReady, progress }
}
