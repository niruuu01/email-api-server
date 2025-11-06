export type PreferredPrinter = { address: string; name?: string };

const KEY = 'preferredBluetoothPrinter';

export function getPreferredPrinter(): PreferredPrinter | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.address === 'string') {
      return parsed as PreferredPrinter;
    }
    return null;
  } catch {
    return null;
  }
}

export function setPreferredPrinter(printer: PreferredPrinter): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(printer));
  } catch {}
}

export function clearPreferredPrinter(): void {
  try { localStorage.removeItem(KEY); } catch {}
}