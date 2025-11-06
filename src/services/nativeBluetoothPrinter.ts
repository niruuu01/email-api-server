import { Capacitor } from '@capacitor/core';
import { BluetoothSerial } from '@awesome-cordova-plugins/bluetooth-serial';
// Cordova global used by android permissions plugin
declare const cordova: any;
import { getPreferredPrinter, setPreferredPrinter } from '../utils/printerPreferences';

type PrintType = 'kot' | 'bill';

function bytesToString(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += String.fromCharCode(bytes[i]);
  }
  return result;
}

function stringToBytes(str: string): Uint8Array {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

// Map problematic symbols to plain ASCII so low-cost printers don't choke
function sanitizeAscii(input: string): string {
  return input
    .replace(/₹/g, 'Rs')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/[•]/g, '*')
    // Replace any remaining non-ASCII printable chars with a space
    .replace(/[^\x20-\x7E]/g, ' ');
}

// Convert all \n to CRLF for better compatibility with some SPP stacks
function toLF(input: string): string {
  return input.replace(/\r?\n/g, '\n');
}

// New: ESC/POS generator that understands simple style tags
function generateEscPosWithTags(content: string, type: PrintType): Uint8Array {
  const commands: number[] = [];

  const ESC = 0x1B;
  const GS = 0x1D;
  const LF = 0x0A;

  // Initialize printer
  commands.push(ESC, 0x40); // ESC @
  // Character set: default codepage
  commands.push(ESC, 0x74, 0x00); // ESC t 0

  const writeLF = () => { commands.push(LF); };
  const writeText = (text: string) => {
    const sanitized = sanitizeAscii(text);
    const bytes = stringToBytes(sanitized);
    for (let i = 0; i < bytes.length; i++) commands.push(bytes[i]);
  };
  const setAlign = (n: 0 | 1 | 2) => { commands.push(ESC, 0x61, n); };
  const setBold = (on: boolean) => { commands.push(ESC, 0x45, on ? 1 : 0); };
  const setSize = (doubleW: boolean, doubleH: boolean) => {
    let n = 0x00;
    if (doubleW) n |= 0x10;
    if (doubleH) n |= 0x01;
    commands.push(GS, 0x21, n);
  };

  const hasTags = /\{[A-Z_\/]+\}/.test(content);
  if (hasTags) {
    const applyTag = (tag: string) => {
      switch (tag) {
        case '{C}': setAlign(1); break;
        case '{L}': setAlign(0); break;
        case '{B}': setBold(true); break;
        case '{/B}': setBold(false); break;
        case '{D}': setSize(true, true); break;            // Double width + height
        case '{/D}': setSize(false, false); break;         // Back to normal
        case '{H}': setSize(false, true); break;           // Double height only
        case '{/H}': setSize(false, false); break;         // Back to normal
        case '{LS_TIGHT}': commands.push(ESC, 0x33, 0x18); break;
        case '{LS_NORMAL}': commands.push(ESC, 0x33, 0x20); break;
        default: break;
      }
    };

    const s = toLF(content);
    for (let i = 0; i < s.length; ) {
      if (s[i] === '{') {
        const close = s.indexOf('}', i);
        if (close !== -1) {
          const tag = s.slice(i, close + 1);
          applyTag(tag);
          i = close + 1;
          continue;
        }
      }
      const ch = s[i];
      if (ch === '\n') {
        writeLF();
      } else if (ch === '\r') {
        // ignore CR
      } else {
        writeText(ch);
      }
      i++;
    }
  } else {
    // Fallback minimal formatting for plain text
    const lines = toLF(content).split(/\n/);
    const isNonEmpty = (s: string) => s.trim().length > 0;
    const firstNonEmptyIdx = lines.findIndex(isNonEmpty);
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      const isSeparator = /^-+$/.test(trimmed);
      const isHeadingLike = (
        i === firstNonEmptyIdx ||
        /^KOT\s*-\s*/i.test(trimmed) ||
        /\bPOS\b/i.test(trimmed) ||
        /^Order$/i.test(trimmed)
      );
      const isOrderType = /^(DELIVERY|DINE\s*IN|TAKEAWAY|TAKE\s*AWAY)(\s*\/.*)?$/i.test(trimmed);
      const isItemLine = /^\s*\d+\s*x\s+/i.test(trimmed);

      if (isSeparator) {
        setAlign(0); setBold(false); setSize(false, false);
        writeText(trimmed); writeLF(); continue;
      }
      if (isHeadingLike || isOrderType) {
        setAlign(1); setBold(true); setSize(false, true);
        writeText(trimmed); writeLF();
        setBold(false); setSize(false, false); setAlign(0);
        continue;
      }
      setAlign(0); setBold(!!isItemLine); setSize(false, false);
      writeText(raw); writeLF(); if (isItemLine) setBold(false);
    }
  }

  // Final feeds and style reset
  commands.push(LF, LF, LF);
  setBold(false); setSize(false, false); setAlign(0);

  return new Uint8Array(commands);
}
function generateEscPos(content: string, type: PrintType): Uint8Array {
  const commands: number[] = [];

  // Initialize printer
  commands.push(0x1B, 0x40); // ESC @

  // Character set: default codepage
  commands.push(0x1B, 0x74, 0x00); // ESC t 0

  // Split into lines and apply minimal, safe ESC/POS formatting
  const lines = toLF(content).split(/\n/);
  const isNonEmpty = (s: string) => s.trim().length > 0;
  const firstNonEmptyIdx = lines.findIndex(isNonEmpty);

  const writeLF = () => {
    commands.push(0x0A); // LF
  };

  const writeText = (text: string) => {
    const sanitized = sanitizeAscii(text);
    const bytes = stringToBytes(sanitized);
    for (let i = 0; i < bytes.length; i++) commands.push(bytes[i]);
  };

  // Keep formatting extremely minimal to avoid firmware quirks
  const setAlign = (n: 0 | 1 | 2) => {
    commands.push(0x1B, 0x61, n); // ESC a n (0=left,1=center,2=right)
  };
  const setBold = (on: boolean) => {
    commands.push(0x1B, 0x45, on ? 1 : 0); // ESC E n (emphasis)
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const isSeparator = /^-+$/.test(trimmed);
    const isHeadingLike = (
      i === firstNonEmptyIdx ||
      /^KOT\s*-\s*/i.test(trimmed) ||
      /\bPOS\b/i.test(trimmed) ||
      /^Order$/i.test(trimmed)
    );
    const isOrderType = /^(DELIVERY|DINE\s*IN|TAKEAWAY|TAKE\s*AWAY)(\s*\/.*)?$/i.test(trimmed);

    // Decide alignment and emphasis per line
    if (isSeparator) {
      setAlign(0);
      setBold(false);
      writeText(trimmed);
      writeLF();
      continue;
    }

    if (isHeadingLike || isOrderType) {
      setAlign(1); // center
      setBold(true);
      writeText(trimmed);
      writeLF();
      // Reset to defaults after heading
      setBold(false);
      setAlign(0);
      continue;
    }

    // Normal line (items, key/value rows, etc.)
    setAlign(0);
    setBold(false);
    writeText(raw);
    writeLF();
  }

  // Final feeds (most 58mm units have no cutter)
  commands.push(0x0A, 0x0A, 0x0A);

  return new Uint8Array(commands);
}

