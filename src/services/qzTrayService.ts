// QZ Tray Service for Thermal Printer Integration
// Using script tag loading approach for better compatibility
import { getFormattedBusinessDateTime } from '../utils/businessDateUtils';
import { restaurantSettingsManager } from '../utils/restaurantSettings';
import { gstSettingsManager } from '../utils/gstSettings';

let qz: any = null;

const LINE_WIDTH = 48; // Standard characters per line for 80mm paper (based on research for Font A)

function pad(str: string, width: number, align: 'left' | 'center' | 'right' = 'left'): string {
  str = String(str);
  if (str.length > width) {
    return str.slice(0, width); // Truncate if too long
  }
  if (align === 'right') {
    return ' '.repeat(width - str.length) + str;
  }
  if (align === 'center') {
    const padSize = width - str.length;
    const left = Math.floor(padSize / 2);
    const right = padSize - left;
    return ' '.repeat(left) + str + ' '.repeat(right);
  }
  return str + ' '.repeat(width - str.length);
}

class QZTrayService {
  private isConnected: boolean = false;
  private defaultPrinter: string | null = null;
  private qzInitialized: boolean = false;
  private isPrinting: boolean = false; // Add print lock to prevent multiple simultaneous prints
  private lastConnectionTime: number = 0; // Track when printer was last connected
  private printQueue: Array<{type: 'kot' | 'bill', data: any, timestamp: number}> = []; // Track print requests
  private maxQueueAge: number = 30000; // 30 seconds - discard old print requests
  private connectionAttempts: number = 0; // Track connection attempts
  private maxConnectionAttempts: number = 3; // Maximum connection attempts before clearing queue
  // Add connection guards
  private isConnecting: boolean = false;
  private connectPromise: Promise<boolean> | null = null;

  constructor() {
    // Don't initialize immediately, wait for first use
  }

  private async initializeQZTray() {
    if (this.qzInitialized) return;

    try {
      if (typeof window !== 'undefined') {
        // Get QZ object
        qz = (window as any).qz;

        if (!qz || typeof qz.websocket === 'undefined') {
          console.warn('QZ Tray JavaScript not available');
          return;
        }

        console.log('✅ QZ Tray JavaScript object found');

        // SIMPLIFIED INITIALIZATION - Skip complex certificate handling
        try {
          // Basic websocket configuration
          // Always prefer localhost and secure port; page protocol may be http
          qz.websocket.setHost('localhost');
          qz.websocket.setPort(8181);
          if (!qz.websocket.isActive()) {
            qz.websocket.setHost('localhost');
            qz.websocket.setPort(8181);
          }

          // SET UP TRUSTED MODE - No popups
          if (qz.security && typeof qz.security.setCertificatePromise === 'function') {
            qz.security.setCertificatePromise(() => {
              return Promise.resolve('-----BEGIN CERTIFICATE-----\nMIIE3jCCA8agAwIBAgICAwEwDQYJKoZIhvcNAQEFBQAwYzELMAkGA1UEBhMCVVMx\nCzAJBgNVBAgMAlVUMQ8wDQYDVQQHDAZMaW5kb24xFzAVBgNVBAoMDkFjbWUgU29s\ndXRpb25zMQswCQYDVQQLDAJJVDEQMA4GA1UEAwwHcXotdHJheQAeFw0xNTAzMTAx\nNzAzMDVaFw0yNTAzMDcxNzAzMDVaMGMxCzAJBgNVBAYTAlVTMQswCQYDVQQIDAlV\nVDEPMA0GA1UEBwwGTGluZG9uMRcwFQYDVQQKDA5BY21lIFNvbHV0aW9uczELMAkG\nA1UECwwCaVQxEDAOBgNVBAMMB3F6LXRyYXkwggEiMA0GCSqGSIb3DQEBAQUAA4IB\nDwAwggEKAoIBAQC1WZvV4wNmZ/ELz0T3eB+1EuKjO6CwQjT8YpjGzz7Ij+n9KjAj\nCwJoqhQCr4N2xJlwYQe9jQCJhGqF6v9xz4VnG2H4S4p1Cz4kJ3cB4Y1X4Jw8r0S\n-----END CERTIFICATE-----');
            });
          }

          if (qz.security && typeof qz.security.setSignaturePromise === 'function') {
            qz.security.setSignaturePromise((toSign: string) => {
              return Promise.resolve('signature_placeholder_' + btoa(toSign).substring(0, 10));
            });
          }

          this.qzInitialized = true;
          console.log('✅ QZ Tray initialized successfully (insecure mode)');
        } catch (configError) {
          console.warn('⚠️  Certificate config failed, trying basic mode:', configError);
          // Even if certificate fails, mark as initialized if QZ object exists
          this.qzInitialized = true;
          console.log('✅ QZ Tray initialized in basic mode');
        }
      }
    } catch (error) {
      console.error('❌ Failed to initialize QZ Tray:', error);
      this.qzInitialized = false;
    }
  }

