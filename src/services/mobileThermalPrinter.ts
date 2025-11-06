// Mobile-optimized thermal printer service for Everycom EC58
// Supports both web app and mobile app environments

import { gstSettingsManager } from '../utils/gstSettings';
import { restaurantSettingsManager } from '../utils/restaurantSettings';
import { getFormattedBusinessDateTime } from '../utils/businessDateUtils';
import { thermalFormatter } from '../utils/thermalPrintFormatter';

interface MobilePrinterConfig {
  type: 'bluetooth' | 'usb' | 'wifi';
  deviceName?: string;
  address?: string;
  port?: number;
}

export class MobileThermalPrinterService {
  private config: MobilePrinterConfig;
  private isConnected: boolean = false;
  private bluetoothDevice: any | null = null;
  private bluetoothCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;

  constructor(config: MobilePrinterConfig) {
    this.config = config;
  }

  // Check if we're running in a mobile environment
  private isMobileEnvironment(): boolean {
    return /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }

  // Enhanced mobile Bluetooth connection for Everycom EC58
  async connectBluetooth(): Promise<boolean> {
    try {
      if (!navigator.bluetooth) {
        throw new Error('Bluetooth not supported in this browser/environment');
      }

      console.log('Requesting Bluetooth device for mobile...');

      // Enhanced mobile-optimized device request for Everycom EC58
      const device = await navigator.bluetooth.requestDevice({
        filters: [
          // Everycom EC58 specific patterns (most likely to work)
          { namePrefix: 'EC58' },
          { namePrefix: 'Everycom' },
          { namePrefix: 'EC-58' },
          { namePrefix: 'EVERYCOM' },
          { namePrefix: 'EC_58' },
          { namePrefix: 'BT58' },
          // Generic thermal printer patterns for mobile compatibility
          { namePrefix: 'Thermal' },
          { namePrefix: 'POS' },
          { namePrefix: 'BT' },
          { namePrefix: 'Printer' },
          { namePrefix: 'Receipt' },
          { namePrefix: 'MTP' }, // Mobile Thermal Printer
          { namePrefix: '58mm' },
          // Service-based filters for better mobile compatibility
          { services: ['000018f0-0000-1000-8000-00805f9b34fb'] }, // Nordic UART
          { services: ['00001101-0000-1000-8000-00805f9b34fb'] }, // Serial Port Profile (SPP)
          { services: ['0000ffe0-0000-1000-8000-00805f9b34fb'] }, // Common thermal printer service
        ],
        optionalServices: [
          // Standard Bluetooth services for thermal printers
          '000018f0-0000-1000-8000-00805f9b34fb', // Nordic UART Service
          '00001101-0000-1000-8000-00805f9b34fb', // Serial Port Profile
          '0000180f-0000-1000-8000-00805f9b34fb', // Battery service
          '00001800-0000-1000-8000-00805f9b34fb', // Generic access
          '00001801-0000-1000-8000-00805f9b34fb', // Generic attribute
          // Thermal printer specific services
          '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip service
          '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART alternative
          '0000ffe0-0000-1000-8000-00805f9b34fb', // Common thermal printer service
          // Everycom specific (if any)
          '00002af1-0000-1000-8000-00805f9b34fb', // Write characteristic
          '00002af0-0000-1000-8000-00805f9b34fb', // Read characteristic
        ]
      });

      console.log('Mobile Bluetooth device found:', device.name, 'ID:', device.id);
      this.bluetoothDevice = device;

      // Add disconnect listener
      device.addEventListener('gattserverdisconnected', () => {
        console.log('Bluetooth device disconnected');
        this.isConnected = false;
        this.bluetoothCharacteristic = null;
      });

      const server = await device.gatt?.connect();
      if (!server) {
        throw new Error('Failed to connect to GATT server');
      }

      console.log('Connected to GATT server, discovering services...');

      // Try multiple service UUIDs commonly used by thermal printers
      const serviceUUIDs = [
        '000018f0-0000-1000-8000-00805f9b34fb', // Nordic UART
        '00001101-0000-1000-8000-00805f9b34fb', // Serial Port Profile
        '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip
        '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART alternative
        '0000ffe0-0000-1000-8000-00805f9b34fb', // Common thermal printer
      ];

      let service = null;
      let characteristic = null;

      for (const serviceUUID of serviceUUIDs) {
        try {
          service = await server.getPrimaryService(serviceUUID);
          console.log(`Found service: ${serviceUUID}`);
          
          // Try different write characteristic UUIDs
          const writeCharUUIDs = [
            '00002af1-0000-1000-8000-00805f9b34fb', // Nordic write
            '49535343-1e4d-4bd9-ba61-23c647249616', // Microchip write
            '6e400002-b5a3-f393-e0a9-e50e24dcca9e', // Nordic write alternative
            '0000ffe1-0000-1000-8000-00805f9b34fb', // Common thermal printer write
            '0000fff1-0000-1000-8000-00805f9b34fb', // Alternative write
          ];

          for (const charUUID of writeCharUUIDs) {
            try {
              characteristic = await service.getCharacteristic(charUUID);
              console.log(`Found write characteristic: ${charUUID}`);
              break;
            } catch (e) {
              console.log(`Characteristic ${charUUID} not found, trying next...`);
            }
          }
          
          if (characteristic) break;
        } catch (e) {
          console.log(`Service ${serviceUUID} not found, trying next...`);
        }
      }

      if (characteristic) {
        this.bluetoothCharacteristic = characteristic;
        console.log('Bluetooth characteristic configured for mobile printing');
      } else {
        console.warn('No write characteristic found, will try basic connection');
      }

      this.isConnected = true;
      console.log('Mobile Bluetooth printer connected successfully');
      return true;

    } catch (error) {
      console.error('Mobile Bluetooth connection failed:', error);

      // Mobile-specific error messages
      if (error.name === 'NotFoundError') {
        console.log('No device selected. Make sure your Everycom EC58 is in pairing mode (usually hold power button).');
      } else if (error.name === 'SecurityError') {
        console.log('Bluetooth access denied. Make sure you\'re using HTTPS and have granted Bluetooth permissions.');
      } else if (error.name === 'NetworkError') {
        console.log('Connection failed. Make sure the printer is powered on, in pairing mode, and not connected to another device.');
      } else if (error.name === 'NotSupportedError') {
        console.log('Bluetooth not supported. On mobile, make sure Bluetooth is enabled in device settings.');
      }

      return false;
    }
  }