class NativeBluetoothPrinterService {
  private connectedAddress: string | null = null;
  private isInitialized = false;
  private connectionSub: any | null = null;
  private lastConnectAt: number = 0;
  private currentProfile: { chunkSize: number; delayMs: number; preferInsecure: boolean } = {
    chunkSize: 32,
    delayMs: 180,
    preferInsecure: true,
  };
  private printChain: Promise<void> = Promise.resolve();
  // Inter-job spacing to prevent overlapping or back-to-back prints
  private interJobDelayMs: number = 4500; // Increased from 3500ms
  private lastJobEndAt: number = 0;
  private connectWarmupMs: number = 1200; // Increased from 800ms
  private maxRetryAttempts: number = 3; // Maximum connection retry attempts
  private retryDelayMs: number = 3000; // Increased from 2500ms

  private deriveProfile(name?: string) {
    const n = (name || '').toLowerCase();
    // Everycom EC-58B tends to be more stable with smaller chunks and insecure RFCOMM
    if (n.includes('everycom') || n.includes('ec58') || n.includes('ec-58') || n.includes('bt58')) {
      // Known model prefers very small chunks and slower pacing
      this.currentProfile = { chunkSize: 32, delayMs: 180, preferInsecure: true };
    } else if (n.includes('thermal') || n.includes('printer') || n.includes('pos') || n.includes('58')) {
      // Generic 58mm printers: conservative chunks and pacing for stability
      this.currentProfile = { chunkSize: 32, delayMs: 180, preferInsecure: true };
    } else {
      // Unknown models: default to conservative settings
      this.currentProfile = { chunkSize: 32, delayMs: 180, preferInsecure: true };
    }
  }
  