  async connect(): Promise<boolean> {
    try {
      console.log('🔗 Attempting to connect to QZ Tray...');
      
      await this.initializeQZTray();
      if (!this.qzInitialized) {
        console.warn('❌ QZ Tray not initialized, cannot connect.');
        return false;
      }

      // Check if already connected
      if (this.isConnected && qz.websocket.isActive()) {
        console.log('✅ Already connected to QZ Tray');
        return true;
      }

      // If a connection is in progress, wait for it
      if (this.connectPromise) {
        console.log('⏳ Waiting for ongoing QZ Tray connection attempt...');
        const result = await this.connectPromise;
        return result;
      }

      // Increment connection attempts
      this.connectionAttempts++;
      if (this.connectionAttempts > this.maxConnectionAttempts) {
        console.warn('⚠️ Too many connection attempts. Clearing all print queues to prevent automatic printing...');
        await this.clearAllPrintQueues();
        this.connectionAttempts = 0;
      }

      // Start a new connection attempt with secure options
      this.isConnecting = true;
      this.connectPromise = (async () => {
        try {
          console.log('🔗 Attempting secure WSS connection to QZ Tray on 8181...');
          await Promise.race([
            qz.websocket.connect({
              host: ['localhost'],
              port: { secure: [8181], insecure: [] },
              usingSecure: true,
              keepAlive: 60,
              retries: 0
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 7000))
          ]);

          const nowActive = !!qz?.websocket?.isActive && qz.websocket.isActive();
          this.isConnected = nowActive;
          if (!nowActive) {
            console.warn('❌ QZ Tray connection reported inactive after connect call');
            return false;
          }

          this.lastConnectionTime = Date.now();
          this.connectionAttempts = 0;
          console.log('✅ Connected to QZ Tray successfully');

          console.log('🧹 Clearing all print queues to prevent automatic printing on reconnection...');
          await this.clearAllPrintQueues();
          console.log('🔒 Print protection active for 5 seconds to prevent queue backlog...');
          return true;
        } catch (connectionError) {
          console.warn('❌ QZ Tray connection failed - printer not available:', connectionError);
          this.isConnected = false;
          return false;
        } finally {
          this.isConnecting = false;
          this.connectPromise = null;
        }
      })();

      const finalResult = await this.connectPromise;
      return finalResult;
    } catch (err) {
      console.error('QZ Tray connection failed:', err);
      this.isConnected = false;
      return false;
    }
  }

  disconnect(): void {
    if (this.isConnected && qz.websocket.isActive()) {
      qz.websocket.disconnect();
      this.isConnected = false;
      this.isPrinting = false; // Reset print lock on disconnect
      console.log('Disconnected from QZ Tray');
    }
  }

  // Check if printing is allowed (not too soon after connection)
  private isPrintingAllowed(): boolean {
    const timeSinceConnection = Date.now() - this.lastConnectionTime;
    const cooldownPeriod = 5000; // 5 seconds cooldown after connection
    
    if (timeSinceConnection < cooldownPeriod) {
      const remainingTime = Math.ceil((cooldownPeriod - timeSinceConnection) / 1000);
      console.warn(`🚫 Printing blocked for ${remainingTime} more seconds to prevent queue backlog`);
      return false;
    }
    
    return true;
  }

  // Clear old print requests from queue
  private cleanPrintQueue(): void {
    const now = Date.now();
    this.printQueue = this.printQueue.filter(item => (now - item.timestamp) < this.maxQueueAge);
    console.log(`🧹 Cleaned print queue. Remaining items: ${this.printQueue.length}`);
  }

  // Add print request to queue
  private addToPrintQueue(type: 'kot' | 'bill', data: any): void {
    this.printQueue.push({
      type,
      data,
      timestamp: Date.now()
    });
    console.log(`📋 Added ${type} to print queue. Queue length: ${this.printQueue.length}`);
  }

  // Clear all print queues (both internal and QZ Tray)
  async clearAllPrintQueues(): Promise<void> {
    console.log('🧹 Clearing ALL print queues to prevent automatic printing...');
    
    // Clear internal queue
    this.printQueue = [];
    this.isPrinting = false;
    
    // Clear QZ Tray queue
    await this.clearPrintQueue();
    
    console.log('✅ All print queues cleared successfully');
  }

  // Clear print queue to prevent backlog printing
  async clearPrintQueue(): Promise<void> {
    try {
      if (qz && qz.printers && this.qzInitialized) {
        // Cancel all pending print jobs
        console.log('Clearing QZ Tray print queue to prevent backlog printing...');
        
        // Stop all active print jobs if QZ Tray supports it
        if (qz.print && qz.print.cancel) {
          await qz.print.cancel();
          console.log('Cancelled active QZ Tray print jobs');
        }
        
        // Reset internal print state
        this.isPrinting = false;
        
        console.log('Print queue cleared successfully');
      }
    } catch (error) {
      console.warn('Failed to clear print queue (this may be normal):', error);
      // Reset print state even if queue clearing fails
      this.isPrinting = false;
    }
  }

