import Controls from './Controls'

function Badge({ label, active, activeColor }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        fontSize: '11px',
        color: 'rgba(255,255,255,0.35)',
        padding: '3px 10px',
        borderRadius: '20px',
        background: 'rgba(255,255,255,0.04)',
        border: '0.5px solid rgba(255,255,255,0.07)',
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: active ? activeColor : '#2a2a2a',
        }}
      />
      {label}
    </div>
  )
}

export default function StatusBar({
  handsDetected,
  faceDetected,
  modelReady,
  caption,
  isPaused,
  onTogglePause,
  onClear,
  prediction,
  confidence,
}) {
  return (
    <div
      style={{
        height: '56px',
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: '0.5px solid rgba(255,255,255,0.06)',
        background: 'rgba(255,255,255,0.02)',
      }}
    >
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <Badge label="Hands" active={handsDetected} activeColor="#4ade80" />
        <Badge label="Face" active={faceDetected} activeColor="#fb923c" />
        <Badge label="Model" active={modelReady} activeColor="#60a5fa" />
        {prediction && prediction !== 'NOTHING' && (
          <span
            style={{
              fontSize: '11px',
              color: 'rgba(255,255,255,0.35)',
              padding: '3px 10px',
              borderRadius: '20px',
              background: 'rgba(96,165,250,0.08)',
              border: '0.5px solid rgba(96,165,250,0.2)',
            }}
          >
            {prediction} {confidence ? `${Math.round(confidence * 100)}%` : ''}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <Controls
          caption={caption}
          isPaused={isPaused}
          onTogglePause={onTogglePause}
          onClear={onClear}
        />
      </div>
    </div>
  )
}
