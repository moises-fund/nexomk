export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M5 8h9l8 20h-9L5 8Z" fill="currentColor" />
        <path d="M22 8h9l-8 20h-9l8-20Z" fill="currentColor" opacity=".68" />
      </svg>
      {!compact && (
        <span>
          Nexo <b>MK</b>
        </span>
      )}
    </div>
  );
}