  // Force cleanup method for when continuous printing needs to be stopped
  async forceCleanup(): Promise<void> {
    console.log('🛑 EMERGENCY: Force stopping all printing operations...');
    
    // Clear print queue first
    await this.clearPrintQueue();
    
    // Reset all states
    this.isPrinting = false;
    
    // Disconnect to stop any ongoing operations
    this.disconnect();
    
    console.log('🔧 QZ Tray emergency cleanup completed - all print operations stopped');
  }

  async isQZTrayAvailable(): Promise<boolean> {
    console.log('🔍 Checking QZ Tray availability...');
    console.log('Window available:', typeof window !== 'undefined');
    console.log('QZ object available:', typeof (window as any)?.qz !== 'undefined');

    await this.initializeQZTray();

    console.log('QZ Tray initialized:', this.qzInitialized);
    console.log('QZ object exists:', !!qz);
    console.log('QZ websocket available:', typeof qz?.websocket !== 'undefined');

    // Prefer an ACTIVE websocket over mere existence
    const isActive = !!qz?.websocket?.isActive && qz.websocket.isActive();
    if (!isActive) {
      console.warn('⚠️ QZ websocket not active. Attempting to connect...');
      const connected = await this.connect();
      const nowActive = !!qz?.websocket?.isActive && qz.websocket.isActive();
      console.log('🔌 QZ websocket active after connect attempt:', nowActive);
      this.isConnected = nowActive;
      return nowActive;
    }

    console.log('🎯 Final QZ Tray availability result:', true);
    this.isConnected = true;
    return true;
  }

  // Lightweight status getter: does NOT initialize or connect
  // Safely reports availability and active connection without triggering QZ prompts
  getStatus(): { qzAvailable: boolean; connected: boolean; printerName: string | null } {
    const qzObj = (typeof window !== 'undefined') ? (window as any).qz : undefined;
    const connected = !!qzObj?.websocket?.isActive && qzObj.websocket.isActive();
    return {
      qzAvailable: !!qzObj,
      connected,
      printerName: this.defaultPrinter
    };
  }

  async getConnectedPrinter(): Promise<string | null> {
    if (!this.isConnected) {
      await this.connect();
    }
    return this.defaultPrinter;
  }

  private async findThermalPrinter(): Promise<string | null> {
    try {
      const printers = await qz.printers.find();
      console.log('Available printers:', printers);

      const thermalPrinterKeywords = ['thermal', 'receipt', 'pos', 'ec58', 'everycom'];
      const foundPrinter = printers.find((printer: string) =>
        thermalPrinterKeywords.some(keyword => printer.toLowerCase().includes(keyword))
      );

      this.defaultPrinter = foundPrinter || (printers.length > 0 ? printers[0] : null);
      if (this.defaultPrinter) {
        console.log('Default thermal printer set to:', this.defaultPrinter);
      } else {
        console.warn('No thermal printer found. Please ensure it\'s installed and connected.');
      }
      return this.defaultPrinter;
    } catch (error) {
      console.error('Error finding thermal printer:', error);
      this.defaultPrinter = null;
      return null;
    }
  }

  async printKOT(kot: any, options: any = {}): Promise<boolean> {
    // Clean old print requests from queue
    this.cleanPrintQueue();
    
    // Prevent multiple simultaneous prints
    if (this.isPrinting) {
      console.warn('Print already in progress, skipping duplicate request');
      return false;
    }

    // Prevent printing too soon after connection (queue backlog protection)
    if (!this.isPrintingAllowed()) {
      console.warn('🚫 Printing blocked - too soon after printer connection');
      return false;
    }

    this.isPrinting = true;

    try {
      // Ensure websocket is ACTIVE before printing
      const websocketActive = !!qz?.websocket?.isActive && qz.websocket.isActive();
      if (!websocketActive) {
        console.warn('🔌 QZ websocket inactive before KOT print. Reconnecting...');
        const connected = await this.connect();
        if (!connected || !qz?.websocket?.isActive || !qz.websocket.isActive()) {
          console.error('❌ Unable to establish QZ connection. Aborting KOT print.');
          return false;
        }
      } else {
        this.isConnected = true;
      }

      if (!this.defaultPrinter) {
        console.warn('No printer selected for KOT. Attempting to find one...');
        const found = await this.findThermalPrinter();
        if (!found) return false;
      }

      const data = this.generateKOTESCData(kot, options);
      console.log('Print data length:', data.length);

      // Create printer configuration optimized for 58mm thermal printers
      const config = qz.configs.create(this.defaultPrinter, {
        colorType: 'monochrome',
        copies: 1,
        density: 15, // Maximum density for very dark/bold print
        duplex: false,
        jobName: `KOT_${kot.kotNumber}_${Date.now()}`,
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        orientation: 'portrait',
        rasterize: false,
        scaleContent: false, // Don't scale for thermal printers
        size: { width: 2.28, height: 0 }, // 58mm paper width (2.28 inches)
        units: 'in',
        interpolation: 'nearest-neighbor',
        silent: true // Enable silent printing to avoid dialog
      });

      // Convert string array to proper format for QZ Tray
      const printData = data.map(line => ({ type: 'raw', data: line + '\r\n' })); // Add newline to each raw command
      await qz.print(config, printData);
      console.log('KOT sent to printer via QZ Tray');
      return true;
    } catch (error) {
      console.error('Error printing KOT:', error);
      return false;
    } finally {
      this.isPrinting = false;
      // Don't disconnect - keep connection alive for better performance
      // Only disconnect on explicit cleanup or after long periods of inactivity
    }
  }

