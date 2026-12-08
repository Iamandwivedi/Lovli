import React from 'react';

// The wordmark: "Lovli" in Fraunces Semibold followed by a cobalt full stop.
// Same mark as the app (mobile/src/components/Wordmark.tsx). Smallest size 22.
const MIN_SIZE = 22;

export default function Wordmark({ size = 26 }) {
  const fontSize = Math.max(MIN_SIZE, size);
  return (
    <span
      className="lovli-brand-face inline-block text-lovli-text"
      style={{ fontSize, lineHeight: 1.12, letterSpacing: '-0.01em' }}
      role="img"
      aria-label="Lovli"
      data-testid="lovli-mark"
    >
      Lovli<span className="text-lovli-brand">.</span>
    </span>
  );
}