  // Verify the RFCOMM link is still alive; reconnect if needed
  private async ensureConnectionLive(): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      await (BluetoothSerial as any).isConnected();
      return true;
    } catch {
      // Do NOT reconnect here to avoid thrashing mid-write; caller decides.
      return false;
    }
  }

  // Enhanced connection validation with multiple checks
  private async validateConnection(): Promise<boolean> {
    if (!this.isAvailable() || !this.connectedAddress) return false;
    
    try {
      // Check if Bluetooth is enabled
      const isEnabled = await BluetoothSerial.isEnabled();
      if (!isEnabled) {
        console.warn('[NativeBT] Bluetooth is disabled');
        return false;
      }

      // Check if still connected
      await (BluetoothSerial as any).isConnected();
      
      // Additional validation: try to write a small test command
      try {
        const testBytes = new Uint8Array([0x1B, 0x40]); // ESC @ (initialize printer)
        await BluetoothSerial.write(testBytes);
        await new Promise(resolve => setTimeout(resolve, 100)); // Small delay
        return true;
      } catch (writeError) {
        console.warn('[NativeBT] Connection validation write test failed:', writeError);
        return false;
      }
    } catch (error) {
      console.warn('[NativeBT] Connection validation failed:', error);
      return false;
    }
  }

  // Public wrapper to check live RFCOMM session status without reconnecting
  async hasLiveConnection(): Promise<boolean> {
    return this.validateConnection();
  }

  isAvailable(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  async ensureEnabled(): Promise<void> {
    try {
      // If plugin is available, try enabling BT
      if (this.isAvailable()) {
        // Request Android 12+ runtime permissions when available
        await this.requestRuntimePermissions().catch(() => {});
        await BluetoothSerial.isEnabled().catch(async () => {
          try { await BluetoothSerial.enable(); } catch {}
        });
      }
    } catch {}
  }

  private async requestRuntimePermissions(): Promise<boolean> {
    try {
      if (!this.isAvailable()) return true;
      const hasCordova = typeof cordova !== 'undefined' && cordova?.plugins?.permissions;
      if (!hasCordova) {
        console.log('[NativeBT] Android permissions plugin not available; skipping runtime request');
        return true;
      }

      const permissions = cordova.plugins.permissions;
      const needed = [
        // Android 12+ permissions
        permissions.BLUETOOTH_CONNECT,
        permissions.BLUETOOTH_SCAN,
        permissions.BLUETOOTH_ADVERTISE,
        // Legacy permissions for older Androids/ROMs
        permissions.BLUETOOTH,
        permissions.BLUETOOTH_ADMIN,
        // Location permissions needed for discovery on older Androids
        permissions.ACCESS_FINE_LOCATION,
        permissions.ACCESS_COARSE_LOCATION,
        // Additional permissions for stability
        permissions.WAKE_LOCK,
        permissions.ACCESS_NETWORK_STATE,
      ];

      // Check if already granted
      const checkOne = (perm: any) => new Promise<boolean>((resolve) => {
        try {
          permissions.checkPermission(perm, (status: any) => {
            resolve(!!(status && (status.hasPermission === true)));
          }, () => resolve(false));
        } catch {
          resolve(false);
        }
      });

      const checks = await Promise.all(needed.map(checkOne));
      const allGranted = checks.every(Boolean);
      if (allGranted) return true;

      return await new Promise<boolean>((resolve) => {
        try {
          permissions.requestPermissions(needed, (status: any) => {
            const ok = !!(status && (status.hasPermission === true));
            console.log('[NativeBT] Bluetooth runtime permissions result:', status);
            resolve(ok || true); // proceed even if partial
          }, (err: any) => {
            console.warn('[NativeBT] Bluetooth runtime permission request failed:', err);
            resolve(false);
          });
        } catch (e) {
          console.warn('[NativeBT] Permission request threw:', e);
          resolve(false);
        }
      });
    } catch (e) {
      console.warn('[NativeBT] requestRuntimePermissions error:', e);
      return false;
    }
  }

  async listBonded(): Promise<Array<{ name: string; address: string }>> {
    try {
      await this.requestRuntimePermissions().catch(() => {});
      const devices: any[] = await BluetoothSerial.list();
      return (devices || []).map(d => ({ name: d.name || d.id || 'Printer', address: d.address || d.id }));
    } catch (e) {
      console.warn('Bluetooth list failed', e);
      return [];
    }
  }

  async connectPreferredOrFirst(): Promise<boolean> {
    // If already connected, avoid reconnect thrash
    try {
      await (BluetoothSerial as any).isConnected();
      if (this.connectedAddress) return true;
    } catch {}

    // Debounce repeated connect attempts
    const now = Date.now();
    if (now - this.lastConnectAt < 1500) {
      console.log('[NativeBT] Preferred/first connect debounced');
      return false;
    }
    this.lastConnectAt = now;

    // Ensure BT is enabled and runtime permissions are requested on first use
    try {
      await this.ensureEnabled();
      await this.requestRuntimePermissions().catch(() => {});
    } catch {}

    let bonded = await this.listBonded();
    // Some ROMs need a brief delay after enable/permission to populate bonded list
    if (!bonded || bonded.length === 0) {
      await new Promise(res => setTimeout(res, 800));
      bonded = await this.listBonded();
    }
    const preferred = getPreferredPrinter();
    let target = bonded.find(d => preferred && d.address === preferred.address);
    // Heuristic: if no preferred, pick the first device that looks like a printer
    if (!target && bonded.length > 0) {
      const printerCandidates = bonded.filter(d => {
        const name = (d.name || '').toLowerCase();
        return name.includes('printer') || name.includes('pos') || name.includes('thermal') || name.includes('58');
      });
      target = printerCandidates[0] || bonded[0];
    }
    if (!target) {
      console.warn('No bonded Bluetooth printers available');
      return false;
    }
    // Derive device-specific profile before connecting
    this.deriveProfile(target.name);
    const ok = await this.connectWithProfile(target.address, target.name);
    if (ok) setPreferredPrinter({ address: target.address, name: target.name });
    return ok;
  }

  async connect(address: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    await this.ensureEnabled();
    await this.requestRuntimePermissions().catch(() => {});

    // Prefer device-specific profile whenever possible
    try {
      // If already connected, keep existing link
      try {
        await (BluetoothSerial as any).isConnected();
        if (this.connectedAddress === address) {
          console.log('[NativeBT] Already connected to target');
          return true;
        }
      } catch {}

      // Debounce repeated connect attempts (but don't error)
      const now = Date.now();
      if (now - this.lastConnectAt < 1500) {
        console.log('[NativeBT] Connect debounced');
        return false;
      }
      this.lastConnectAt = now;

      const bonded = await this.listBonded();
      const match = bonded.find(d => d.address === address);
      if (match && match.name) {
        this.deriveProfile(match.name);
      } else {
        // Fallback heuristic: many 58mm printers prefer insecure RFCOMM
        this.currentProfile = { chunkSize: 64, delayMs: 100, preferInsecure: true };
      }
      return await this.connectWithProfile(address, match?.name);
    } catch (e) {
      console.warn('Profile-based connect failed, falling back to generic flow', e);
      return new Promise<boolean>((resolve) => {
        try {
          // Avoid duplicate subscriptions
          if (this.connectionSub) {
            try { this.connectionSub.unsubscribe(); } catch {}
            this.connectionSub = null;
          }
          const obs = BluetoothSerial.connect(address);
          const sub = obs.subscribe({
            next: () => {
              this.connectedAddress = address;
              this.isInitialized = true;
              this.connectionSub = sub;
              resolve(true);
            },
            error: (err: any) => {
              console.warn('Bluetooth secure connect error, trying insecure...', err);
              try { sub.unsubscribe(); } catch {}
              try {
                const obs2 = (BluetoothSerial as any).connectInsecure
                  ? (BluetoothSerial as any).connectInsecure(address)
                  : BluetoothSerial.connect(address);
                const sub2 = obs2.subscribe({
                  next: () => {
                    this.connectedAddress = address;
                    this.isInitialized = true;
                    this.connectionSub = sub2;
                    resolve(true);
                  },
                  error: (err2: any) => {
                    console.error('Bluetooth connect error (insecure fallback)', err2);
                    try { sub2.unsubscribe(); } catch {}
                    resolve(false);
                  }
                });
              } catch (err2) {
                console.error('Bluetooth connect threw on insecure fallback', err2);
                resolve(false);
              }
            }
          });
        } catch (err) {
          console.error('Bluetooth connect threw', err);
          resolve(false);
        }
      });
    }
  }

  private async connectWithProfile(address: string, name?: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    await this.ensureEnabled();
    await this.requestRuntimePermissions().catch(() => {});

    // If we already have a live link, skip connect
    try {
      await (BluetoothSerial as any).isConnected();
      if (this.connectedAddress === address) return true;
    } catch {}

    const trySecure = () => new Promise<boolean>((resolve) => {
      try {
        const obs = BluetoothSerial.connect(address);
        const sub = obs.subscribe({
          next: () => {
            this.connectedAddress = address;
            this.isInitialized = true;
            this.connectionSub = sub;
            // Send small handshake to keep some firmware alive
            (async () => {
              try {
                await BluetoothSerial.write(new Uint8Array([0x1B, 0x40]).buffer);
                await new Promise(r => setTimeout(r, 200));
              } catch {}
            })();
            resolve(true);
          },
          error: (err: any) => {
            try { sub.unsubscribe(); } catch {}
            console.warn('Secure connect error', err);
            resolve(false);
          }
        });
      } catch (err) {
        console.warn('Secure connect threw', err);
        resolve(false);
      }
    });

    const tryInsecure = () => new Promise<boolean>((resolve) => {
      try {
        const obs2 = (BluetoothSerial as any).connectInsecure
          ? (BluetoothSerial as any).connectInsecure(address)
          : BluetoothSerial.connect(address);
        const sub2 = obs2.subscribe({
          next: () => {
            this.connectedAddress = address;
            this.isInitialized = true;
            this.connectionSub = sub2;
            // Send small handshake to keep some firmware alive
            (async () => {
              try {
                await BluetoothSerial.write(new Uint8Array([0x1B, 0x40]).buffer);
                await new Promise(r => setTimeout(r, 200));
              } catch {}
            })();
            resolve(true);
          },
          error: (err2: any) => {
            try { sub2.unsubscribe(); } catch {}
            console.warn('Insecure connect error', err2);
            resolve(false);
          }
        });
      } catch (err2) {
        console.warn('Insecure connect threw', err2);
        resolve(false);
      }
    });

    try {
      if (this.currentProfile.preferInsecure) {
        const insecureOk = await tryInsecure();
        if (insecureOk) return true;
        console.warn('Insecure connect failed, trying secure');
        return await trySecure();
      } else {
        const secureOk = await trySecure();
        if (secureOk) return true;
        console.warn('Secure connect failed, trying insecure');
        return await tryInsecure();
      }
    } catch (e) {
      console.error('Bluetooth connect failed with profile', e);
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await BluetoothSerial.disconnect();
      this.connectedAddress = null;
      this.isInitialized = false;
      if (this.connectionSub) {
        try { this.connectionSub.unsubscribe(); } catch {}
        this.connectionSub = null;
      }
    } catch {}
  }

  async writeEscPos(bytes: Uint8Array): Promise<boolean> {
    if (!this.isAvailable()) return false;
    if (!this.connectedAddress) throw new Error('Printer not connected');
    // Guard: ensure the link hasn't dropped
    const live = await this.ensureConnectionLive();
    if (!live) {
      console.warn('[NativeBT] Link not live; reconnect failed');
      return false;
    }

    // Short warmup after a recent connect before starting the write
    const sinceConnect = Date.now() - this.lastConnectAt;
    if (this.lastConnectAt > 0 && sinceConnect < this.connectWarmupMs) {
      const waitMs = this.connectWarmupMs - sinceConnect;
      console.log(`[NativeBT] Warmup wait ${waitMs}ms after connect before write`);
      await new Promise(res => setTimeout(res, waitMs));
    }

    // Avoid redundant initialization here; generator already sends ESC @ at start

    // Chunking based on current device profile (apply conservative caps)
    const chunkSize = Math.min(this.currentProfile.chunkSize, 64);
    const delayMs = Math.max(this.currentProfile.delayMs, 150);
    console.log(`[NativeBT] Writing ${bytes.length} bytes to ${this.connectedAddress}`);

    const writeChunk = async (chunk: Uint8Array): Promise<boolean> => {
      // Prefer binary writes to preserve ESC/POS control codes reliably
      try {
        await BluetoothSerial.write(chunk.buffer);
        return true;
      } catch (bufErr) {
        console.warn('ArrayBuffer write failed; attempting string write', bufErr);
        try {
          const str = bytesToString(chunk);
          await BluetoothSerial.write(str);
          return true;
        } catch (strErr) {
          console.error('Write chunk failed on both methods', strErr);
          return false;
        }
      }
    };

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      let ok = await writeChunk(chunk);
      if (!ok) {
        // Avoid reconnect thrash: only retry locally a few times if link is live
        const stillLive = await this.ensureConnectionLive();
        if (!stillLive) {
          console.warn('[NativeBT] Link dropped during write; aborting to let caller reconnect');
          return false;
        }
        for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
          await new Promise(res => setTimeout(res, delayMs + 50));
          ok = await writeChunk(chunk);
        }
        if (!ok) {
          console.error('[NativeBT] Chunk write failed after local retries; aborting');
          return false;
        }
      }
      if (i < bytes.length - chunkSize) {
        // Delay per profile to improve stability (conservative)
        await new Promise(res => setTimeout(res, delayMs));
      }
    }
    // Final small delay to allow buffer to drain
    // Increase drain time for flaky buffers
    await new Promise(res => setTimeout(res, 2000));
    console.log('[NativeBT] Write completed');
    return true;
  }

  async printContent(content: string, type: PrintType): Promise<boolean> {
    try {
      const bytes = generateEscPosWithTags(content, type);
      const job = async () => {
        // Enforce inter-job delay to avoid prints running too close together
        const now = Date.now();
        const sinceLastEnd = now - this.lastJobEndAt;
        if (sinceLastEnd < this.interJobDelayMs) {
          const waitMs = this.interJobDelayMs - sinceLastEnd;
          console.log(`[NativeBT] Waiting ${waitMs}ms before starting next job`);
          await new Promise(res => setTimeout(res, waitMs));
        }

        // Ensure Bluetooth enabled and permissions are granted before writing
        await this.ensureEnabled();
        const permissionsGranted = await this.requestRuntimePermissions();
        if (!permissionsGranted) {
          console.error('[NativeBT] Permissions not granted, cannot proceed');
          return false;
        }

        // Enhanced retry logic with multiple attempts
        let ok = false;
        for (let attempt = 1; attempt <= this.maxRetryAttempts; attempt++) {
          console.log(`[NativeBT] Print attempt ${attempt}/${this.maxRetryAttempts}`);
          
          // Validate connection before each attempt
          const connectionValid = await this.validateConnection();
          if (!connectionValid) {
            console.log(`[NativeBT] Connection invalid on attempt ${attempt}, reconnecting...`);
            try {
              await this.disconnect();
            } catch {}
            
            // Wait before attempting reconnect
            console.log(`[NativeBT] Waiting ${this.retryDelayMs}ms before reconnect attempt ${attempt}`);
            await new Promise(res => setTimeout(res, this.retryDelayMs));
            
            // Ensure permissions and reconnect
            await this.ensureEnabled();
            await this.requestRuntimePermissions().catch(() => {});
            const reconnected = await this.connectPreferredOrFirst();
            if (!reconnected) {
              console.warn(`[NativeBT] Reconnection failed on attempt ${attempt}`);
              if (attempt === this.maxRetryAttempts) {
                console.error('[NativeBT] All reconnection attempts failed');
                break;
              }
              continue;
            }
            
            // Add warmup delay after reconnection
            await new Promise(res => setTimeout(res, this.connectWarmupMs));
          }

          // Attempt to write
          ok = await this.writeEscPos(bytes);
          if (ok) {
            console.log(`[NativeBT] Print successful on attempt ${attempt}`);
            break;
          } else {
            console.warn(`[NativeBT] Write failed on attempt ${attempt}`);
            if (attempt < this.maxRetryAttempts) {
              // Wait before next attempt
              await new Promise(res => setTimeout(res, 1000));
            }
          }
        }

        // Record job end to space out subsequent jobs
        this.lastJobEndAt = Date.now();
        return ok;
      };
      const p = this.printChain.then(job);
      this.printChain = p.then(() => {}, () => {});
      return await p;
    } catch (e) {
      console.error('Native print failed', e);
      return false;
    }
  }
}

let nativeService: NativeBluetoothPrinterService | null = null;

export function getNativeBluetoothPrinter(): NativeBluetoothPrinterService {
  if (!nativeService) nativeService = new NativeBluetoothPrinterService();
  return nativeService;
}

export function isNativeBluetoothAvailable(): boolean {
  return Capacitor.getPlatform() === 'android';
}

// Optional: expose helper for setting preferred printer during testing
if (typeof window !== 'undefined') {
  (window as any).setPreferredPrinter = setPreferredPrinter;
}