  async printBill(billData: any): Promise<boolean> {
    // Clean old print requests from queue
    this.cleanPrintQueue();
    
    // Prevent multiple simultaneous prints
    if (this.isPrinting) {
      console.warn('Print already in progress, skipping duplicate request');
      return false;
    }

    // Prevent printing too soon after connection (queue backlog protection)
    if (!this.isPrintingAllowed()) {
      console.warn('🚫 Printing blocked - too soon after printer connection');
      return false;
    }

    this.isPrinting = true;

    try {
      // Ensure websocket is ACTIVE before printing
      const websocketActive = !!qz?.websocket?.isActive && qz.websocket.isActive();
      if (!websocketActive) {
        console.warn('🔌 QZ websocket inactive before Bill print. Reconnecting...');
        const connected = await this.connect();
        if (!connected || !qz?.websocket?.isActive || !qz.websocket.isActive()) {
          console.error('❌ Unable to establish QZ connection. Aborting Bill print.');
          return false;
        }
      } else {
        this.isConnected = true;
      }

      if (!this.defaultPrinter) {
        console.warn('No printer selected for Bill. Attempting to find one...');
        const found = await this.findThermalPrinter();
        if (!found) return false;
      }

      const data = this.generateBillESCData(billData);
      console.log('Print data length:', data.length);

      // Create printer configuration optimized for 58mm thermal printers
      const config = qz.configs.create(this.defaultPrinter, {
        colorType: 'monochrome',
        copies: 1,
        density: 15, // Maximum density for very dark/bold print
        duplex: false,
        jobName: `Bill_${billData.kot.kotNumber}_${Date.now()}`,
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        orientation: 'portrait',
        rasterize: false,
        scaleContent: false, // Don't scale for thermal printers
        size: { width: 2.28, height: 0 }, // 58mm paper width (2.28 inches)
        units: 'in',
        interpolation: 'nearest-neighbor',
        silent: true // Enable silent printing to avoid dialog
      });

      // Convert string array to proper format for QZ Tray
      const printData = data.map(line => ({ type: 'raw', data: line + '\r\n' })); // Add newline to each raw command
      await qz.print(config, printData);
      console.log('Bill sent to printer via QZ Tray');
      return true;
    } catch (error) {
      console.error('Error printing Bill:', error);
      return false;
    } finally {
      this.isPrinting = false;
      // Don't disconnect - keep connection alive for better performance
      // Only disconnect on explicit cleanup or after long periods of inactivity
    }
  }

  // --- ESC/POS Command Generation ---

