// Phone numbers are stored as E.164. South Africa (+27) is the default country.

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

export function normalizePhone(input: string): PhoneResult {
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: false, error: 'Phone number is missing' };
  if (/[^\d\s+()\-.\/]/.test(raw)) return { ok: false, error: 'Phone number has letters or symbols in it' };
  let digits = raw.replace(/\D/g, '');
  const plus = raw.startsWith('+');

  if (!plus && digits.startsWith('00')) digits = digits.slice(2); // 0027 82 ...
  else if (!plus && digits.startsWith('0')) digits = '27' + digits.slice(1); // 082 ...
  else if (!plus && digits.length === 9 && /^[678]/.test(digits)) digits = '27' + digits; // 82 ... (leading 0 lost in a spreadsheet)

  // "+27 (0)82 ..." written with the trunk zero kept.
  if (digits.startsWith('270') && digits.length === 12) digits = '27' + digits.slice(3);

  if (digits.startsWith('27')) {
    // SA numbers: +27 then 9 digits; mobiles start 6, 7 or 8.
    if (digits.length !== 11) return { ok: false, error: 'South African numbers have 10 digits (082 123 4567)' };
    if (!/^27[1-8]/.test(digits)) return { ok: false, error: 'Not a valid South African number' };
    return { ok: true, e164: '+' + digits };
  }
  if (digits.length < 8 || digits.length > 15) return { ok: false, error: 'Not a valid phone number' };
  return { ok: true, e164: '+' + digits };
}

/** "+27825550101" → "082 555 0101"; other countries stay in E.164. */
export function displayPhone(e164: string): string {
  const m = /^\+27(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}
