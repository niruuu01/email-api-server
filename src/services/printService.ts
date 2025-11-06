// Unified Print Service
// Handles both thermal printer and browser printing

import { KOT } from '../utils/kotStorage';
import { Customer } from '../utils/customerStorage';
import { getGlobalPrinterService, isThermalPrinterAvailable } from './thermalPrinter';
import { getGlobalMobilePrinter, isMobilePrinterAvailable } from './mobileThermalPrinter';
import { getNativeBluetoothPrinter, isNativeBluetoothAvailable } from './nativeBluetoothPrinter';
import { thermalFormatter } from '../utils/thermalPrintFormatter';
import { gstSettingsManager } from '../utils/gstSettings';
import { restaurantSettingsManager } from '../utils/restaurantSettings';
import { CustomerOrder } from '../utils/customerOrdersStorage';
import { getFormattedBusinessDateTime, getBusinessDate } from '../utils/businessDateUtils';
import qzTrayService from './qzTrayService';
import { ThermalPrinterService } from './thermalPrinter';
import { getPreferredPrinter } from '../utils/printerPreferences';
import { getRawBTPrinter, isRawBTAvailable } from './rawbtPrinter';

declare global {
  interface Window {
    electronAPI?: {
      printHTML: (htmlContent: string) => Promise<boolean>;
      invoke: (channel: string, ...args: any[]) => Promise<any>;
    };
  }
}

// Helper to detect if running in Electron
const isElectron = () => window.electronAPI !== undefined;

export interface SplitPayment {
  method: 'cash' | 'card' | 'upi' | 'online' | 'wallet';
  amount: number;
}

export interface PrintOptions {
  includeGST?: boolean;
  discount?: number;
  discountType?: 'percentage' | 'fixed';
  paymentMethod?: string;
  customerNotes?: string;
  isReprint?: boolean;
  modifications?: Array<{
    type: 'added' | 'removed' | 'quantity_changed';
    itemName: string;
    oldQuantity?: number;
    newQuantity?: number;
    timestamp: string;
  }>;
  orderType?: 'dine-in' | 'delivery' | 'takeaway';
  splitPayments?: SplitPayment[];
  gstSettings?: any;
  isSettlementPrint?: boolean;
  invoiceId?: string;
}

export class PrintService {
  private static queueClearedOnReconnect: boolean = false;
  // Convert ESC/POS string lines into raw bytes payload matching QZ format
  private static buildEscPosPayload(lines: string[]): Uint8Array {
    const encoder = new TextEncoder();
    const joined = lines.map(l => l + '\r\n').join('');
    return encoder.encode(joined);
  }

  // Initialize print queue protection
  static initializeQueueProtection(): void {
    // Clear queues when page loads to prevent automatic printing
    window.addEventListener('load', () => {
      console.log('🔄 Page loaded - clearing print queues to prevent automatic printing...');
      this.clearAllPrintQueues();
    });

    // Clear queues when printer reconnects
    window.addEventListener('focus', () => {
      if (!this.queueClearedOnReconnect) {
        console.log('🔄 Window focused - clearing print queues to prevent automatic printing...');
        this.clearAllPrintQueues();
        this.queueClearedOnReconnect = true;
      }
    });

    // Reset flag when window loses focus
    window.addEventListener('blur', () => {
      this.queueClearedOnReconnect = false;
    });
  }

  // Emergency method to clear all print queues
  static async clearAllPrintQueues(): Promise<void> {
    console.log('🧹 Clearing all print queues to prevent continuous printing...');
    
    try {
      // Clear QZ Tray queue only if already connected (avoid triggering trust popup)
      const qzStatus = qzTrayService.getStatus();
      if (qzStatus.connected) {
        await qzTrayService.clearAllPrintQueues();
      }
      
      console.log('✅ All print queues cleared');
    } catch (error) {
      console.error('❌ Error clearing print queues:', error);
    }
  }

  // Emergency stop all printing operations
  static async emergencyStopPrinting(): Promise<void> {
    console.log('🚨 EMERGENCY STOP: Stopping all printing operations...');
    
    try {
      // Stop QZ Tray printing
      await qzTrayService.forceCleanup();
      
      console.log('🛑 Emergency stop completed');
    } catch (error) {
      console.error('❌ Error during emergency stop:', error);
    }
  }

  // Print KOT (Kitchen Order Ticket) via browser only
  static async printKOT(kot: KOT, options: PrintOptions = {}): Promise<boolean> {
    try {
      // Prefer Electron silent print to preserve current HTML formatting
      if (isElectron() && window.electronAPI) {
        const orderType = options.orderType || 'dine-in';
        const html = this.generateKOTContent(kot, orderType);
        const success = await window.electronAPI.printHTML(html);
        if (success) return true;
      }

      // Try RawBT on Android first (no browser prompts)
      try {
        const rawbtAvailable = await isRawBTAvailable();
        if (rawbtAvailable) {
          console.log('Attempting RawBT print for KOT...');
          const rawbt = getRawBTPrinter();
          const orderType = options.orderType || 'dine-in';
          const thermalContent = thermalFormatter.formatKOT(kot, orderType);
          const ok = await rawbt.printContent(thermalContent, 'kot');
          if (ok) {
            console.log('KOT printed via RawBT');
            return true;
          }
        }
      } catch (err) {
        console.warn('RawBT KOT print attempt failed; falling back to native path', err);
      }

      // Try native Android Bluetooth printing first with enhanced retry logic
      if (isNativeBluetoothAvailable()) {
        try {
          console.log('Attempting native Android Bluetooth print for KOT...');
          const nativePrinter = getNativeBluetoothPrinter();

          // Enhanced retry logic with multiple attempts and longer delays
          let connected = false;
          const maxConnectionAttempts = 4; // Increased from 2
          
          for (let attempt = 1; attempt <= maxConnectionAttempts; attempt++) {
            console.log(`[PrintService] Connection attempt ${attempt}/${maxConnectionAttempts}`);
            
            // Check if already connected
            connected = await nativePrinter.hasLiveConnection();
            if (connected) {
              console.log(`[PrintService] Using existing connection on attempt ${attempt}`);
              break;
            }
            
            // Attempt to connect
            connected = await nativePrinter.connectPreferredOrFirst();
            if (connected) {
              console.log(`[PrintService] Connected successfully on attempt ${attempt}`);
              break;
            }
            
            // If not the last attempt, wait before retrying
            if (attempt < maxConnectionAttempts) {
              const retryDelay = 3000 + (attempt * 1000); // Progressive delay: 4s, 5s, 6s
              console.warn(`[PrintService] Connection attempt ${attempt} failed; retrying after ${retryDelay}ms...`);
              await new Promise(res => setTimeout(res, retryDelay));
            }
          }

          if (connected) {
            // Use compact text formatter to match RawBT/sample KOT layout across APK
            const orderTypeLabel = options.orderType || 'dine-in';
            const thermalContent = thermalFormatter.formatKOT(kot, orderTypeLabel);
            const success = await nativePrinter.printContent(thermalContent, 'kot');
            if (success) {
              console.log('KOT printed via native Android Bluetooth (compact text layout)');
              return true;
            } else {
              console.warn('Native Bluetooth text print returned false for KOT after all retries');
            }
          } else {
            console.warn(`No bonded Bluetooth printers found or connection failed after ${maxConnectionAttempts} attempts for KOT`);
          }
        } catch (err) {
          console.warn('Native Android Bluetooth KOT print failed after enhanced retries', err);
        }
      }

      // Try mobile thermal printer (Web Bluetooth)
      const mobilePrinter = getGlobalMobilePrinter();
      if (!isNativeBluetoothAvailable() && isMobilePrinterAvailable() && mobilePrinter) {
        try {
          console.log('Attempting mobile thermal printer (Bluetooth) for KOT with compact text layout...');
          const orderTypeLabel = options.orderType || 'dine-in';
          const thermalContent = thermalFormatter.formatKOT(kot, orderTypeLabel);
          const success = await mobilePrinter.printContent(thermalContent, 'kot');
          if (success) {
            console.log('KOT printed via mobile thermal printer');
            return true;
          }
        } catch (err) {
          console.warn('Mobile thermal KOT print failed, falling back', err);
        }
      }

      // Fallback: avoid opening external browser on Android (native/mobile already attempted)
      if (!isNativeBluetoothAvailable() && !isMobilePrinterAvailable()) {
        console.log('No native printing available, using browser fallback for KOT');
        return this.browserPrintKOT(kot, options);
      }
      
      // On Android, prefer to fail rather than fallback to browser to avoid confusion
      console.warn('Native/mobile printing failed for KOT on Android; not falling back to browser to avoid user confusion');
      return false;
    } catch (error) {
      console.error('Print KOT error:', error);
      // Only use browser fallback when not on Android/mobile platforms
      if (!isNativeBluetoothAvailable() && !isMobilePrinterAvailable()) {
        console.log('Using browser fallback due to error on non-Android platform');
        return this.browserPrintKOT(kot, options);
      }
      console.warn('Print error on Android/mobile platform; not falling back to browser');
      return false;
    }
  }

