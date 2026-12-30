export function Progress({ value }: { value: number }) {
  const percent = Math.max(0, Math.min(100, value))
  return (
    <div
      className="track"
      role="meter"
      aria-label="进度"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div style={{ width: percent + '%' }} />
    </div>
  )
}
