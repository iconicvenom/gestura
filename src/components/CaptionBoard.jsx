import { motion } from 'framer-motion'

export default function CaptionBoard({
  caption,
  signBuffer,
  modelReady,
  isGeminiLoading,
}) {
  const boardText = caption || (signBuffer.length > 0 ? signBuffer.join(' ') : '')

  return (
    <div
      style={{
        flexShrink: 0,
        minHeight: '108px',
        background: '#080808',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        padding: '14px 24px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div
        style={{
          fontSize: '9px',
          letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.22)',
          textTransform: 'uppercase',
        }}
      >
        Caption
      </div>

      <div
        style={{
          flex: 1,
          minHeight: '48px',
          display: 'flex',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '6px',
        }}
      >
        {!modelReady && (
          <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: '16px', fontStyle: 'italic' }}>
            Loading model...
          </span>
        )}

        {modelReady && !boardText && !isGeminiLoading && (
          <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '16px', fontStyle: 'italic' }}>
            Signed words will appear here...
          </span>
        )}

        {modelReady && caption && (
          <motion.span
            key={caption}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
              color: '#f5f5f5',
              fontSize: '18px',
              fontWeight: 500,
              lineHeight: 1.45,
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            }}
          >
            {caption}
          </motion.span>
        )}

        {modelReady && signBuffer.length > 0 &&
          signBuffer.map((sign, index) => (
            <motion.span
              key={`${sign}-${index}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                color: index === signBuffer.length - 1 ? '#ffffff' : 'rgba(255,255,255,0.55)',
                fontSize: '18px',
                fontWeight: index === signBuffer.length - 1 ? 600 : 400,
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              }}
            >
              {sign}
            </motion.span>
          ))}

        {modelReady && isGeminiLoading && (
          <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '14px' }}>forming sentence...</span>
        )}
      </div>
    </div>
  )
}
