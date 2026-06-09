import { useEffect, useRef, useState, useCallback } from 'react'

const GEMINI_DEBOUNCE_MS = 2000
const MIN_SIGNS_FOR_CAPTION = 2

export function useGemini(signBuffer, isPaused, onBufferFlush) {
  const [caption, setCaption] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [captionHistory, setCaptionHistory] = useState([])

  const lastFlushedBufferRef = useRef('')
  const signBufferRef = useRef(signBuffer)
  const isPausedRef = useRef(isPaused)

  signBufferRef.current = signBuffer
  isPausedRef.current = isPaused

  const callGemini = useCallback(
    async (buffer) => {
      if (!buffer.length || isPausedRef.current) return

      const bufferKey = buffer.join(',')
      if (bufferKey === lastFlushedBufferRef.current) return

      setIsLoading(true)

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `You are a real-time ASL interpreter assistant. The user will give you a sequence of ASL signs detected by a webcam classifier. Convert them into one single natural, fluent English sentence or phrase. Be concise. Output only the sentence, nothing else. No extra explanation, no punctuation notes, no preamble. Signs detected: ${buffer.join(', ')}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 150,
              },
            }),
          },
        )

        const data = await response.json()

        if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
          const newCaption = data.candidates[0].content.parts[0].text.trim()
          lastFlushedBufferRef.current = bufferKey
          setCaption(newCaption)
          setCaptionHistory((prev) => [
            { text: newCaption, timestamp: new Date() },
            ...prev.slice(0, 9),
          ])
          onBufferFlush?.()
        } else {
          setError('gemini_error')
        }
      } catch {
        setError('gemini_error')
      } finally {
        setIsLoading(false)
      }
    },
    [onBufferFlush],
  )

  useEffect(() => {
    if (isPaused || signBuffer.length < MIN_SIGNS_FOR_CAPTION) return

    const timer = setTimeout(() => {
      callGemini(signBufferRef.current)
    }, GEMINI_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [signBuffer, isPaused, callGemini])

  useEffect(() => {
    if (!isPaused && signBuffer.length >= 20) {
      callGemini(signBuffer)
    }
  }, [signBuffer, isPaused, callGemini])

  const clearError = useCallback(() => setError(null), [])

  const clearCaptions = useCallback(() => {
    setCaption('')
    setIsLoading(false)
    setError(null)
    lastFlushedBufferRef.current = ''
  }, [])

  return { caption, isLoading, error, captionHistory, callGemini, clearError, clearCaptions }
}
