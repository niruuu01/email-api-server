// Thermal Print Formatter for 58mm thermal printers
// Converts bill and KOT data to thermal printer format

import { KOT, KOTItem } from './kotStorage';
import { Customer } from './customerStorage';
import { gstSettingsManager } from './gstSettings';
import { restaurantSettingsManager } from './restaurantSettings';
import { CustomerOrder, CustomerOrderItem } from './customerOrdersStorage';
import { getFormattedBusinessDateTime, getBusinessDate } from './businessDateUtils';

export interface ThermalPrintOptions {
  paperWidth: number; // in characters (usually 32 for 58mm)
  fontSize: 'small' | 'normal' | 'large';
  bold: boolean;
  center: boolean;
}

export class ThermalPrintFormatter {
  private readonly PAPER_WIDTH = 32; // 58mm paper ~= 32 characters; allows cleaner columns
  private readonly SEPARATOR = '-'.repeat(this.PAPER_WIDTH);

  // Center text within paper width
  private centerText(text: string): string {
    const padding = Math.max(0, Math.floor((this.PAPER_WIDTH - text.length) / 2));
    return ' '.repeat(padding) + text;
  }

  // Pad text to fit line with alignment
  private padLine(left: string, right: string): string {
    const totalLength = left.length + right.length;
    if (totalLength >= this.PAPER_WIDTH) {
      // If too long, truncate left side but keep right side intact
      const maxLeftLength = this.PAPER_WIDTH - right.length - 1;
      return left.substring(0, maxLeftLength) + ' ' + right;
    }
    const spaces = this.PAPER_WIDTH - totalLength;
    return left + ' '.repeat(spaces) + right;
  }

  // Format three fixed columns for item rows
  // Defaults tuned for 32-char width: left=16, mid=7, right=9
  private formatThreeColumns(left: string, middle: string, right: string, widths: { left?: number; middle?: number; right?: number } = {}): string {
    const wLeft = widths.left ?? 16;
    const wMid = widths.middle ?? 7;
    const wRight = widths.right ?? 9;

    const leftStr = (left.length > wLeft) ? left.substring(0, wLeft) : left.padEnd(wLeft, ' ');
    const midStr = (middle.length > wMid) ? middle.substring(0, wMid) : middle.padStart(wMid, ' ');
    const rightStr = (right.length > wRight) ? right.substring(0, wRight) : right.padStart(wRight, ' ');
    return leftStr + midStr + rightStr;
  }