  // Print Bill with mobile support
  static async printBill(
    kot: KOT, 
    customer: Customer | null, 
    options: PrintOptions = {}
  ): Promise<boolean> {
    try {
      // Prefer Electron silent print to preserve exact HTML/CSS formatting
      if (isElectron() && window.electronAPI) {
        const billContent = this.generateBillContent(kot, customer, options);
        const success = await window.electronAPI.printHTML(billContent);
        if (success) {
            this.storePrintedBillData(kot, customer, options);
            // Dispatch settlement event for UI refresh when settling via print
            if (options.isSettlementPrint) {
              window.dispatchEvent(new CustomEvent('billSettled'));
              window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
              console.log('🔔 [PrintService] Dispatched billSettled after settlement print');
            }
            return true;
          }
      }

      // Try RawBT on Android first (use unified ESC/POS bill layout)
      try {
        const rawbtAvailable = await isRawBTAvailable();
        if (rawbtAvailable) {
          console.log('Attempting RawBT print for Bill (ESC/POS parity)...');
          const rawbt = getRawBTPrinter();
          const escLines = qzTrayService.generateBillESCData({
            kot,
            customer,
            includeGST: options.includeGST ?? true,
            discount: options.discount ?? 0,
            discountType: options.discountType ?? 'percentage',
            paymentMethod: options.paymentMethod ?? 'cash',
            orderType: options.orderType ?? 'dine-in'
          });
          // Extract and persist Invoice ID for RawBT prints from ESC/POS lines
          const invLine = escLines.find(l => /Invoice ID:\s*([A-Z0-9\-]+)/.test(l));
          if (invLine) {
            const m = invLine.match(/Invoice ID:\s*([A-Z0-9\-]+)/);
            if (m) options.invoiceId = m[1];
          }
          const ok = await rawbt.printEscPos(escLines);
          if (ok) {
            this.storePrintedBillData(kot, customer, options);
            if (options.isSettlementPrint) {
              window.dispatchEvent(new CustomEvent('billSettled'));
              window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
              console.log('🔔 [PrintService] Dispatched billSettled after settlement print (RawBT)');
            }
            console.log('Bill printed via RawBT');
            return true;
          }
        }
      } catch (err) {
        console.warn('RawBT Bill print attempt failed; falling back to native path', err);
      }

      // Try native Android Bluetooth printing first
      if (isNativeBluetoothAvailable()) {
        try {
          console.log('Attempting native Android Bluetooth print for Bill...');
          const nativePrinter = getNativeBluetoothPrinter();
          const connected = await nativePrinter.connectPreferredOrFirst();
          if (connected) {
            // Use ESC/POS payload generated by the same formatter as USB (QZ)
            const escLines = qzTrayService.generateBillESCData({
              kot,
              customer,
              includeGST: options.includeGST ?? true,
              discount: options.discount ?? 0,
              discountType: options.discountType ?? 'percentage',
              paymentMethod: options.paymentMethod ?? 'cash',
              orderType: options.orderType ?? 'dine-in'
            });
            const escBytes = this.buildEscPosPayload(escLines);
            const success = await nativePrinter.writeEscPos(escBytes);
            if (success) {
              this.storePrintedBillData(kot, customer, options);
              if (options.isSettlementPrint) {
                window.dispatchEvent(new CustomEvent('billSettled'));
                window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
                console.log('🔔 [PrintService] Dispatched billSettled after settlement print (native)');
              }
              console.log('Bill printed via native Android Bluetooth (ESC/POS, matching USB format)');
              return true;
            } else {
              console.warn('Native Bluetooth print returned false for Bill');
            }
          } else {
            console.warn('No bonded Bluetooth printers found or connection failed for Bill');
          }
        } catch (err) {
          console.warn('Native Android Bluetooth Bill print failed, falling back', err);
        }

        // One-shot direct address retry using preferred printer before fallback
        try {
          const pref = getPreferredPrinter();
          if (pref?.address) {
            console.log('Retrying Bill via direct address connect:', pref.address);
            const nativePrinter = getNativeBluetoothPrinter();
            const ok = await nativePrinter.connect(pref.address);
            if (ok) {
              const escLines = qzTrayService.generateBillESCData({
                kot,
                customer,
                includeGST: options.includeGST ?? true,
                discount: options.discount ?? 0,
                discountType: options.discountType ?? 'percentage',
                paymentMethod: options.paymentMethod ?? 'cash',
                orderType: options.orderType ?? 'dine-in'
              });
              const escBytes = this.buildEscPosPayload(escLines);
              const success = await nativePrinter.writeEscPos(escBytes);
              if (success) {
                this.storePrintedBillData(kot, customer, options);
                if (options.isSettlementPrint) {
                  window.dispatchEvent(new CustomEvent('billSettled'));
                  window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
                  console.log('🔔 [PrintService] Dispatched billSettled after settlement print (native retry)');
                }
                return true;
              }
            }
          }
        } catch (e) {
          console.warn('Direct address retry for Bill failed', e);
        }
      }

      // Try mobile thermal printer (Web Bluetooth)
      const mobilePrinter = getGlobalMobilePrinter();
      if (isMobilePrinterAvailable() && mobilePrinter) {
        try {
          console.log('Attempting mobile thermal printer (Bluetooth) for Bill (ESC/POS parity)...');
          const escLines = qzTrayService.generateBillESCData({
            kot,
            customer,
            includeGST: options.includeGST ?? true,
            discount: options.discount ?? 0,
            discountType: options.discountType ?? 'percentage',
            paymentMethod: options.paymentMethod ?? 'cash',
            orderType: options.orderType ?? 'dine-in'
          });
          const success = await mobilePrinter.printEscPos(escLines);
          if (success) {
            this.storePrintedBillData(kot, customer, options);
            if (options.isSettlementPrint) {
              window.dispatchEvent(new CustomEvent('billSettled'));
              window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
              console.log('🔔 [PrintService] Dispatched billSettled after settlement print (mobile)');
            }
            console.log('Bill printed via mobile thermal printer');
            return true;
          }
        } catch (err) {
          console.warn('Mobile thermal Bill print failed, falling back', err);
        }
      }

      // Fallback: avoid opening external browser on Android (native/mobile/RawBT already attempted)
      if (!isNativeBluetoothAvailable() && !isMobilePrinterAvailable()) {
        console.log('No native/mobile printing available, using browser fallback for Bill');
        const success = this.browserPrintBill(kot, customer, options);
        if (success) {
          this.storePrintedBillData(kot, customer, options);
          if (options.isSettlementPrint) {
            window.dispatchEvent(new CustomEvent('billSettled'));
            window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
            console.log('🔔 [PrintService] Dispatched billSettled after settlement print (browser fallback)');
          }
        }
        return success;
      }
      console.warn('Native/mobile/RawBT printing failed for Bill on Android; not falling back to browser to avoid user confusion');
      return false;
    } catch (error) {
      console.error('Print bill error:', error);
      return false;
    }
  }

