import React from 'react';
import { Link } from 'react-router-dom';
import Wordmark from '@/components/Wordmark';

// The frame Terms and Privacy share: the wordmark, one white card with the
// heading and the date, and the way back. The words are passed in by the page.
export default function LegalLayout({ title, lastUpdated, testId, backLabel, children }) {
  return (
    <div className="lovli-page bg-lovli-bg px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl" data-testid={`${testId}-page`}>
        <Link to="/" aria-label="Lovli" className="mb-4 inline-flex min-h-[44px] items-center">
          <Wordmark size={26} />
        </Link>
        <div className="rounded-[20px] border border-lovli-border bg-lovli-surface p-5 sm:p-8">
          <h1 className="text-[30px] font-bold leading-9 tracking-[-0.01em] text-lovli-text">
            {title}
          </h1>
          <p
            className="mt-1 text-[13px] leading-[18.5px] text-lovli-text-secondary"
            data-testid={`${testId}-last-updated`}
          >
            {lastUpdated}
          </p>
          <div className="lovli-legal mt-5">{children}</div>
          <div className="mt-5">
            <Link to="/" className="lovli-link">
              {backLabel}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
