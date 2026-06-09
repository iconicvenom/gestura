import { useState, useCallback } from 'react'

const buttonStyle = {
  background: 'transparent',
  border: '0.5px solid rgba(255,255,255,0.1)',
  color: 'rgba(255,255,255,0.45)',
  padding: '6px 14px',
  borderRadius: '8px',
  fontSize: '13px',
  cursor: 'pointer',
  transition: 'background 0.15s',
}

export default function Controls({ caption, isPaused, onTogglePause, onClear }) {
  const [copyLabel, setCopyLabel] = useState('Copy')

  const handleCopy = useCallback(async () => {
    if (!caption) return
    try {
      await navigator.clipboard.writeText(caption)
      setCopyLabel('Copied!')
      setTimeout(() => setCopyLabel('Copy'), 2000)
    } catch {
      // Clipboard unavailable
    }
  }, [caption])

  const handleSpeak = useCallback(() => {
    if (!caption) return
    const utterance = new SpeechSynthesisUtterance(caption)
    utterance.rate = 0.9
    window.speechSynthesis.speak(utterance)
  }, [caption])

  const handleMouseEnter = (e) => {
    e.currentTarget.style.background = 'rgba(255,255,255,0.06)'
  }

  const handleMouseLeave = (e) => {
    e.currentTarget.style.background = 'transparent'
  }

  return (
    <>
      <button
        type="button"
        style={buttonStyle}
        onClick={onClear}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        Clear
      </button>
      <button
        type="button"
        style={buttonStyle}
        onClick={handleCopy}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {copyLabel}
      </button>
      <button
        type="button"
        style={buttonStyle}
        onClick={onTogglePause}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {isPaused ? 'Resume' : 'Pause'}
      </button>
      <button
        type="button"
        style={buttonStyle}
        onClick={handleSpeak}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        Speak
      </button>
    </>
  )
}