  // Record settlement without printing and persist in Printed Bills
  static recordSettlementWithoutPrint(
    kot: KOT,
    customer: Customer | null,
    options: PrintOptions = {}
  ): void {
    try {
      const merged: PrintOptions = {
        ...options,
        isSettlementPrint: true
      };
      this.storePrintedBillData(kot, customer, merged);
      // Notify listeners to refresh Printed Bills UI
      window.dispatchEvent(new CustomEvent('billSettled'));
      window.dispatchEvent(new CustomEvent('printedBillsRefresh'));
    } catch (error) {
      console.error('Record settlement without print failed:', error);
    }
  }

  // Store printed bill data for management
  private static storePrintedBillData(
    kot: KOT, 
    customer: Customer | null, 
    options: PrintOptions
  ): void {
    try {
      const {
        includeGST = true,
        discount = 0,
        discountType = 'percentage',
        paymentMethod = 'cash',
        isReprint = false,
        modifications = [],
        splitPayments = []
      } = options;

      // Don't store split-bill records in printed bills data
      // Split payments are handled separately in sales manager to avoid duplicates
      if (paymentMethod === 'split-bill' || splitPayments.length > 0) {
        console.log('📄 Skipping split-bill record storage - handled by sales manager');
        return; // Don't store split bills in printed bills data
      }

      // Create printed bill record
      const printedBill = {
        id: `BILL_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        kotNumber: kot.kotNumber,
        tableId: kot.tableId,
        customerName: customer?.name,
        customerPhone: customer?.phone,
        originalItems: kot.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          total: Math.round(item.price * item.quantity)
        })),
        originalAmount: Math.round(kot.totalAmount),
        paymentMethod,
        printTime: new Date().toISOString(),
        modifications: modifications,
        includeGST,
        discount,
        discountType,
        orderType: kot.orderType || 'dine-in',
        isSettled: !!options.isSettlementPrint,
        invoiceId: options.invoiceId
      };

      // Load existing printed bills
      const existingBills = JSON.parse(localStorage.getItem('printedBillsData') || '[]');

      const existingBillIndex = existingBills.findIndex((bill: any) => bill.kotNumber === kot.kotNumber);

      // Build a deterministic items signature for robust matching
      const currentItemsSignature = kot.items
        .map((i: any) => `${i.name}|${i.quantity}|${i.price}`)
        .sort()
        .join(';');

      // Find the best TEMP unsettled match for this table using amount and items signature
      const findBestTempUnsettledIndex = () => {
        const candidates = existingBills
          .map((bill: any, idx: number) => ({ bill, idx }))
          .filter(({ bill }) =>
            bill.tableId === kot.tableId &&
            bill.isSettled === false &&
            typeof bill.kotNumber === 'string' && bill.kotNumber.startsWith('TEMP_')
          );
        if (candidates.length === 0) return -1;

        // Try exact match by amount and items signature first
        const exact = candidates.find(({ bill }) => {
          const sig = (bill.originalItems || [])
            .map((i: any) => `${i.name}|${i.quantity}|${i.price}`)
            .sort()
            .join(';');
          return bill.originalAmount === Math.round(kot.totalAmount) && sig === currentItemsSignature;
        });
        if (exact) return exact.idx;

        // Otherwise, pick the most recent printed TEMP card for this table
        const latest = candidates.reduce((best, cur) => {
          const bestTime = new Date(best.bill.printTime || best.bill.lastModified || 0).getTime();
          const curTime = new Date(cur.bill.printTime || cur.bill.lastModified || 0).getTime();
          return curTime > bestTime ? cur : best;
        });
        return latest.idx;
      };
      
      // If this is a settlement print, update the existing bill card instead of creating a new one
      if (options.isSettlementPrint) {
        let indexToUpdate = existingBillIndex !== -1 ? existingBillIndex : findBestTempUnsettledIndex();
        if (indexToUpdate !== -1) {
          existingBills[indexToUpdate] = {
            ...existingBills[indexToUpdate],
            kotNumber: kot.kotNumber, // replace TEMP with final KOT number if needed
            paymentMethod,
            isSettled: true,
            lastModified: new Date().toISOString(),
            invoiceId: options.invoiceId || existingBills[indexToUpdate].invoiceId
          };
        } else {
          existingBills.push(printedBill);
        }
      } else if (isReprint) {
        // Reprint updates the existing bill metadata
        if (existingBillIndex !== -1) {
          existingBills[existingBillIndex] = {
            ...existingBills[existingBillIndex],
            printTime: new Date().toISOString(),
            modifications: modifications
          };
        } else {
          existingBills.push(printedBill);
        }
      } else {
        // Initial print: add new record
        existingBills.push(printedBill);
      }

      // Save back to localStorage
      localStorage.setItem('printedBillsData', JSON.stringify(existingBills));
      
      console.log('📄 Printed bill data stored:', printedBill);
      console.log('📄 Total bills in storage now:', existingBills.length);
      console.log('📄 Storage key used: printedBillsData');
    } catch (error) {
      console.error('Error storing printed bill data:', error);
    }
  }

  // Browser print KOT (existing functionality)
  private static browserPrintKOT(kot: KOT, options: PrintOptions): boolean {
    try {
      const { orderType = 'dine-in' } = options;
      const kotContent = this.generateKOTContent(kot, orderType);
      const printWindow = window.open('', '_blank');
      
      if (printWindow) {
        printWindow.document.write(kotContent);
        printWindow.document.close();
        printWindow.print();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Browser print KOT failed:', error);
      return false;
    }
  }

  // Browser print bill (existing functionality)
  private static browserPrintBill(
    kot: KOT, 
    customer: Customer | null, 
    options: PrintOptions = {}
  ): boolean {
    try {
      const { orderType = 'dine-in' } = options;
      const billContent = this.generateBillContent(kot, customer, options);
      // Extract Invoice ID from generated content and persist on options
      const match = billContent.match(/Invoice ID:\s*([A-Z0-9\-]+)/);
      if (match) {
        options.invoiceId = match[1];
      }
      const printWindow = window.open('', '_blank');
      
      if (printWindow) {
        printWindow.document.write(billContent);
        printWindow.document.close();
        printWindow.print();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Browser print bill failed:', error);
      return false;
    }
  }

  // Helper function to conditionally display table information based on order type
  private static getTableDisplayInfo(kot: KOT, orderType?: string): string {
    if (orderType === 'delivery') {
      return ''; // Hide completely for delivery orders
    }
    return `Table: ${kot.tableId}`; // Show for order/dine-in
  }
  
  // Test cases for the helper function:
  // getTableDisplayInfo(kot, 'delivery') -> '' (empty string - no table info)
  // getTableDisplayInfo(kot, 'takeaway') -> 'Table: T-01' (shows table info)
  // getTableDisplayInfo(kot, 'dine-in') -> 'Table: T-01' (shows table info)
  // getTableDisplayInfo(kot, undefined) -> 'Table: T-01' (defaults to showing table info)

  // Generate KOT content for browser printing (sample-style with dotted separators and aligned fields)
  private static generateKOTContent(kot: KOT, orderType: string): string {
    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    const itemsHTML = (kot.items && kot.items.length > 0)
      ? kot.items.map(item => {
          const variation = item.variation ? ` (${item.variation})` : '';
          const name = `${item.quantity}x ${item.name}${variation}`;
          return `<div class="item-line">${name}</div>`;
        }).join('')
      : '<div class="item-line">No items</div>';

    const orderTypeLabel = orderType ? orderType.replace('-', ' ').toUpperCase() : 'DINE IN';
    const tableLabel = this.getTableDisplayInfo(kot, orderType) ? ` / ${kot.tableId}` : '';

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>KOT ${kot.kotNumber}</title>
      <style>
        @page { size: 58mm auto; margin: 0; }
        html, body { margin: 0; padding: 0; }
        * { -webkit-print-color-adjust: exact; }
        body {
          width: 58mm;
          font-family: 'Arial Black', Arial, 'Segoe UI', Tahoma, sans-serif;
          font-size: 12px;
          line-height: 1.4;
          color: #000;
          background: #fff;
          -webkit-font-smoothing: none;
          text-rendering: geometricPrecision;
          word-break: break-word;
        }
        .wrap { padding: 8px 6px 10px; box-sizing: border-box; width: 55mm; margin: 0 auto; transform: translateX(-1.2mm); }
        .brand { text-align: center; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; font-weight: 400; font-size: 24px; letter-spacing: 0.1px; line-height: 1.3; margin: 2px 0 6px; }
        .title { text-align: center; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; font-weight: 400; margin: 2px 0; letter-spacing: 0; }
        .subtitle { text-align: center; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; margin: 2px 0; font-weight: 400; }
        .type { text-align: center; font-weight: 700; margin: 4px 0; }
        .meta { text-align: left; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; margin: 4px 0; font-weight: 400; }
        .separator { border-bottom: 1px dashed #000; margin: 6px 0; padding-bottom: 2px; }
        .section-title { font-weight: 700; margin: 4px 0; }
        .item-line { font-size: 14px; font-weight: 700; line-height: 1.5; margin: 4px 0 2px; }
        .printed-at { text-align: left; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; margin-top: 8px; font-weight: 400; line-height: 1.4; white-space: nowrap; }
        @page { margin: 0; }
        @media print { body { margin: 0; } }
      </style>
    </head>
    <body>
      <div class="wrap">
        <div class="brand">${restaurantInfo.name}</div>

        <div class="title">KOT - ${kot.kotNumber}</div>
        <div class="subtitle">${restaurantInfo.name} - POS</div>
        <div class="type">${orderTypeLabel}${tableLabel}</div>

        <div class="meta">Invoice: ${kot.originalKOTNumber || kot.kotNumber}</div>

        <div class="separator"></div>
        <div class="section-title">Order</div>
        <div class="separator"></div>

        ${itemsHTML}

        <div class="separator"></div>
        <div class="printed-at">Printed at ${currentDate} ${currentTime}</div>
      </div>
    </body>
    </html>`;
  }

  // Generate bill content for browser printing
  private static generateBillContent(
    kot: KOT, 
    customer: Customer | null, 
    options: PrintOptions = {}
  ): string {
    const {
      includeGST = true,
      discount = 0,
      discountType = 'percentage',
      paymentMethod = 'cash',
      customerNotes = '',
      splitPayments = []
    } = options;

    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();

    // Generate Invoice ID: INV-ZIK-<DDMMYY>-<COUNTER4>
    const businessDate = getBusinessDate();
    const dd = String(businessDate.getDate()).padStart(2, '0');
    const mm = String(businessDate.getMonth() + 1).padStart(2, '0');
    const yy = String(businessDate.getFullYear()).slice(-2);
    const invoiceDateCode = `${dd}${mm}${yy}`;
    const branchCode = 'ZIK';
    const invoiceKey = `invoice_daily_counter_${invoiceDateCode}`;
    const invoiceCurrent = parseInt(localStorage.getItem(invoiceKey) || '0', 10);
    const invoiceNext = invoiceCurrent + 1;
    localStorage.setItem(invoiceKey, String(invoiceNext));
    const invoiceCounter = String(invoiceNext).padStart(4, '0');
    const invoiceId = `INV-${branchCode}-${invoiceDateCode}-${invoiceCounter}`;

    const gstSettings = gstSettingsManager.getGSTSettings();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    // Calculate totals
    let subtotal = kot.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    const discountAmount = discountType === 'percentage'
      ? (subtotal * discount) / 100
      : discount;

    subtotal -= discountAmount;

    // Calculate GST using proper settings
    const cgstAmount = includeGST ? (subtotal * gstSettings.cgstRate) / 100 : 0;
    const sgstAmount = includeGST ? (subtotal * gstSettings.sgstRate) / 100 : 0;
    const gstAmount = cgstAmount + sgstAmount;
    const grandTotal = subtotal + gstAmount;

    // Derived billing values for printing
    const itemTotalQty = kot.items.reduce((sum, item) => sum + item.quantity, 0);
    const unroundedTotal = subtotal + (includeGST ? gstAmount : 0);
    const roundedTotal = Math.round(unroundedTotal);
    const roundOffAmount = roundedTotal - unroundedTotal;
    const roundOffSign = roundOffAmount >= 0 ? '+' : '-';
    const roundOffAbs = Math.abs(roundOffAmount);
    const totalPaid = (splitPayments && splitPayments.length > 0)
      ? splitPayments.reduce((s, p) => s + p.amount, 0)
      : (options.isSettlementPrint ? roundedTotal : 0);
    const outstandingAmount = Math.max(0, roundedTotal - totalPaid);

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Bill ${kot.kotNumber}</title>
      <style>
        @page { 
          size: 58mm auto; 
          margin: 0; 
        }
        * { 
          margin: 0; 
          padding: 0; 
          box-sizing: border-box; 
        }
        body { 
          font-family: Arial, 'Segoe UI', Tahoma, sans-serif; 
          font-size: 13px; 
          margin: 0; 
          padding: 0; 
          line-height: 1.5;
          background: white;
          color: black;
        }
        .receipt { 
          width: 46mm; 
          margin: 0; 
          padding: 2mm 2mm 2mm 1mm; 
          box-sizing: border-box; 
        }
        .header { 
          text-align: center; 
          margin-bottom: 8px; 
        }
        .header h2 { 
          font-size: 20px; 
          font-weight: 700; 
          margin-bottom: 2px; 
          text-transform: uppercase;
        }
        .header h3 { 
          font-size: 16px; 
          margin: 3px 0; 
          font-weight: 700;
          text-transform: uppercase;
        }
        .header p { 
          font-size: 11px; 
          margin: 1px 0; 
        }
        .bill-details { 
          margin-bottom: 8px; 
          font-size: 11px; 
          line-height: 1.45;
        }
        .customer-details { 
          margin-bottom: 8px; 
          font-size: 11px; 
        }
        .separator {
          border-bottom: 1px dashed #000;
          margin: 5px 0;
        }
        .items-table { 
          width: 100%; 
          border-collapse: separate; 
          border-spacing: 0.5mm 0; 
          margin-bottom: 8px; 
          font-size: 12px;
          table-layout: fixed;
        }
        .items-table th, .items-table td { 
          padding: 1px;
          border: none;
          text-align: left;
          vertical-align: top;
        }
        .items-table th { 
          font-weight: 600; 
          border-bottom: 1px solid #000;
          padding-bottom: 2px;
        }
        .items-table th:nth-child(1) { width: 54%; font-weight: 700; }
        .items-table th:nth-child(2) { width: 21%; text-align: right; padding-right: 4mm; }
        .items-table th:nth-child(3) { width: 25%; text-align: right; font-weight: 600; padding-left: 3mm; padding-right: 3.5mm; }
        .items-table td:nth-child(2) { width: 21%; text-align: right; font-size: 12px; padding-right: 4mm; white-space: nowrap; }
        .items-table td:nth-child(3) { width: 25%; text-align: right; font-weight: 600; font-size: 12px; padding-left: 3mm; padding-right: 3.5mm; white-space: nowrap; }
        .totals { 
          margin-bottom: 8px; 
          font-size: 12px; 
        }
        .total-row { 
          display: flex; 
          justify-content: space-between; 
          margin: 1px 0;
          padding: 1px 0;
        }
        .total-row span:first-child {
          flex: 1;
        }
        .total-row span:last-child {
          font-weight: 600;
          font-size: 13px;
          padding-right: 2mm;
          text-align: right;
        }
        .grand-total { 
          font-weight: 700; 
          font-size: 15px; 
          margin-top: 3px;
          padding: 3px 0;
          border-top: 2px solid #000;
          border-bottom: 1px solid #000;
        }
        .grand-total span { font-size: 14px; }
        .grand-total span:last-child { font-size: 16px; font-weight: 800; }
        .grand-total .total-row {
          justify-content: space-between;
          gap: 10px;
        }
        .payment-status { 
          margin: 6px 0; 
          font-size: 13px; 
          font-weight: 700;
          text-align: center;
        }
        .footer { 
          text-align: center; 
          margin-top: 8px; 
          font-size: 10px; 
        }
        @media print { 
          body { 
            padding: 2mm 3mm 2mm 2mm; 
            font-size: 13px; 
            line-height: 1.5; 
            width: calc(57mm - 4mm);
            max-width: calc(57mm - 4mm);
          }
          .header h2 { font-size: 20px; }
        }
      </style>
    </head>
    <body>
+     <div class="receipt">
      <div class="header">
        <h2>${restaurantInfo.name.toUpperCase()}</h2>
        <p>${restaurantInfo.address}</p>
        <p>Phone: ${restaurantInfo.phone}</p>
        <h3>${(options.orderType || 'dine-in').toUpperCase()}</h3>
        <p>GSTIN: ${restaurantSettingsManager.getGSTNumber()}</p>
      </div>
      
      <div class="separator"></div>
      
      <div class="bill-details">
        <strong>Invoice ID:</strong> ${invoiceId}<br>
        ${this.getTableDisplayInfo(kot, options.orderType) ? `<strong>Table:</strong> ${this.getTableDisplayInfo(kot, options.orderType)}<br>` : ''}
        <strong>Date:</strong> ${currentDate} <strong>Time:</strong> ${currentTime}
      </div>
      
      ${customer ? `
        <div class="customer-details">
          <strong>Customer:</strong> ${customer.name}<br>
          ${customer.phone ? `<strong>Phone:</strong> ${customer.phone}<br>` : ''}
          ${customer.address ? `<strong>Address:</strong> ${customer.address}<br>` : ''}
        </div>
      ` : ''}
      
      <div class="separator"></div>
      
      <table class="items-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Price</th>
            <th>Amt</th>
          </tr>
        </thead>
        <tbody>
          ${kot.items.map(item => `
            <tr>
              <td>${item.quantity}X ${item.name}</td>
              <td>${(item.price).toFixed(2)}</td>
              <td>${(item.price * item.quantity).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div class="separator"></div>
      
      <div class="totals">
        ${discount > 0 ? `
          <div class="total-row">
            <span>Discount (${discountType === 'percentage' ? discount + '%' : 'Fixed'}):</span>
            <span>-₹${discountAmount.toFixed(2)}</span>
          </div>
        ` : ''}
        <div class="total-row">
          <span>Sub Total:</span>
          <span>₹${(subtotal).toFixed(2)}</span>
        </div>
        ${includeGST ? `
          <div class="total-row">
            <span>GST:</span>
            <span>₹${(cgstAmount + sgstAmount).toFixed(2)}</span>
          </div>
        ` : ''}
        <div class="total-row">
          <span>Round off:</span>
          <span>${roundOffSign}₹${roundOffAbs.toFixed(2)}</span>
        </div>
        <div class="total-row">
          <span>Total Qty:</span>
          <span>${itemTotalQty}</span>
        </div>
        <div class="separator"></div>
        <div class="total-row grand-total">
          <span>Bill Total Value:</span>
          <span>₹${roundedTotal.toFixed(2)}</span>
        </div>
        <div class="total-row">
          <span>${outstandingAmount <= 0 ? '<strong>Mode of Payment:</strong>' : 'Outstanding:'}</span>
          <span>${outstandingAmount <= 0 ? (splitPayments.length > 0 ? 'SPLIT BILL' : (paymentMethod ? paymentMethod.toUpperCase() : 'CASH')) : '₹' + outstandingAmount.toFixed(2)}</span>
        </div>
      </div>
      
      <div class="separator"></div>
      
      ${(outstandingAmount <= 0 && splitPayments.length > 0) ? `
      <div class="payment-info">
        <strong>Split Payments:</strong><br>
        ${splitPayments.map((payment) => 
          `${payment.method.toUpperCase()}: ₹${payment.amount.toFixed(2)}`
        ).join('<br>')}
      </div>
    ` : ''}
      ${outstandingAmount > 0 ? '<div class="payment-status">UNSETTLED</div>' : '<div class="payment-status">SETTLED</div>'}
      ${customerNotes ? `
        <div class="notes">
          <strong>Customer Notes:</strong><br>
          ${customerNotes}
        </div>
      ` : ''}
      
      <div class="footer">
        <p>Thank you for dining with us!</p>
        <p>Visit us again soon!</p>
        <p>Printed at ${currentDate} ${currentTime}</p>
      </div>
+     </div>
    </body>
    </html>`;
  }

  // Get print status
  static async getPrintStatus(): Promise<{ 
    thermalAvailable: boolean; 
    qzTrayAvailable: boolean;
    qzTrayConnected: boolean;
    qzPrinterName: string | null;
    queueLength: number 
  }> {
    const printerService = getGlobalPrinterService();
    const qzStatus = qzTrayService.getStatus();
    
    let thermalAvailable = false;
    let queueLength = 0;
    
    if (printerService) {
      const status = printerService.getStatus();
      thermalAvailable = status.connected;
      queueLength = status.queueLength;
    }
    
    return {
      thermalAvailable,
      qzTrayAvailable: qzStatus.qzAvailable,
      qzTrayConnected: qzStatus.connected,
      qzPrinterName: qzStatus.printerName,
      queueLength
    };
  }

  // Print Customer Order KOT
  static async printCustomerOrderKOT(order: CustomerOrder): Promise<boolean> {
    try {
      // Check if running in Electron
      if (isElectron() && window.electronAPI) {
        console.log('Attempting Electron print for customer order KOT...');
        const thermalContent = thermalFormatter.formatCustomerOrderKOT(order);
        const htmlContent = this.generateCustomerOrderKOTHTML(order, thermalContent);
        const success = await window.electronAPI.printHTML(htmlContent);
        if (success) {
          console.log('Customer Order KOT printed via Electron system dialog');
          return true;
        } else {
          console.warn('Electron print failed, falling back to mobile thermal/browser print');
        }
      }

      // Try native Android Bluetooth printing first with session reuse and one reconnect retry
      if (isNativeBluetoothAvailable()) {
        try {
          console.log('Attempting native Android Bluetooth print for customer order KOT...');
          const nativePrinter = getNativeBluetoothPrinter();
          let connected = await nativePrinter.hasLiveConnection();
          if (!connected) {
            connected = await nativePrinter.connectPreferredOrFirst();
          }
          if (!connected) {
            console.warn('Initial Bluetooth connect failed; retrying after 2500ms...');
            await new Promise(res => setTimeout(res, 2500));
            connected = await nativePrinter.connectPreferredOrFirst();
          }
          if (connected) {
            const thermalContent = thermalFormatter.formatCustomerOrderKOT(order);
            const success = await nativePrinter.printContent(thermalContent, 'kot');
            if (success) {
              console.log('Customer Order KOT printed via native Android Bluetooth');
              return true;
            }
          }
        } catch (err) {
          console.warn('Native Android Bluetooth print failed after retries', err);
        }
      }

      // Always try mobile thermal printer first (Bluetooth pairing)
      const mobilePrinter = getGlobalMobilePrinter();
      if (isMobilePrinterAvailable() && mobilePrinter) {
        console.log('Attempting mobile thermal print for customer order KOT (Bluetooth)...');
        const thermalContent = thermalFormatter.formatCustomerOrderKOT(order);
        const success = await mobilePrinter.printContent(thermalContent, 'kot');
        if (success) {
          console.log('Customer Order KOT printed via mobile thermal printer (Bluetooth)');
          return true;
        } else {
          console.warn('Mobile thermal print failed, falling back to browser print');
        }
      }

      // Fallback to browser printing
      console.log('Using browser print fallback for customer order KOT');
      return this.browserPrintCustomerOrderKOT(order);
    } catch (error) {
      console.error('Print Customer Order KOT error:', error);
      return this.browserPrintCustomerOrderKOT(order);
    }
  }

  // Print Customer Order Receipt
  static async printCustomerOrderReceipt(order: CustomerOrder): Promise<boolean> {
    try {
      // Check if running in Electron
      if (isElectron() && window.electronAPI) {
        console.log('Attempting Electron print for customer order receipt...');
        const thermalContent = thermalFormatter.formatCustomerOrderReceipt(order);
        const htmlContent = this.generateCustomerOrderReceiptHTML(order, thermalContent);
        const success = await window.electronAPI.printHTML(htmlContent);
        if (success) {
          console.log('Customer Order Receipt printed via Electron system dialog');
          return true;
        } else {
          console.warn('Electron print failed, falling back to mobile thermal/browser print');
        }
      }

      // Try native Android Bluetooth printing first
      if (isNativeBluetoothAvailable()) {
        try {
          console.log('Attempting native Android Bluetooth print for customer order receipt...');
          const nativePrinter = getNativeBluetoothPrinter();
          const connected = await nativePrinter.connectPreferredOrFirst();
          if (connected) {
            const thermalContent = thermalFormatter.formatCustomerOrderReceipt(order);
            const success = await nativePrinter.printContent(thermalContent, 'bill');
            if (success) {
              console.log('Customer Order Receipt printed via native Android Bluetooth');
              return true;
            }
          }
        } catch (err) {
          console.warn('Native Android Bluetooth print failed, falling back', err);
        }
      }

      // Always try mobile thermal printer first (Bluetooth pairing)
      const mobilePrinter = getGlobalMobilePrinter();
      if (isMobilePrinterAvailable() && mobilePrinter) {
        console.log('Attempting mobile thermal print for customer order receipt (Bluetooth)...');
        const thermalContent = thermalFormatter.formatCustomerOrderReceipt(order);
        const success = await mobilePrinter.printContent(thermalContent, 'bill');
        if (success) {
          console.log('Customer Order Receipt printed via mobile thermal printer (Bluetooth)');
          return true;
        } else {
          console.warn('Mobile thermal print failed, falling back to browser print');
        }
      }

      // Fallback to browser printing
      console.log('Using browser print fallback for customer order receipt');
      return this.browserPrintCustomerOrderReceipt(order);
    } catch (error) {
      console.error('Print Customer Order Receipt error:', error);
      return this.browserPrintCustomerOrderReceipt(order);
    }
  }

  // Browser fallback for Customer Order KOT printing
  private static browserPrintCustomerOrderKOT(order: CustomerOrder): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          console.error('Failed to open print window');
          resolve(false);
          return;
        }

        const thermalContent = thermalFormatter.formatCustomerOrderKOT(order);
        const htmlContent = this.generateCustomerOrderKOTHTML(order, thermalContent);

        printWindow.document.write(htmlContent);
        printWindow.document.close();

        printWindow.onload = () => {
          printWindow.print();
          printWindow.close();
          resolve(true);
        };

        // Fallback timeout
        setTimeout(() => {
          if (!printWindow.closed) {
            printWindow.close();
          }
          resolve(true);
        }, 3000);
      } catch (error) {
        console.error('Browser print error:', error);
        resolve(false);
      }
    });
  }

  // Browser fallback for Customer Order Receipt printing
  private static browserPrintCustomerOrderReceipt(order: CustomerOrder): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          console.error('Failed to open print window');
          resolve(false);
          return;
        }

        const thermalContent = thermalFormatter.formatCustomerOrderReceipt(order);
        const htmlContent = this.generateCustomerOrderReceiptHTML(order, thermalContent);

        printWindow.document.write(htmlContent);
        printWindow.document.close();

        printWindow.onload = () => {
          printWindow.print();
          printWindow.close();
          resolve(true);
        };

        // Fallback timeout
        setTimeout(() => {
          if (!printWindow.closed) {
            printWindow.close();
          }
          resolve(true);
        }, 3000);
      } catch (error) {
        console.error('Browser print error:', error);
        resolve(false);
      }
    });
  }

  // Generate HTML for Customer Order KOT printing
  private static generateCustomerOrderKOTHTML(order: CustomerOrder, thermalContent: string): string {
    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();

    return `<!DOCTYPE html>
    <html>
    <head>
      <title>Customer Order KOT - ${order.orderNumber}</title>
      <style>
        @media print {
          body { margin: 0; }
          .no-print { display: none; }
        }
        body {
          font-family: 'Courier New', monospace;
          font-size: 12px;
          line-height: 1.2;
          margin: 20px;
          white-space: pre-wrap;
        }
        .thermal-content {
          border: 1px solid #ccc;
          padding: 10px;
          background: white;
          max-width: 300px;
        }
        .header {
          text-align: center;
          font-weight: bold;
          margin-bottom: 10px;
        }
        .footer {
          text-align: center;
          margin-top: 20px;
          font-size: 10px;
          color: #666;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>Customer Order KOT</h2>
        <p>Order: ${order.orderNumber} | Type: ${order.type.toUpperCase()}</p>
      </div>

      <div class="thermal-content">${thermalContent}</div>

      <div class="footer">
        <p>Generated on ${currentDate} at ${currentTime}</p>
      </div>
    </body>
    </html>`;
  }

  // Generate HTML for Customer Order Receipt printing
  private static generateCustomerOrderReceiptHTML(order: CustomerOrder, thermalContent: string): string {
    const { date: currentDate, time: currentTime } = getFormattedBusinessDateTime();

    return `<!DOCTYPE html>
    <html>
    <head>
      <title>Customer Order Receipt - ${order.orderNumber}</title>
      <style>
        @media print {
          body { margin: 0; }
          .no-print { display: none; }
        }
        body {
          font-family: 'Courier New', monospace;
          font-size: 12px;
          line-height: 1.2;
          margin: 20px;
          white-space: pre-wrap;
        }
        .thermal-content {
          border: 1px solid #ccc;
          padding: 10px;
          background: white;
          max-width: 300px;
        }
        .header {
          text-align: center;
          font-weight: bold;
          margin-bottom: 10px;
        }
        .footer {
          text-align: center;
          margin-top: 20px;
          font-size: 10px;
          color: #666;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>Customer Order Receipt</h2>
        <p>Order: ${order.orderNumber} | Type: ${order.type.toUpperCase()}</p>
        <p>Total: ₹${order.pricing.total.toFixed(2)}</p>
      </div>

      <div class="thermal-content">${thermalContent}</div>

      <div class="footer">
        <p>Generated on ${currentDate} at ${currentTime}</p>
      </div>
    </body>
    </html>`;
  }

  // Print Table Transfer Status
  static async printTableTransfer(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): Promise<boolean> {
    try {
      console.log('🖨️ === TABLE TRANSFER PRINT SERVICE START ===');
      
      // Try QZ Tray first (thermal printer)
      try {
        console.log('🔍 Checking QZ Tray availability for table transfer...');
        const qzAvailable = await qzTrayService.isQZTrayAvailable();
        console.log('🎯 QZ Tray availability result:', qzAvailable);
        
        if (qzAvailable) {
          console.log('✅ QZ Tray is available - attempting thermal print for table transfer');
          const success = await qzTrayService.printTableTransfer(transferData);
          if (success) {
            console.log('✅ SUCCESS: Table Transfer Status printed via QZ Tray thermal printer');
            return true;
          } else {
            console.error('❌ QZ Tray thermal print FAILED for table transfer');
          }
        } else {
          console.warn('❌ QZ Tray NOT AVAILABLE - using fallback methods');
        }
      } catch (error) {
        console.error('❌ ERROR in QZ Tray check for table transfer:', error);
      }

      // FALLBACK: Check if running in Electron
      if (isElectron() && window.electronAPI) {
        console.log('🖨️ Attempting Electron HTML print for Table Transfer...');
        const transferContent = this.generateTableTransferHTML(transferData);
        const success = await window.electronAPI.printHTML(transferContent);
        if (success) {
          console.log('✅ Table Transfer Status printed via Electron system dialog');
          return true;
        } else {
          console.warn('❌ Electron print failed for table transfer');
        }
      }

      // FALLBACK: Mobile thermal printer
      const mobilePrinter = getGlobalMobilePrinter();
      // Try native Android first for table transfer
      if (isNativeBluetoothAvailable()) {
        try {
          console.log('Attempting native Android Bluetooth print for table transfer...');
          const nativePrinter = getNativeBluetoothPrinter();
          const connected = await nativePrinter.connectPreferredOrFirst();
          if (connected) {
            const transferContent = this.generateTableTransferContent(transferData);
            const success = await nativePrinter.printContent(transferContent, 'bill');
            if (success) {
              console.log('Table Transfer Status printed via native Android Bluetooth');
              return true;
            }
          }
        } catch (err) {
          console.warn('Native Android Bluetooth print failed for table transfer', err);
        }
      }

      if (isMobilePrinterAvailable() && mobilePrinter) {
        console.log('Attempting mobile thermal print for table transfer (Bluetooth)...');
        const transferContent = this.generateTableTransferContent(transferData);
        const success = await mobilePrinter.printContent(transferContent, 'bill');
        if (success) {
          console.log('Table Transfer Status printed via mobile thermal printer (Bluetooth)');
          return true;
        } else {
          console.warn('Mobile thermal print failed for table transfer, falling back to browser print');
        }
      }

      // FINAL FALLBACK: Browser printing
      console.log('Using browser print fallback for table transfer');
      return this.browserPrintTableTransfer(transferData);
      
    } catch (error) {
      console.error('Print Table Transfer error:', error);
      return this.browserPrintTableTransfer(transferData);
    }
  }

  // Generate table transfer content for mobile thermal printer
  private static generateTableTransferContent(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): string {
    // Enhanced KOT cleaning - remove ALL special characters including x39
    const cleanKOTNumber = transferData.kotNumber.replace(/[^a-zA-Z0-9]/g, '');
    
    return `TABLE TRANSFER STATUS
====================
KOT ${cleanKOTNumber} OF
TABLE ${transferData.sourceTable}
TRANSFERRED TO
TABLE ${transferData.destinationTable}
====================`;
  }

  // Browser fallback for Table Transfer printing
  private static browserPrintTableTransfer(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          console.error('Failed to open print window for table transfer');
          resolve(false);
          return;
        }

        const htmlContent = this.generateTableTransferHTML(transferData);

        printWindow.document.write(htmlContent);
        printWindow.document.close();

        printWindow.onload = () => {
          printWindow.print();
          printWindow.close();
          resolve(true);
        };

        // Fallback timeout
        setTimeout(() => {
          if (!printWindow.closed) {
            printWindow.close();
          }
          resolve(true);
        }, 3000);
      } catch (error) {
        console.error('Browser print error for table transfer:', error);
        resolve(false);
      }
    });
  }

  // Generate HTML for Table Transfer printing
  private static generateTableTransferHTML(transferData: {
    sourceTable: string;
    destinationTable: string;
    kotNumber: string;
    timestamp: string;
  }): string {
    // Enhanced KOT cleaning - remove ALL special characters including x39
    const cleanKOTNumber = transferData.kotNumber.replace(/[^a-zA-Z0-9]/g, '');
    
    // Minimal, text-only HTML to avoid borders/lines on thermal printers
    // Ensures compact output and prevents continuous vertical lines when browsers/Electron rasterize content
    return `<!DOCTYPE html>
    <html>
    <head>
      <title>Table Transfer Status - ${cleanKOTNumber}</title>
      <style>
        @page { size: 80mm auto; margin: 0; }
        @media print { body { margin: 0; } }
        body { margin: 0; font-family: 'Courier New', monospace; background: #fff; }
        .ticket { 
          font-size: 18px; 
          line-height: 1.6; 
          font-weight: bold; 
          text-align: center; 
          white-space: pre; 
          padding: 4px 6px; 
        }
      </style>
    </head>
    <body>
      <pre class="ticket">TABLE TRANSFER STATUS
====================
KOT ${cleanKOTNumber} OF
TABLE ${transferData.sourceTable}
TRANSFERRED TO
TABLE ${transferData.destinationTable}
====================</pre>
    </body>
    </html>`;
  }

  // Print Cancel Bill - Print cancelled bill before cancellation
  static async printCancelBill(
    kot: KOT, 
    customer: Customer | null, 
    cancelReason: string
  ): Promise<boolean> {
    try {
      console.log('🖨️ Attempting to print cancel bill...');
      
      // Try thermal print service first
      try {
        const thermalService = new ThermalPrinterService({
          name: 'Everycom EC58 USB',
          type: 'usb',
          characterSet: 'UTF-8',
          paperWidth: 58
        });
        
        if (await thermalService.initialize()) {
          console.log('✅ Thermal printer connected, printing cancel bill...');
          const cancelBillContent = thermalFormatter.formatCancelBill(kot, customer, cancelReason);
          const success = await thermalService.print(cancelBillContent, 'bill');
          if (success) {
            console.log('✅ Cancel bill printed via thermal printer');
            return true;
          }
        }
      } catch (error) {
        console.warn('Thermal printer not available, trying QZ Tray...');
      }

      // Try mobile thermal printer
      const mobilePrinter = getGlobalMobilePrinter();
      if (isMobilePrinterAvailable() && mobilePrinter) {
        try {
          const cancelBillContent = thermalFormatter.formatCancelBill(kot, customer, cancelReason);
          const success = await mobilePrinter.printContent(cancelBillContent, 'bill');
          if (success) {
            console.log('✅ Cancel bill printed via mobile thermal printer');
            return true;
          }
        } catch (error) {
          console.warn('Mobile thermal print failed, falling back to browser print...');
        }
      }

      // Fallback to browser printing
      console.log('Using browser print fallback for cancel bill');
      return this.browserPrintCancelBill(kot, customer, cancelReason);
    } catch (error) {
      console.error('Print cancel bill error:', error);
      return this.browserPrintCancelBill(kot, customer, cancelReason);
    }
  }

  // Browser print fallback for cancel bill
  private static async browserPrintCancelBill(
    kot: KOT, 
    customer: Customer | null, 
    cancelReason: string
  ): Promise<boolean> {
    try {
      const cancelBillContent = this.generateCancelBillContent(kot, customer, cancelReason);
      
      if (isElectron()) {
        // Use Electron print API if available
        if (window.electronAPI?.printHTML) {
          const success = await window.electronAPI.printHTML(cancelBillContent);
          if (success) {
            console.log('✅ Cancel bill printed via Electron');
            return true;
          }
        }
      }

      // Fallback to browser print
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(cancelBillContent);
        printWindow.document.close();
        printWindow.focus();
        
        // Wait for content to load then print
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 500);
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Browser print cancel bill error:', error);
      return false;
    }
  }

  // Generate cancel bill content for browser printing
  private static generateCancelBillContent(
    kot: KOT, 
    customer: Customer | null, 
    cancelReason: string
  ): string {
    const cancelTime = new Date();
    const cancelDate = cancelTime.toLocaleDateString('en-IN');
    // Use consistent time formatting with AM/PM for cancel bills
    const cancelTimeStr = cancelTime.toLocaleTimeString('en-IN', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true
    });
    
    const { date, time } = getFormattedBusinessDateTime();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Cancel Bill ${kot.kotNumber}</title>
      <style>
        @page { 
          size: 58mm auto; 
          margin: 0; 
        }
        * { 
          margin: 0; 
          padding: 0; 
          box-sizing: border-box; 
        }
        body { 
          font-family: 'Courier New', monospace; 
          font-size: 11px; 
          margin: 0; 
          padding: 2mm;
          line-height: 1.1;
          width: 54mm;
          background: white;
          color: black;
        }
        .header { 
          text-align: center; 
          margin-bottom: 8px; 
        }
        .header h2 { 
          font-size: 13px; 
          font-weight: 700; 
          margin-bottom: 2px; 
          text-transform: uppercase;
        }
        .header h3 { 
          font-size: 11px; 
          margin: 3px 0; 
          font-weight: bold;
        }
        .header p { 
          font-size: 9px; 
          margin: 1px 0; 
        }
        .cancelled { 
          color: #d32f2f; 
          font-weight: bold; 
          font-size: 12px;
        }
        .bill-details { 
          margin-bottom: 8px; 
          font-size: 9px; 
          line-height: 1.2;
        }
        .separator {
          border-bottom: 1px dashed #000;
          margin: 5px 0;
        }
        .items-table { 
          width: 100%; 
          border-collapse: separate; 
          border-spacing: 1mm 0; 
          margin-bottom: 8px; 
          font-size: 9px;
        }
        .items-table th, .items-table td { 
          padding: 1px;
          border: none;
          text-align: left;
          vertical-align: top;
        }
        .items-table th { 
          font-weight: bold; 
          border-bottom: 1px solid #000;
          padding-bottom: 2px;
        }
        .items-table th:nth-child(1) { width: 40%; }
        .items-table th:nth-child(2) { width: 30%; text-align: center; }
        .items-table th:nth-child(3) { width: 30%; text-align: center; }
        .items-table td:nth-child(1) { width: 40%; }
        .items-table th:nth-child(2) { width: 30%; text-align: left; padding-left: 2px; }
         .items-table td:nth-child(2) { width: 30%; text-align: left; padding-left: 2px; white-space: nowrap; }
        .footer { 
          text-align: center; 
          margin-top: 8px; 
          font-size: 8px; 
        }
        @media print { 
          body { 
            padding: 1mm; 
            font-size: 10px; 
          }
          .header h2 { font-size: 12px; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>${restaurantInfo.name.toUpperCase()}</h2>
        <h3>RUNNING TABLE</h3>
        <h3>DUPLICATE</h3>
        <p class="cancelled">CANCELLED</p>
        <p>On ${cancelDate} ${cancelTimeStr}</p>
        <h3>KOT</h3>
        <p>${date} ${time}</p>
        <h3>KOT - ${kot.kotNumber}</h3>
        <h3>DINE IN</h3>
        <p>Table No: ${kot.tableId}</p>
      </div>
      
      <div class="separator"></div>
      
      <div class="bill-details">
        <p>Biller: biller</p>
      </div>
      
      <div class="separator"></div>
      
      <table class="items-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Special Note</th>
            <th>Qty.</th>
          </tr>
        </thead>
        <tbody>
          ${kot.items.map(item => `
            <tr>
              <td>[CANCELLED]</td>
              <td>--</td>
              <td>${item.quantity}</td>
            </tr>
            <tr>
              <td>${item.name}</td>
              <td>--</td>
              <td>${item.quantity}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div class="separator"></div>
      
      <div class="footer">
        <p>Cancel Reason: ${cancelReason}</p>
        <p>Printed on: ${cancelDate} ${cancelTimeStr}</p>
      </div>
    </body>
    </html>
    `;
  }
}

// Expose emergency functions globally for debugging/emergency situations
if (typeof window !== 'undefined') {
  (window as any).emergencyPrintStop = PrintService.emergencyStopPrinting;
  (window as any).clearPrintQueues = PrintService.clearAllPrintQueues;
  (window as any).qzTrayService = qzTrayService;
}

export default PrintService;

