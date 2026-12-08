import React from 'react';
import { Link } from 'react-router-dom';

// What is kept, and for how long, follows the mobile app's own lines in
// mobile/src/constants/retention.ts. The paragraph about Anthropic is the
// consent screen's text in mobile/src/constants/ai-consent.ts. Change them
// together, and check backend/server.py before changing any of them.
export default function Privacy() {
  return (
    <div className="min-h-screen lovli-noise bg-lovli-bg px-4 py-10">
      <div className="mx-auto w-full max-w-2xl" data-testid="privacy-page">
        <Link to="/" className="mb-6 inline-flex items-center gap-2">
          <span className="font-display text-lg font-semibold tracking-tight text-lovli-text">
            Lovli
          </span>
        </Link>
        <div className="lovli-glass rounded-2xl p-6">
          <h1 className="font-display text-[22px] font-semibold text-lovli-text">Privacy</h1>
          <p className="mt-1 text-[12px] text-lovli-text-muted" data-testid="privacy-last-updated">
            Last updated 8 December 2026
          </p>
          <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-lovli-text-soft">
            <p>Lovli is built and run by Aman Dwivedi.</p>
            <p>
              Lovli is built to help you communicate better, not pretend to be someone else. We
              take privacy seriously and design with your comfort in mind.
            </p>
            <p>
              Lovli uses AI from Anthropic. When you ask for help, the chat you share, any
              screenshots, and your notes about that person are sent to Anthropic to write your
              reply. Nothing is sent until you ask.
            </p>
            <p>Here is each kind of thing you share, and what happens to it.</p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Screenshots you upload
            </h2>
            <p>Used to read the chat and write your replies. Not saved by Lovli.</p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Messages you paste or type
            </h2>
            <p>Used to write your replies. Kept with your reply history until you delete it.</p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Replies Lovli writes
            </h2>
            <p>
              Shown to you and kept in your reply history. Kept until you delete your reply
              history.
            </p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Ask Lovli conversations
            </h2>
            <p>
              Kept on your phone so you can come back to them. Delete any time. They stay on
              your phone until you log out or delete them. Your latest one stays with your
              account.
            </p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              People notes
            </h2>
            <p>
              Private to your account. Only what you add or choose to keep is saved. Kept until
              you delete it.
            </p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              How you write
            </h2>
            <p>
              Replies you copy or edit, used to match your style. Pause or reset any time. Kept
              until you reset it or delete your data.
            </p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Account data
            </h2>
            <p>
              We store your name and email address. If you sign in with a password, we store it
              only as a hash, never as plain text. If you sign in with Google, we store your
              Google account ID and the link to your Google profile picture.
            </p>
            <p>
              We also store your plan, how many replies you have used today, when you joined and
              when you last signed in, and your settings: platform, reply style, language, time
              zone, goal, dating preference, notification choices and app lock. We store whether
              you agreed to send your content to Anthropic, and when. If you join the Premium
              waitlist, your email address is kept on that list.
            </p>
            <p>
              The app sends basic usage events (which screens and features are used) to our
              analytics provider, PostHog. These carry your user id and plan, never your chats,
              screenshots or replies.
            </p>
            <p>We never sell your data.</p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Deleting your data
            </h2>
            <p>
              In the app, open Settings, then What Lovli keeps. There you can delete your reply
              history or all your saved data. To delete your account, open Settings and choose
              Delete account. Your account, every person, saved result and chat thread are
              deleted from Lovli’s database.
            </p>
            <h2 className="font-display text-base font-semibold text-lovli-text pt-2">
              Contact
            </h2>
            <p>Questions or requests? Reach out at hello@lovli.in.</p>
          </div>
          <div className="mt-5 text-sm">
            <Link to="/" className="text-lovli-text-muted hover:text-lovli-text underline">
              Back to Lovli
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