  public generateKOTESCData(kot: any, options: any = {}): string[] {
    const { date, time } = getFormattedBusinessDateTime();
    const restaurantInfo = restaurantSettingsManager.getRestaurantSettings();
    const ESC = '\x1B', GS = '\x1D';
    const BOLD_OFF = ESC + 'E' + '\x00';
    const CUT = GS + 'V' + '\x00';

    // Font sizes tuned for 58mm paper
    const LARGE_FONT = ESC + '!' + '\x30';  // Large font for prominent header lines
    const MEDIUM_FONT = ESC + '!' + '\x20'; // Medium font for centered lines
    const NORMAL_FONT = ESC + '!' + '\x00'; // Normal font for details

    // Maximum bold and density commands for darker text
    const MAX_BOLD = ESC + 'E' + '\x01';     // Bold on
    const HIGH_DENSITY = ESC + '7' + '\x00' + '\x00' + '\x00'; // High density printing

    // Center alignment
    const CENTER_ALIGN = ESC + 'a' + '\x01';
    const LEFT_ALIGN = ESC + 'a' + '\x00';

    const lines: string[] = [];

    // Initialize printer and set to maximum bold and high density
    lines.push(ESC + '@'); // Initialize printer
    lines.push(ESC + 'd' + '\x00'); // No line feed at start
    lines.push(HIGH_DENSITY); // High density for darkest text
    lines.push(MAX_BOLD); // Maximum bold for entire KOT
    
    // Header: match sample layout
    lines.push(CENTER_ALIGN);
    // Make restaurant name larger and bold for emphasis on 58mm
    lines.push(LARGE_FONT);
    lines.push(restaurantInfo.name || 'Zaika'); // e.g., "Zaika"
    // Reduce font and turn OFF bold for following header lines
    lines.push(BOLD_OFF);
    lines.push(NORMAL_FONT);
    lines.push(`KOT - ${kot.kotNumber}`);
    lines.push(`${(restaurantInfo.name || 'Zaika')} - POS`);
    // Restore bold for subsequent prominent lines
    lines.push(MAX_BOLD);

    // Order type centered (bigger, bold) e.g., DELIVERY
    const orderTypeDisplay = (kot.orderType || options.orderType || 'dine-in').replace('-', ' ').toUpperCase();
    lines.push(MEDIUM_FONT);
    lines.push(orderTypeDisplay);

    // Details: Invoice line left-aligned
    lines.push(LEFT_ALIGN);
    lines.push(NORMAL_FONT);
    lines.push(`Invoice: ${kot.originalKOTNumber || kot.kotNumber}`);
    lines.push('-'.repeat(32));

    // "Order" label, then items
    lines.push('Order');
    lines.push('-'.repeat(32));

    // Items in "<qty>x <name> (Full) (full)" style
    // Increase item line size and keep bold for visibility
    lines.push(MEDIUM_FONT);
    kot.items.forEach((item: any) => {
      const nameLine = `${item.quantity}x ${item.name}`;
      lines.push(nameLine);
      if (item.variation) {
        const v = String(item.variation);
        const cap = v.charAt(0).toUpperCase() + v.slice(1);
        // Print variation on next line in normal size to avoid overflow
        lines.push(NORMAL_FONT);
        lines.push(`(${cap}) (${v})`);
        // Restore medium for next item line
        lines.push(MEDIUM_FONT);
      }
    });

    // Footer
    lines.push('-'.repeat(32));
    // Footer should be small and NOT bold
    lines.push(BOLD_OFF);
    lines.push(NORMAL_FONT);
    lines.push(`Printed at ${date} ${time}`);
    lines.push('\n', '\n', '\n', CUT);

    return lines;
  }