  // Print KOT using mobile thermal printer
  async printKOT(kot: any, options: any = {}): Promise<boolean> {
    try {
      const { orderType = 'dine-in' } = options;
      const content = thermalFormatter.formatKOT(kot, orderType);
      return await this.printContent(content, 'kot');
    } catch (error) {
      console.error('Mobile KOT print failed:', error);
      return false;
    }
  }

  // Mobile-optimized printing
  async printContent(content: string, type: 'kot' | 'bill' = 'kot'): Promise<boolean> {
    try {
      if (!this.isConnected || !this.bluetoothCharacteristic) {
        console.log('Printer not connected, attempting to connect...');
        const connected = await this.connectBluetooth();
        if (!connected) {
          throw new Error('Failed to connect to printer');
        }
      }

      console.log('Preparing content for mobile thermal printing...');

      // Generate mobile-optimized ESC/POS commands
      const commands = this.generateMobileESCPOS(content, type);

      // Send to printer with mobile-optimized chunking
      return await this.sendToMobilePrinter(commands);

    } catch (error) {
      console.error('Mobile print failed:', error);
      return false;
    }
  }

  // Direct ESC/POS print for shared generators (USB parity)
  async printEscPos(lines: string[]): Promise<boolean> {
    try {
      if (!this.isConnected || !this.bluetoothCharacteristic) {
        console.log('Printer not connected, attempting to connect (ESC/POS)...');
        const connected = await this.connectBluetooth();
        if (!connected) throw new Error('Failed to connect to printer');
      }
      const encoder = new TextEncoder();
      const payload = encoder.encode(lines.map(l => l + '\r\n').join(''));
      return await this.sendToMobilePrinter(payload);
    } catch (error) {
      console.error('Mobile ESC/POS print failed:', error);
      return false;
    }
  }

  // Print Bill (for compatibility with PrintService)
  async printBill(billData: any): Promise<boolean> {
    try {
      if (billData && billData.kot) {
        const {
          includeGST = true,
          discount = 0,
          discountType = 'percentage',
          paymentMethod = 'cash',
          orderType = 'dine-in'
        } = billData;
        const content = thermalFormatter.formatBill(
          billData.kot,
          billData.customer || null,
          includeGST,
          discount,
          discountType,
          paymentMethod,
          orderType
        );
        return this.printContent(content, 'bill');
      }
      return this.printContent('No bill data.', 'bill');
    } catch (error) {
      console.error('Mobile thermal Bill print failed:', error);
      return false;
    }
  }



