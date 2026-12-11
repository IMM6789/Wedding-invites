// Environment settings, read in one place.

export const config = {
  appUrl: () => (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  messagingLimit: () => Math.max(1, parseInt(process.env.MESSAGING_LIMIT || '250', 10) || 250),
  messenger: () => (process.env.MESSENGER === 'whatsapp' ? 'whatsapp' : 'fake') as 'whatsapp' | 'fake',
  operatorPhones: () =>
    (process.env.OPERATOR_PHONES || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  authSecret: () => {
    const s = process.env.AUTH_SECRET;
    if (s && s.length >= 16) return s;
    if (process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET must be set (at least 16 characters).');
    return 'dev-only-secret-not-for-production';
  },
  /** Show login codes on screen: only with the fake messenger outside production. */
  showDevCodes: () => process.env.MESSENGER !== 'whatsapp' && process.env.NODE_ENV !== 'production',
};