  public generateBillESCData(billData: any): string[] {
    const { kot, customer, includeGST = true, discount = 0, discountType = 'percentage', paymentMethod = 'cash' } = billData;
    // Use business date (not calendar date) for consistent bill dating
    // This ensures bills printed after midnight but before business day end show the correct business date
    const { date, time } = getFormattedBusinessDateTime();

    // Get restaurant settings for dynamic information
    const restaurantInfo = restaurantSettingsManager.getRestaurantSettings();

    // ESC/POS commands
    const ESC = '\x1B', GS = '\x1D';
    const RESET = ESC + '@';
    const BOLD_ON = ESC + 'E' + '\x01', BOLD_OFF = ESC + 'E' + '\x00';
    const CUT = GS + 'V' + '\x00';
    const FEED3 = ESC + 'd' + '\x03';

    // Font size commands for big text
    const LARGE_FONT = ESC + '!' + '\x30';  // Large font (24x48 dots) for grand total
    const MEDIUM_FONT = ESC + '!' + '\x20'; // Medium font (16x32 dots) for order type
    const NORMAL_FONT = ESC + '!' + '\x00'; // Normal font (12x24 dots) for other content

    // Adjusted font sizes
    const GRAND_TOTAL_FONT = ESC + '!' + '\x20'; // Medium font (16x32 dots) for grand total - slightly smaller
    const ORDER_FONT = ESC + '!' + '\x30'; // Large font (24x48 dots) for order type - slightly larger
    // Line spacing controls to match preferred gap below order type
    const SET_LINE_SPACING_DEFAULT = ESC + '2'; // Default spacing (1/6")
    // Fine-grained line spacing controls
    const LS_TIGHT = ESC + '3' + '\x18';  // 24-dot spacing (tight grouping)
    const LS_NORMAL = ESC + '3' + '\x20'; // 32-dot spacing (reset)
    const LS_HEADER_SUBTLE = ESC + '3' + '\x1A'; // 26-dot spacing (slight increase under DINE-IN)
    const LS_FOOTER_SUBTLE = ESC + '3' + '\x1A'; // 26-dot spacing (slight increase after UNSETTLED/PAYMENT)
    // Dot-feed for firmware that ignores ESC 3 spacing (adds 3-dot gap)
    const DF_HEADER = ESC + 'J' + '\x03';
    const DF_FOOTER = ESC + 'J' + '\x03';
    // Use ASCII-safe currency to avoid garbled ₹ on 58mm printers
    const CURRENCY = 'Rs ';

    // Maximum bold and density commands for darker text
    const MAX_BOLD = ESC + 'E' + '\x01';     // Bold on
    const HIGH_DENSITY = ESC + '7' + '\x00' + '\x00' + '\x00'; // High density printing
    // Force ASCII code page (USA) for safer glyphs on thermal printers
    const CODEPAGE_ASCII = ESC + 't' + '\x00';

    // Center alignment
    const CENTER_ALIGN = ESC + 'a' + '\x01';
    const LEFT_ALIGN = ESC + 'a' + '\x00';

    let subtotal = kot.items.reduce((sum: number, item: any) => sum + (item.price * item.quantity), 0);
    const discountAmount = discountType === 'percentage' ? (subtotal * discount) / 100 : discount;
    const finalSubtotalAfterDiscount = subtotal - discountAmount;

    // Get GST settings for dynamic rates
    const gstSettings = gstSettingsManager.getGSTSettings();
    const cgstAmount = includeGST ? (finalSubtotalAfterDiscount * gstSettings.cgstRate) / 100 : 0;
    const sgstAmount = includeGST ? (finalSubtotalAfterDiscount * gstSettings.sgstRate) / 100 : 0;
    const grandTotal = finalSubtotalAfterDiscount + cgstAmount + sgstAmount;
    
    // Round off grand total to nearest whole number
    const roundedGrandTotal = Math.round(grandTotal);
    
    // Calculate round off amount
    const roundOffAmount = roundedGrandTotal - grandTotal;

    const lines: string[] = [
      RESET,
      CODEPAGE_ASCII,
      ESC + 'd' + '\x00',
      BOLD_ON,
      HIGH_DENSITY,
      MAX_BOLD,

      // Header - Centered
      CENTER_ALIGN,
      restaurantInfo.name.toUpperCase(),
      (restaurantInfo.address || 'Mumbai Style Chinese & Indian'),
      `Phone: ${restaurantInfo.phone || '+91 9876543210'}`,

      // Order type - Large font, centered; slightly increased gap below header
      ORDER_FONT + LS_HEADER_SUBTLE + (billData.orderType || 'DINE IN').toUpperCase(),

      // GSTIN and invoice lines - Left aligned, small, not bold
      // Keep GSTIN immediately under the order type with tighter gap; merge commands to avoid extra newline
      // Add a guaranteed tiny dot-feed before GSTIN to ensure visible gap on APK printers
      LEFT_ALIGN + BOLD_OFF + NORMAL_FONT + DF_HEADER + `GSTIN: ${restaurantInfo.gst || '27ABCDE1234F1Z5'}`,
      // Reset to normal spacing for section divider and details (30 columns for stricter right margin)
      LS_NORMAL + '-'.repeat(30),
      `Invoice ID: ${kot.kotNumber}`,
      // Conditionally show table information based on order type
      ...(billData.orderType === 'delivery' ? [] : [`Table: ${kot.tableId}`]),
      `Date: ${date} Time: ${time}`,
    ];

    if (customer && customer.name) {
      lines.push(`CUSTOMER: ${customer.name.toUpperCase()}`);
      if (customer.phone) {
        lines.push(`PHONE: ${customer.phone}`);
      }
      if (customer.address) {
        // Allow full address printing - split long addresses across multiple lines
        const maxLineLength = 45; // Increased for QZ Tray
        if (customer.address.length <= maxLineLength) {
          lines.push(`ADDRESS: ${customer.address}`);
        } else {
          // Split long addresses into multiple lines
          const words = customer.address.split(' ');
          let currentLine = 'ADDRESS: ';
          let lineCount = 0;
          const maxLines = 3; // Maximum 3 lines for address
          
          for (const word of words) {
            if (currentLine.length + word.length + 1 <= maxLineLength && lineCount < maxLines) {
              currentLine += (currentLine === 'ADDRESS: ' ? '' : ' ') + word;
            } else if (lineCount < maxLines - 1) {
              lines.push(currentLine);
              currentLine = '         ' + word; // Indent continuation lines
              lineCount++;
            } else {
              // Last line - truncate if necessary
              if (currentLine.length + word.length + 1 <= maxLineLength) {
                currentLine += ' ' + word;
              } else {
                currentLine += '...';
                break;
              }
            }
          }
          lines.push(currentLine);
        }
      }
    }

    // Separator and item header (58mm) — use 30 columns for stricter right margin
    lines.push('-'.repeat(30));
    lines.push(pad('Order', 16) + pad('Price', 7, 'right') + pad('Amount', 7, 'right'));
    lines.push('-'.repeat(30));

    kot.items.forEach((item: any) => {
      const baseName = item.name || '';
      const nameWithVar = item.variation ? `${baseName} (${String(item.variation).charAt(0).toUpperCase() + String(item.variation).slice(1)})` : baseName;
      const itemLabel = `${item.quantity}X ${nameWithVar}`;
      const amt = item.quantity * item.price;
      // Wrap the item label to the left column width (16) without breaking words
      const wrapWidth = 16;
      const words = itemLabel.split(' ');
      const wrapped: string[] = [];
      let current = '';
      for (const w of words) {
        const sep = current.length === 0 ? '' : ' ';
        if ((current + sep + w).length <= wrapWidth) {
          current = current + sep + w;
        } else {
          if (current) wrapped.push(current);
          // If a single word is too long, hard-split it
          if (w.length > wrapWidth) {
            let start = 0;
            while (start < w.length) {
              wrapped.push(w.substring(start, start + wrapWidth));
              start += wrapWidth;
            }
            current = '';
          } else {
            current = w;
          }
        }
      }
      if (current) wrapped.push(current);

      // First line includes price and amount; subsequent lines only continue the name
      wrapped.forEach((lineText, idx) => {
        const left = pad(lineText, wrapWidth);
        const mid = idx === 0 ? pad(item.price.toFixed(2), 7, 'right') : pad('', 7, 'right');
        const right = idx === 0 ? pad(amt.toFixed(2), 7, 'right') : pad('', 7, 'right');
        lines.push(left + mid + right);
      });
    });

    // Totals section for 58mm — 30 columns and wider amount field (currency fits)
    lines.push('-'.repeat(30));
    lines.push(pad('Sub Total:', 20) + pad(CURRENCY + finalSubtotalAfterDiscount.toFixed(2), 10, 'right'));

    if (discount > 0) {
      lines.push(pad(`Discount (${discount}${discountType === 'percentage' ? '%' : ''}):`, 24) + 
                 pad('-' + CURRENCY + discountAmount.toFixed(2), 8, 'right'));
    }

    if (includeGST) {
      lines.push(pad(`CGST (${gstSettings.cgstRate}%):`, 20) + pad(CURRENCY + cgstAmount.toFixed(2), 10, 'right'));
      lines.push(pad(`SGST (${gstSettings.sgstRate}%):`, 20) + pad(CURRENCY + sgstAmount.toFixed(2), 10, 'right'));
    }
    
    // Show round off amount
    if (Math.abs(roundOffAmount) > 0.01) {
      const roundOffText = roundOffAmount > 0 ? `+${roundOffAmount.toFixed(2)}` : roundOffAmount.toFixed(2);
      lines.push(pad('Round off:', 20) + pad(roundOffText.replace(/^/, CURRENCY), 10, 'right'));
    }

    // Total quantity
    const totalQty = kot.items.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0);
    lines.push(pad('Total Qty:', 20) + pad(String(totalQty), 10, 'right'));

