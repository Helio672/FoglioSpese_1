export function parseEuroToCents(input: string, options: { allowZero?: boolean } = {}): number | null {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const euros = Number(normalized);
  if (!Number.isFinite(euros) || (options.allowZero ? euros < 0 : euros <= 0)) {
    return null;
  }
  return Math.round(euros * 100);
}

export function formatEuroFromCents(cents: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

/** Quantità decimale positiva (es. "12,5"), con al massimo 8 decimali. `null` se non valida. */
export function parseQuantity(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,8})?$/.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatQuantity(quantity: number): string {
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 8 }).format(quantity);
}