  // Wrap text to a given width without breaking words where possible
  private wrapText(text: string, width: number): string[] {
    if (width <= 0) return [text];
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      // If the word itself is longer than width, hard-split it
      if (word.length > width) {
        if (current) {
          lines.push(current);
          current = '';
        }
        let start = 0;
        while (start < word.length) {
          lines.push(word.substring(start, start + width));
          start += width;
        }
        continue;
      }

      const sep = current.length === 0 ? '' : ' ';
      if (current.length + sep.length + word.length <= width) {
        current += sep + word;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }

    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  // Format currency
  private formatCurrency(amount: number): string {
    return `₹${amount.toFixed(2)}`;
  }

  // Format date and time using business date logic
  private formatDateTime(date: Date = new Date()): { date: string; time: string } {
    // Use business date logic for the date, but actual time for the time
    return getFormattedBusinessDateTime(date, 'en-IN');
  }

  // Format KOT for thermal printing
  formatKOT(kot: KOT, orderType: string = 'dine-in'): string {
    const { date, time } = this.formatDateTime();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    let output = '';

    // Header aligned with Printed Bills Management
    // Make restaurant name bold and double-size for visibility
    output += '{C}{B}{D}' + restaurantInfo.name + '{/D}{/B}\n';
    output += this.SEPARATOR + '\n';
    output += this.centerText(`KOT - ${kot.kotNumber}`) + '\n';
    // Center POS line using tag-based alignment for precise centering
    output += '{C}' + `${restaurantInfo.name} - POS` + '\n';
    const orderTypeLabel = (kot.orderType || orderType || 'dine-in').replace('-', ' ').toUpperCase();
    const tableLabel = (orderTypeLabel !== 'DELIVERY' && kot.tableId) ? ` / ${kot.tableId}` : '';
    // Make order type (e.g., DINE IN) bold and double-size
    output += '{C}{B}{D}' + `${orderTypeLabel}${tableLabel}` + '{/D}{/B}\n';
    output += '\n';
    // Ensure subsequent lines start left-aligned
    output += '{L}';
    // Invoice: place value directly after label (avoid wide right-padding)
    output += 'Invoice: ' + `${kot.originalKOTNumber || kot.kotNumber}` + '\n';
    output += this.SEPARATOR + '\n';
    // Order heading should be left-aligned
    output += '{L}' + 'Order' + '\n';
    output += this.SEPARATOR + '\n';

    // Items in "<qty>x <name> (Variation) (variation)" style
    // Items must be left-aligned
    output += '{L}';
    kot.items.forEach((item: KOTItem) => {
      const variation = item.variation ? ` (${item.variation.charAt(0).toUpperCase() + item.variation.slice(1)}) (${item.variation})` : '';
      const nameLine = `${item.quantity}x ${item.name}${variation}`;
      // Make item name bold and double-height for kitchen visibility without excessive width
      output += '{B}{H}' + nameLine + '{/H}{/B}' + '\n';
    });

    output += this.SEPARATOR + '\n';
    output += this.padLine('Printed at', `${date} ${time}`) + '\n';
    output += '\n\n\n';

    return output;
  }

  // Format Bill for thermal printing
  formatBill(
    kot: KOT,
    customer: Customer | null,
    includeGST: boolean = true,
    discount: number = 0,
    discountType: 'percentage' | 'fixed' = 'percentage',
    paymentMethod: string = 'cash',
    orderType: string = 'dine-in',
    invoiceId?: string
  ): string {
    const { date, time } = this.formatDateTime();

    // Get GST settings and restaurant information
    const gstSettings = gstSettingsManager.getGSTSettings();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    let output = '';

    // Header – use style markers for printers to apply bold/center/double
    output += '{C}{B}{D}' + restaurantInfo.name.toUpperCase() + '{/D}{/B}\n';
    if (restaurantInfo.address) {
      output += '{C}' + restaurantInfo.address + '\n';
    }
    if (restaurantInfo.phone) {
      output += '{C}Phone: ' + restaurantInfo.phone + '\n';
    }
    // Tighter spacing for order type and GST block (no extra blank line)
    output += '{LS_TIGHT}';
    const orderTypeLabel = (kot.orderType || orderType || 'dine-in').replace('-', ' ').toUpperCase();
    const tableLabel = (orderTypeLabel !== 'DELIVERY' && kot.tableId) ? ` / ${kot.tableId}` : '';
    output += '{C}{B}' + `${orderTypeLabel}${tableLabel}` + '{/B}\n';
    output += '{C}GSTIN: ' + restaurantSettingsManager.getGSTNumber() + '\n';
    output += this.SEPARATOR + '\n';
    output += '{LS_NORMAL}';

    // Invoice ID: use provided or generate like Printed Bills
    let finalInvoiceId = invoiceId;
    if (!finalInvoiceId) {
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
      finalInvoiceId = `INV-${branchCode}-${invoiceDateCode}-${invoiceCounter}`;
    }
    output += this.padLine('Invoice ID:', `${finalInvoiceId}`) + '\n';
    output += this.padLine('Date:', `${date}`) + '\n';
    output += this.padLine('Time:', `${time}`) + '\n';
    output += this.SEPARATOR + '\n';

    // Customer Details
    if (customer) {
      output += this.SEPARATOR + '\n';
      output += '{B}Customer:{/B}\n';
      // Truncate long names to fit
      const customerName = customer.name.length > 18 ?
        customer.name.substring(0, 18) + '...' :
        customer.name;
      output += `${customerName}\n`;
      if (customer.phone) {
        output += `Phone: ${customer.phone}\n`;
      }
      if (customer.address) {
        // Allow full address printing - split long addresses across multiple lines
        const maxLineLength = this.PAPER_WIDTH; // wrap within paper width
        if (customer.address.length <= maxLineLength) {
          output += `Address: ${customer.address}\n`;
        } else {
          // Split long addresses into multiple lines
          const words = customer.address.split(' ');
          let currentLine = 'Address: ';
          let lineCount = 0;
          const maxLines = 3; // Maximum 3 lines for address
          
          for (const word of words) {
            if (currentLine.length + word.length + 1 <= maxLineLength && lineCount < maxLines) {
              currentLine += (currentLine === 'Address: ' ? '' : ' ') + word;
            } else if (lineCount < maxLines - 1) {
              output += currentLine + '\n';
              currentLine = '        ' + word; // Indent continuation lines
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
          output += currentLine + '\n';
        }
      }
      if (customer.isRegular) {
        output += 'Regular Customer ⭐\n';
      }
    }
    
    output += this.SEPARATOR + '\n';
    
    // Items
    output += '{B}Order            Price   Amount{/B}\n';
    output += this.SEPARATOR + '\n';
    
    let subtotal = 0;
    let totalQty = 0;

    kot.items.forEach((item: KOTItem) => {
      const itemTotal = item.price * item.quantity;
      subtotal += itemTotal;
      totalQty += item.quantity;
      const variation = item.variation ? ` (${item.variation.charAt(0).toUpperCase() + item.variation.slice(1)}) (${item.variation})` : '';
      const nameLine = `${item.quantity}X ${item.name}${variation}`;
      const priceStr = `₹${item.price.toFixed(2)}`;
      const amountStr = `₹${itemTotal.toFixed(2)}`;
      // Wrap the left column to preserve the full item name on 58mm
      const leftWidth = 16; // matches formatThreeColumns default
      const wrapped = this.wrapText(nameLine, leftWidth);
      wrapped.forEach((line, idx) => {
        const mid = idx === 0 ? priceStr : '';
        const right = idx === 0 ? amountStr : '';
        output += this.formatThreeColumns(line, mid, right, { left: leftWidth }) + '\n';
      });
    });
    
    output += this.SEPARATOR + '\n';
    
    // Calculations - each amount on its own line
    output += this.padLine('Sub Total:', `₹${subtotal.toFixed(2)}`) + '\n';

    // Round off (if any)
    const roundedTotal = Math.round(subtotal * 100) / 100; // keeping as-is; adjust if needed
    const roundOff = (roundedTotal - subtotal);
    const roundOffSign = roundOff >= 0 ? '+' : '-';
    output += this.padLine('Round off:', `${roundOffSign}₹${Math.abs(roundOff).toFixed(2)}`) + '\n';
    output += this.padLine('Total Qty:', `${totalQty}`) + '\n';

    // Discount
    if (discount > 0) {
      const discountAmount = discountType === 'percentage'
        ? (subtotal * discount) / 100
        : discount;
      const discountLabel = discountType === 'percentage' ? `Discount ${discount}%` : 'Discount';
      output += this.padLine(discountLabel, `-₹${discountAmount.toFixed(2)}`) + '\n';
      subtotal -= discountAmount;
    }

    // GST
    let cgstAmount = 0;
    let sgstAmount = 0;
    let gstAmount = 0;
    if (includeGST) {
      cgstAmount = (subtotal * gstSettings.cgstRate) / 100;
      sgstAmount = (subtotal * gstSettings.sgstRate) / 100;
      gstAmount = cgstAmount + sgstAmount;
      output += this.padLine(`CGST (${gstSettings.cgstRate}%)`, `₹${cgstAmount.toFixed(2)}`) + '\n';
      output += this.padLine(`SGST (${gstSettings.sgstRate}%)`, `₹${sgstAmount.toFixed(2)}`) + '\n';
    }

    const grandTotal = subtotal + gstAmount;

    output += this.SEPARATOR + '\n';
    output += '{B}{D}Bill Total ' + `₹${grandTotal.toFixed(2)}` + '{/D}{/B}\n';
    output += this.SEPARATOR + '\n';
    
    // Payment Method
    output += this.padLine('Value:', `₹${grandTotal.toFixed(2)}`) + '\n';
    const outstanding = grandTotal; // assume unsettled until settlement
    output += this.padLine('Outstanding:', `₹${outstanding.toFixed(2)}`) + '\n';

    // Status and footer (compact grouping, tighter spacing)
    output += '{LS_TIGHT}';
    output += '{C}{B}UNSETTLED{/B}\n';
    output += '{C}Thank you for dining with us!\n';
    output += '{C}Visit us again soon!\n';
    output += '{C}Printed at ' + `${date} ${time}` + '\n';
    output += '{LS_NORMAL}';
    
    output += '\n\n\n'; // Extra lines for cutting
    
    return output;
  }

  // Format Cancel Bill for thermal printing
  // Prints a clear "CANCEL BILL" header with original items and totals
  formatCancelBill(
    kot: KOT,
    customer: Customer | null,
    cancelReason: string
  ): string {
    const { date, time } = this.formatDateTime();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    let output = '';

    // Header
    output += this.centerText(restaurantInfo.name) + '\n';
    output += this.centerText('CANCEL BILL') + '\n';
    output += this.centerText(restaurantInfo.address) + '\n';
    output += this.centerText(`Ph: ${restaurantInfo.phone}`) + '\n';
    output += this.centerText(`GST: ${restaurantSettingsManager.getGSTNumber()}`) + '\n';
    output += this.SEPARATOR + '\n';

    // Details
    output += `KOT No: ${kot.kotNumber}\n`;
    if (kot.orderType !== 'delivery') {
      output += `Table: ${kot.tableId}\n`;
    }
    output += `Date: ${date}\n`;
    output += `Time: ${time}\n`;

    // Customer Details
    if (customer) {
      output += this.SEPARATOR + '\n';
      output += 'CUSTOMER:\n';
      const customerName = customer.name.length > 18
        ? customer.name.substring(0, 15) + '...'
        : customer.name;
      output += `${customerName}\n`;
      if (customer.phone) {
        output += `Phone: ${customer.phone}\n`;
      }
    }

    output += this.SEPARATOR + '\n';
    output += 'ITEMS (ORIGINAL):\n';
    output += this.SEPARATOR + '\n';

    let subtotal = 0;
    kot.items.forEach((item: KOTItem) => {
      const itemTotal = item.price * item.quantity;
      subtotal += itemTotal;

      const itemName = item.name.length > this.PAPER_WIDTH
        ? item.name.substring(0, this.PAPER_WIDTH - 3) + '...'
        : item.name;
      output += `${itemName}\n`;
      output += `Qty: ${item.quantity}\n`;
      output += `Rate: ₹${item.price.toFixed(2)}\n`;
      output += `Amount: ₹${itemTotal.toFixed(2)}\n`;
      output += '\n';
    });

    output += this.SEPARATOR + '\n';
    output += 'Subtotal (to cancel):\n';
    output += `₹${subtotal.toFixed(2)}\n`;
    output += '\n';

    if (kot.specialInstructions) {
      output += this.SEPARATOR + '\n';
      output += 'SPECIAL INSTRUCTIONS:\n';
      output += kot.specialInstructions + '\n';
    }

    if (cancelReason) {
      output += this.SEPARATOR + '\n';
      output += 'CANCEL REASON:\n';
      output += cancelReason + '\n';
    }

    output += this.SEPARATOR + '\n';
    output += this.centerText('BILL CANCELLED') + '\n';
    output += '\n\n\n';

    return output;
  }

  // Format simple receipt
  formatReceipt(
    orderNumber: string,
    items: Array<{ name: string; quantity: number; price: number }>,
    total: number
  ): string {
    const { date, time } = this.formatDateTime();
    
    let output = '';
    
    // Header
    output += this.centerText('ZAIKA') + '\n';
    output += this.centerText('ORDER RECEIPT') + '\n';
    output += this.SEPARATOR + '\n';
    
    // Order Details
    output += `Order: ${orderNumber}\n`;
    output += `Date: ${date}\n`;
    output += `Time: ${time}\n`;
    output += this.SEPARATOR + '\n';
    
    // Items
    items.forEach(item => {
      const itemTotal = item.price * item.quantity;

      // Item name (truncate if too long)
      const itemName = item.name.length > this.PAPER_WIDTH ?
        item.name.substring(0, this.PAPER_WIDTH - 3) + '...' :
        item.name;
      output += `${itemName}\n`;

      // Quantity
      output += `Qty: ${item.quantity}\n`;

      // Unit price
      output += `Rate: ₹${item.price.toFixed(2)}\n`;

      // Item total
      output += `Amount: ₹${itemTotal.toFixed(2)}\n`;
      output += '\n'; // Add spacing between items
    });

    output += this.SEPARATOR + '\n';
    output += 'TOTAL:\n';
    output += `₹${total.toFixed(2)}\n`;
    output += this.SEPARATOR + '\n';
    
    output += this.centerText('Thank you!') + '\n';
    output += '\n\n\n';
    
    return output;
  }

  // Format test print
  formatTestPrint(): string {
    const { date, time } = this.formatDateTime();
    
    let output = '';
    
    output += this.centerText('ZAIKA') + '\n';
    output += this.centerText('PRINTER TEST') + '\n';
    output += this.SEPARATOR + '\n';
    
    output += `Date: ${date}\n`;
    output += `Time: ${time}\n`;
    output += this.SEPARATOR + '\n';
    
    output += 'Printer Status: OK\n';
    output += 'Connection: Active\n';
    output += 'Paper: Ready\n';
    
    output += this.SEPARATOR + '\n';
    output += this.centerText('Test Successful!') + '\n';
    output += '\n\n\n';
    
    return output;
  }

  // Format error message
  formatError(error: string): string {
    let output = '';
    
    output += this.centerText('PRINT ERROR') + '\n';
    output += this.SEPARATOR + '\n';
    output += error + '\n';
    output += this.SEPARATOR + '\n';
    output += this.centerText('Please try again') + '\n';
    output += '\n\n\n';
    
    return output;
  }

  // Format Customer Order KOT for thermal printing
  formatCustomerOrderKOT(order: CustomerOrder): string {
    const { date, time } = this.formatDateTime(new Date(order.timestamps.orderPlaced));
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    let output = '';

    // Header - same as existing KOT format
    output += this.centerText(restaurantInfo.name) + '\n';
    output += this.centerText(restaurantInfo.address) + '\n';
    output += this.centerText(`Ph: ${restaurantInfo.phone}`) + '\n';
    output += this.SEPARATOR + '\n';
    output += this.centerText('KOT') + '\n';
    output += this.centerText('Kitchen Order') + '\n';
    output += this.SEPARATOR + '\n';

    // KOT Details - same format as existing, but with Type instead of Table
    output += `KOT No: ${order.orderNumber}\n`;

    // Order type instead of table
    const orderTypeDisplay = order.type === 'dine-in' ? 'DINE IN' :
                            order.type === 'delivery' ? 'DELIVERY' : 'TAKEAWAY';
    output += `Type: ${orderTypeDisplay}\n`;

    output += `Date: ${date}\n`;
    output += `Time: ${time}\n`;
    output += this.SEPARATOR + '\n';

    // Items - exact same format as existing KOT
    output += 'ITEMS:\n';
    output += this.SEPARATOR + '\n';

    order.items.forEach((item: CustomerOrderItem) => {
      // Item name (truncate if too long)
      const itemName = item.name.length > this.PAPER_WIDTH ?
        item.name.substring(0, this.PAPER_WIDTH - 3) + '...' :
        item.name;
      output += `${itemName}\n`;

      // Quantity
      output += `Qty: ${item.quantity}\n`;

      // Price
      output += `Price: ₹${item.price.toFixed(2)}\n`;

      // Special instructions if any
      if (item.customizations && item.customizations.length > 0) {
        output += `Note: ${item.customizations.join(', ')}\n`;
      }
      output += '\n';
    });

    // Special instructions for the whole order
    if (order.specialInstructions) {
      output += this.SEPARATOR + '\n';
      output += 'SPECIAL INSTRUCTIONS:\n';
      output += order.specialInstructions + '\n';
    }

    output += this.SEPARATOR + '\n';
    output += this.centerText('KITCHEN COPY') + '\n';
    output += '\n\n\n'; // Extra lines for cutting

    return output;
  }



  // Format Customer Order Receipt for thermal printing
  formatCustomerOrderReceipt(order: CustomerOrder): string {
    const { date, time } = this.formatDateTime();
    const restaurantInfo = restaurantSettingsManager.getFormattedHeader();

    let output = '';

    // Header
    output += this.centerText(restaurantInfo.name) + '\n';
    output += this.centerText(`Ph: ${restaurantInfo.phone}`) + '\n';
    output += this.SEPARATOR + '\n';
    output += this.centerText('RECEIPT') + '\n';
    output += this.SEPARATOR + '\n';

    // Receipt Details
    output += `Order: ${order.orderNumber}\n`;
    output += `Type: ${order.type.toUpperCase()}\n`;

    output += `Customer: ${order.customer.name}\n`;
    output += `Phone: ${order.customer.phone}\n`;
    output += `Time: ${time}\n`;
    output += this.SEPARATOR + '\n';

    // Items
    output += 'ITEMS:\n';
    output += this.SEPARATOR + '\n';

    order.items.forEach((item: CustomerOrderItem) => {
      // Item name (truncate if too long)
      const itemName = item.name.length > this.PAPER_WIDTH ?
        item.name.substring(0, this.PAPER_WIDTH - 3) + '...' :
        item.name;
      output += `${itemName}\n`;
      output += `Qty: ${item.quantity}\n`;
      output += `Rate: ₹${item.price.toFixed(2)}\n`;
      output += `Amount: ₹${item.total.toFixed(2)}\n`;
      output += '\n';
    });

    output += this.SEPARATOR + '\n';

    output += this.SEPARATOR + '\n';
    output += `Subtotal: ₹${order.pricing.subtotal.toFixed(2)}\n`;

    if (order.pricing.deliveryFee && order.pricing.deliveryFee > 0) {
      output += `Delivery: ₹${order.pricing.deliveryFee.toFixed(2)}\n`;
    }

    output += `Tax: ₹${order.pricing.taxes.toFixed(2)}\n`;
    output += this.SEPARATOR + '\n';
    output += `TOTAL: ₹${order.pricing.total.toFixed(2)}\n`;
    output += this.SEPARATOR + '\n';

    // Payment Status
    const paymentStatusDisplay = order.paymentStatus === 'paid' ? 'PAID' :
                                order.paymentStatus === 'failed' ? 'FAILED' : 'PENDING';
    output += `Payment Method: ${order.paymentMethod}\n`;
    output += `Payment Status: ${paymentStatusDisplay}\n`;
    output += this.SEPARATOR + '\n';

    // Footer
    output += this.centerText('Thank you!') + '\n';
    output += '\n\n\n'; // Extra lines for cutting

    return output;
  }
}

// Export singleton instance
export const thermalFormatter = new ThermalPrintFormatter();
