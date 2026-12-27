/**
 * Numéros MAURITANIENS uniquement, normalisés au format 222XXXXXXXX.
 * Formats acceptés : 22334455 · 22 33 44 55 · +222 22 33 44 55 ·
 * 00222 22334455 · 222 22334455. Le numéro commence par 2, 3 ou 4.
 */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D+/g, '');
  if (digits.length === 13 && digits.startsWith('00222')) digits = digits.slice(5);
  else if (digits.length === 11 && digits.startsWith('222')) digits = digits.slice(3);
  return /^[234]\d{7}$/.test(digits) ? '222' + digits : null;
}

/** 22222334455 → « +222 22 33 44 55 ». */
export function formatPhone(phone: string): string {
  const m = /^222(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+222 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : '+' + phone;
}
