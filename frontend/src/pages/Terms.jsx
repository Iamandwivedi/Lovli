import React from 'react';
import LegalLayout from '@/components/LegalLayout';

export default function Terms() {
  return (
    <LegalLayout
      title="Terms"
      lastUpdated="Last updated 8 December 2026"
      testId="terms"
      backLabel="Back to Lovli"
    >
      <p>
        By using Lovli you agree to use the product respectfully. Lovli is a writing
        assistant designed to help you communicate better. It is not designed for
        manipulation, harassment, or impersonation.
      </p>
      <h2>Who can use Lovli</h2>
      <p>You must be 18 or older to use Lovli.</p>
      <h2>Acceptable use</h2>
      <p>
        Don’t use Lovli to deceive, harass, or threaten anyone. Don’t generate content
        that targets minors or violates anyone’s safety. Be a decent human.
      </p>
      <h2>AI suggestions</h2>
      <p>
        Lovli’s replies are AI-generated suggestions. Sending one is always your call.
        Edit anything that doesn’t feel right.
      </p>
      <h2>Limits</h2>
      <p>
        The free plan includes 10 replies a day. Each set of replies, each Ask Lovli
        answer and each tool result uses one. Premium gives you unlimited replies. It
        isn’t open yet.
      </p>
      <h2>Changes</h2>
      <p>
        We may update these terms as Lovli evolves. We’ll let you know when material
        changes happen.
      </p>
    </LegalLayout>
  );
}