  // Generate mobile-optimized ESC/POS commands
  private generateMobileESCPOS(content: string, type: string): Uint8Array {
    const commands: number[] = [];

    // Initialize printer
    commands.push(0x1B, 0x40); // ESC @ - Initialize

    // Set character set to UTF-8 compatible
    commands.push(0x1B, 0x74, 0x00); // ESC t 0 - Character set

    // Set default line spacing
    commands.push(0x1B, 0x33, 0x20); // ESC 3 32 - Normal line spacing
    
    // Default styles
    commands.push(0x1B, 0x61, 0x00); // Left align
    commands.push(0x1B, 0x45, 0x00); // Bold off
    commands.push(0x1D, 0x21, 0x00); // Normal size

    // Parse style markers in content and emit ESC/POS commands
    const ESC = 0x1B, GS = 0x1D, LF = 0x0A, CR = 0x0D;
    const encoder = new TextEncoder();
    const applyTag = (tag: string) => {
      switch (tag) {
        case '{C}':
          commands.push(ESC, 0x61, 0x01);
          break;
        case '{L}':
          commands.push(ESC, 0x61, 0x00);
          break;
        case '{B}':
          commands.push(ESC, 0x45, 0x01);
          break;
        case '{/B}':
          commands.push(ESC, 0x45, 0x00);
          break;
        case '{D}':
          commands.push(GS, 0x21, 0x11); // Double width + height
          break;
        case '{/D}':
          commands.push(GS, 0x21, 0x00); // Normal size
          break;
        case '{H}':
          commands.push(GS, 0x21, 0x01); // Double height only
          break;
        case '{/H}':
          commands.push(GS, 0x21, 0x00); // Back to normal size
          break;
        case '{LS_TIGHT}': // Compact line spacing for header/footer blocks
          commands.push(ESC, 0x33, 0x18); // ESC 3 24
          break;
        case '{LS_NORMAL}': // Restore normal spacing
          commands.push(ESC, 0x33, 0x20); // ESC 3 32
          break;
        default:
          break;
      }
    };

    for (let i = 0; i < content.length; ) {
      if (content[i] === '{') {
        const close = content.indexOf('}', i);
        if (close !== -1) {
          const tag = content.slice(i, close + 1);
          applyTag(tag);
          i = close + 1;
          continue;
        }
      }
      const ch = content[i];
      if (ch === '\n') {
        commands.push(LF);
      } else if (ch === '\r') {
        commands.push(CR);
      } else {
        const b = encoder.encode(ch);
        commands.push(...Array.from(b));
      }
      i++;
    }

    // Reset styles
    commands.push(ESC, 0x45, 0x00);
    commands.push(GS, 0x21, 0x00);
    commands.push(ESC, 0x61, 0x00);

    // Feed and cut
    commands.push(0x0A, 0x0A, 0x0A); // Line feeds
    commands.push(0x1D, 0x56, 0x42, 0x00); // Partial cut

    return new Uint8Array(commands);
  }

  // Convert string to bytes for mobile printing
  private stringToBytes(str: string): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code < 128) {
        bytes.push(code);
      } else {
        // Handle Unicode characters for mobile
        bytes.push(0x3F); // Replace with '?' for compatibility
      }
    }
    return bytes;
  }

  // Send data to mobile printer with optimized chunking
  private async sendToMobilePrinter(commands: Uint8Array): Promise<boolean> {
    try {
      if (!this.bluetoothCharacteristic) {
        throw new Error('Bluetooth characteristic not available');
      }

      console.log('Sending data to mobile thermal printer...');

      // Mobile-optimized chunk size (smaller for better compatibility)
      const chunkSize = this.isMobileEnvironment() ? 16 : 20;
      const chunks = [];
      
      for (let i = 0; i < commands.length; i += chunkSize) {
        chunks.push(commands.slice(i, i + chunkSize));
      }

      console.log(`Sending ${chunks.length} chunks to mobile printer`);

      // Send each chunk with mobile-optimized timing
      for (let i = 0; i < chunks.length; i++) {
        try {
          await this.bluetoothCharacteristic.writeValue(chunks[i]);
          console.log(`Mobile: Sent chunk ${i + 1}/${chunks.length}`);
          
          // Longer delay for mobile to ensure reliability
          if (i < chunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (error) {
          console.error(`Failed to send mobile chunk ${i + 1}:`, error);
          throw error;
        }
      }

      // Wait for mobile printing to complete
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      console.log('Mobile thermal print completed successfully');
      return true;

    } catch (error) {
      console.error('Mobile thermal print failed:', error);
      return false;
    }
  }

  // Check connection status
  isConnectedToPrinter(): boolean {
    return this.isConnected && this.bluetoothCharacteristic !== null;
  }

  // Disconnect from printer
  async disconnect(): Promise<void> {
    try {
      if (this.bluetoothDevice && this.bluetoothDevice.gatt?.connected) {
        await this.bluetoothDevice.gatt.disconnect();
      }
      this.isConnected = false;
      this.bluetoothCharacteristic = null;
      this.bluetoothDevice = null;
      console.log('Mobile printer disconnected');
    } catch (error) {
      console.error('Error disconnecting mobile printer:', error);
    }
  }
}

// Global mobile printer instance
let globalMobilePrinter: MobileThermalPrinterService | null = null;

// Exported function to check if mobile printer is available (for import in printService)
export function isMobilePrinterAvailable(): boolean {
  // Always return true to enable Bluetooth printer pairing on all devices
  // This allows desktop users to use Bluetooth thermal printers too
  return true;
}

export function getGlobalMobilePrinter(): MobileThermalPrinterService {
  if (!globalMobilePrinter) {
    globalMobilePrinter = new MobileThermalPrinterService({
      type: 'bluetooth'
    });
  }
  return globalMobilePrinter;
}
