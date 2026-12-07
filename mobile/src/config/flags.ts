// Lovli feature flags. Flat and obvious on purpose: no env wiring.

export const flags = {
  /**
   * Payments. While this is false, Premium shows the plans and prices and its
   * button joins the waitlist (decision 19). The trial button, its renewal
   * terms and the "Payment didn't go through" banner are drawn only when it
   * is true.
   *
   * No purchase flow exists yet, so turning this on today would show a trial
   * button that does nothing. It turns on in the change that adds payments.
   */
  PAYMENTS_ENABLED: false,
} as const;