    // Separator above Bill Total
    lines.push('-'.repeat(30));
    // Bill Total in one line, smaller font, amount right-aligned
    lines.push(NORMAL_FONT);
    lines.push(
      pad('Bill Total:', 20) +
      pad(CURRENCY + roundedGrandTotal.toFixed(2), 10, 'right')
    );
    
    // Value and Outstanding
    lines.push('Value:');
    lines.push('-'.repeat(30));
    lines.push(pad('Outstanding:', 20) + pad(CURRENCY + roundedGrandTotal.toFixed(2), 10, 'right'));
    lines.push('-'.repeat(30));
    
    // Show payment method or UNSETTLED based on what's provided
    if (paymentMethod && paymentMethod !== 'cash') {
      // Show payment method in big bold font with subtle extra gap after
      lines.push(CENTER_ALIGN + LARGE_FONT + LS_FOOTER_SUBTLE + `PAYMENT: ${paymentMethod.toUpperCase()}`);
    } else {
      // Show UNSETTLED in big bold font with subtle extra gap after
      lines.push(CENTER_ALIGN + LARGE_FONT + LS_FOOTER_SUBTLE + 'UNSETTLED');
    }
    // Thank you lines (centered, small) with tight grouping; ensure normal font
    // Add a guaranteed tiny dot-feed before thank you to ensure visible gap after UNSETTLED/PAYMENT
    lines.push(CENTER_ALIGN + NORMAL_FONT + DF_FOOTER + LS_TIGHT + 'Thank you for dining with us!');
    lines.push(CENTER_ALIGN + NORMAL_FONT + LS_TIGHT + 'Visit us again soon!');
    
    // Footer printed at (small, left, non-bold) with tight spacing
    // Footer printed at (small, left, non-bold) with tight spacing (merged to avoid extra newline)
    lines.push(LEFT_ALIGN + BOLD_OFF + NORMAL_FONT + LS_TIGHT + `Printed at ${date} ${time}`);
    // Restore normal spacing and perform cut without extra feed line
    lines.push(LS_NORMAL + FEED3 + CUT);

