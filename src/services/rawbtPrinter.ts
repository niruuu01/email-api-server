import { Capacitor } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';

type PrintType = 'kot' | 'bill';

function stringToBytes(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    bytes.push(str.charCodeAt(i) & 0xff);
  }
  return new Uint8Array(bytes);
}

function buildEscPos(content: string, type: PrintType): Uint8Array {
  // Build a minimal ESC/POS sequence: initialize, plain text content, feed and cut
  const header = new Uint8Array([0x1B, 0x40]); // ESC @ init
  const body = stringToBytes(content); // do not sanitize; preserve raw bytes/newlines
  const footer = new Uint8Array([0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x00]); // feed + partial cut
  const out = new Uint8Array(header.length + body.length + footer.length);
  out.set(header, 0);
  out.set(body, header.length);
  out.set(footer, header.length + body.length);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  // Avoid stack overflow on large arrays by chunking
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  // btoa available in WebView
  return btoa(binary);
}

class RawBTPrinterService {
  async isAvailable(): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android') return false;
    try {
      const can = await AppLauncher.canOpenUrl({ url: 'rawbt://print' });
      return !!can?.value;
    } catch {
      // Fallback: try resolving via intent by attempting a benign start and catching errors
      return true; // assume available; actual send will fail if not
    }
  }

  async printContent(content: string, type: PrintType): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android') return false;
    try {
      const bytes = buildEscPos(content, type);
      const b64 = bytesToBase64(bytes);

      // First: try direct action intent with explicit package to avoid chooser
      const intentShim = (window as any)?.cordova?.plugins?.webintent || (window as any)?.plugins?.webintent;
      const base64Payload = `base64,${b64}`;
      if (intentShim?.startActivity) {
        await new Promise<void>((resolve, reject) => {
          intentShim.startActivity(
            {
              action: 'ru.a402d.rawbtprinter.action.PRINT_RAWBT',
              package: 'ru.a402d.rawbtprinter',
              extras: {
                'ru.a402d.rawbtprinter.extra.DATA': base64Payload
              }
            },
            () => resolve(),
            (e: any) => reject(e)
          );
        });
        return true;
      }

      // Second: use intent:// with scheme and package to force RawBT
      const intentUrl = `intent://print?data=${encodeURIComponent(b64)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
      await AppLauncher.openUrl({ url: intentUrl });
      return true;
    } catch (err) {
      console.warn('[RawBT] Print via intent failed', err);
      // Fallback: Cordova WebIntent if available
      try {
        const intentShim = (window as any)?.cordova?.plugins?.webintent || (window as any)?.plugins?.webintent;
        if (intentShim?.startActivity) {
          const bytes = buildEscPos(content, type);
          const b64 = bytesToBase64(bytes);
          const base64Payload = `base64,${b64}`;
          await new Promise<void>((resolve, reject) => {
            intentShim.startActivity(
              {
                action: 'ru.a402d.rawbtprinter.action.PRINT_RAWBT',
                package: 'ru.a402d.rawbtprinter',
                extras: {
                  'ru.a402d.rawbtprinter.extra.DATA': base64Payload
                }
              },
              () => resolve(),
              (e: any) => reject(e)
            );
          });
          return true;
        }
      } catch (e2) {
        console.warn('[RawBT] Cordova WebIntent fallback failed', e2);
      }
      // Last resort: rawbt://print (may trigger browser chooser if RawBT not registered)
      try {
        const bytes = buildEscPos(content, type);
        const b64 = bytesToBase64(bytes);
        const url = `rawbt://print?data=${encodeURIComponent(b64)}&encoding=base64`;
        await AppLauncher.openUrl({ url });
        return true;
      } catch {}
      return false;
    }
  }

  // Print ESC/POS lines (parity with QZ/native/mobile generators)
  async printEscPos(lines: string[]): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android') return false;
    try {
      const payload = lines.map(l => l + '\r\n').join('');
      const bytes = buildEscPos(payload, 'bill');
      const b64 = bytesToBase64(bytes);

      // Prefer direct intent to RawBT to avoid app chooser
      const intentShim = (window as any)?.cordova?.plugins?.webintent || (window as any)?.plugins?.webintent;
      const base64Payload = `base64,${b64}`;
      if (intentShim?.startActivity) {
        await new Promise<void>((resolve, reject) => {
          intentShim.startActivity(
            {
              action: 'ru.a402d.rawbtprinter.action.PRINT_RAWBT',
              package: 'ru.a402d.rawbtprinter',
              extras: {
                'ru.a402d.rawbtprinter.extra.DATA': base64Payload
              }
            },
            () => resolve(),
            (e: any) => reject(e)
          );
        });
        return true;
      }

      const intentUrl = `intent://print?data=${encodeURIComponent(b64)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
      await AppLauncher.openUrl({ url: intentUrl });
      return true;
    } catch (err) {
      console.warn('[RawBT] printEscPos failed, trying rawbt:// scheme', err);
      try {
        const payload = lines.map(l => l + '\r\n').join('');
        const bytes = buildEscPos(payload, 'bill');
        const b64 = bytesToBase64(bytes);
        const url = `rawbt://print?data=${encodeURIComponent(b64)}&encoding=base64`;
        await AppLauncher.openUrl({ url });
        return true;
      } catch {}
      return false;
    }
  }
}

let rawbtService: RawBTPrinterService | null = null;

export function getRawBTPrinter(): RawBTPrinterService {
  if (!rawbtService) rawbtService = new RawBTPrinterService();
  return rawbtService;
}

export async function isRawBTAvailable(): Promise<boolean> {
  const s = getRawBTPrinter();
  return s.isAvailable();
}