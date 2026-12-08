import React from 'react';
import { Link } from 'react-router-dom';
import Wordmark from '@/components/Wordmark';
import { CONTACT_EMAIL } from '@/lib/contact';

// The whole of Lovli on the web, apart from Terms and Privacy. The product is
// the mobile app. This page says so and offers no way to sign in.
export default function Landing() {
  return (
    <div className="lovli-page flex flex-col bg-lovli-bg px-6">
      <div
        className="mx-auto flex w-full max-w-[560px] flex-1 flex-col"
        data-testid="landing-page"
      >
        <header className="pt-6 sm:pt-10">
          <Wordmark size={30} />
        </header>

        <main className="flex flex-1 flex-col justify-center py-12">
          <h1 className="lovli-brand-face lovli-headline text-lovli-text">
            Less overthinking.{' '}
            <br />
            <span className="text-lovli-brand">More connecting.</span>
          </h1>
          <p className="mt-4 text-[18px] font-semibold leading-[25px] text-lovli-text">
            Your personal dating coach.
          </p>

          <div
            className="mt-8 rounded-[18px] border border-lovli-border bg-lovli-surface p-5"
            data-testid="landing-notice"
          >
            <p className="text-[16px] font-semibold leading-6 text-lovli-text">
              Lovli is moving to a mobile app. It’s coming soon.
            </p>
            <p className="mt-1 text-[15px] leading-[22.5px] text-lovli-text-secondary">
              Already have an account? It will work in the app.
            </p>
          </div>
        </main>

        <footer className="border-t border-lovli-border py-4">
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6">
            <Link to="/terms" className="lovli-link" data-testid="landing-terms-link">
              Terms
            </Link>
            <Link to="/privacy" className="lovli-link" data-testid="landing-privacy-link">
              Privacy
            </Link>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="lovli-link"
              data-testid="landing-contact-link"
            >
              {CONTACT_EMAIL}
            </a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