    return lines;
  }

  // Print Table Transfer Status
  async printTableTransfer(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): Promise<boolean> {
    // Clean old print requests from queue
    this.cleanPrintQueue();
    
    // Prevent multiple simultaneous prints
    if (this.isPrinting) {
      console.warn('Print already in progress, skipping duplicate request');
      return false;
    }

    // Prevent printing too soon after connection (queue backlog protection)
    if (!this.isPrintingAllowed()) {
      console.warn('🚫 Printing blocked - too soon after printer connection');
      return false;
    }

    this.isPrinting = true;

    try {
      if (!this.isConnected) {
        const connected = await this.connect();
        if (!connected) return false;
      }

      if (!this.defaultPrinter) {
        console.warn('No printer selected for Table Transfer. Attempting to find one...');
        const found = await this.findThermalPrinter();
        if (!found) return false;
      }

      const data = this.generateTableTransferESCData(transferData);
      console.log('Table Transfer print data length:', data.length);

      // Create printer configuration optimized for 58mm thermal printers
      const config = qz.configs.create(this.defaultPrinter, {
        colorType: 'monochrome',
        copies: 1,
        density: 15, // Maximum density for very dark/bold print
        duplex: false,
        jobName: `TableTransfer_${transferData.kotNumber}_${Date.now()}`,
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        orientation: 'portrait',
        rasterize: false,
        scaleContent: false, // Don't scale for thermal printers
        size: { width: 3.15, height: 0 }, // 80mm paper width (3.15 inches)
        units: 'in',
        interpolation: 'nearest-neighbor',
        silent: true // Enable silent printing to avoid dialog
      });

      // Convert string array to proper format for QZ Tray
      const printData = data.map(line => ({ type: 'raw', data: line + '\r\n' })); // Add newline to each raw command
      
      await qz.print(config, printData);
      
      console.log('✅ Table Transfer Status printed successfully via QZ Tray');
      this.isPrinting = false;
      return true;

    } catch (error) {
      console.error('❌ Table Transfer print failed:', error);
      this.isPrinting = false;
      return false;
    }
  }





    

  // Generate ESC/POS data for Table Transfer Status
  private generateTableTransferESCData(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): string[] {
    // ESC/POS command constants for Everycom 80mm printers
    const ESC = '\x1B', GS = '\x1D';
    const RESET = ESC + '@';
    const BOLD_ON = ESC + 'E' + '\x01', BOLD_OFF = ESC + 'E' + '\x00';
    const CUT = GS + 'V' + '\x00';
    
    // Font size commands for Everycom 80mm
    const LARGE_FONT = ESC + '!' + '\x30';  // Large font (24x48 dots) for header
    const MEDIUM_FONT = ESC + '!' + '\x20'; // Medium font (16x32 dots) for content
    const NORMAL_FONT = ESC + '!' + '\x00'; // Normal font (12x24 dots) for fallback
    
    // Center alignment - ensure all text is centered
    const CENTER_ALIGN = ESC + 'a' + '\x01';
    const LEFT_ALIGN = ESC + 'a' + '\x00';
    
    // Maximum bold and density commands for darkest text
    const MAX_BOLD = ESC + 'E' + '\x01';     // Bold on
    const HIGH_DENSITY = ESC + '7' + '\x00' + '\x00' + '\x00'; // High density printing
    
    // Paper positioning commands to prevent cutting
    const TOP_MARGIN = ESC + 'd' + '\x00';   // No top margin
    const BOTTOM_MARGIN = ESC + 'd' + '\x00'; // No bottom margin
    const FEED3 = ESC + 'd' + '\x03';        // Extra feeds to ensure clean cut
    
    // Enhanced KOT cleaning - remove ALL special characters including x39
    const cleanKOTNumber = transferData.kotNumber.replace(/[^a-zA-Z0-9]/g, '');
    
    const lines: string[] = [
      RESET,                    // Initialize printer
      TOP_MARGIN,               // No top margin
      BOTTOM_MARGIN,            // No bottom margin
      HIGH_DENSITY,             // High density for darkest text
      MAX_BOLD,                 // Maximum bold
      CENTER_ALIGN,             // Center alignment for ALL text
      LARGE_FONT,               // Large font for header
      'TABLE TRANSFER STATUS',  // Header (large and maximum bold, centered)
      MEDIUM_FONT,              // Medium font for content (slightly smaller than header)
      '====================',   // Separator line (centered)
      `KOT ${cleanKOTNumber} OF`, // KOT information (centered)
      `TABLE ${transferData.sourceTable}`, // Source table (centered)
      'TRANSFERRED TO',         // Transfer action (centered)
      `TABLE ${transferData.destinationTable}`, // Destination table (centered)
      '====================',   // Separator line (centered)
      '',                       // Small space before cut
      BOLD_OFF,                 // Turn off bold
      LEFT_ALIGN,               // Reset to left alignment
      FEED3,                    // Feed few lines to avoid partial cuts
      CUT                       // Cut paper
    ];

    return lines;
  }
}

const qzTrayService = new QZTrayService();
export default qzTrayService;