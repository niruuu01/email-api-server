// Lightweight diagnostics for Printed Bills settlement flows
// Run these functions from the browser console to validate behavior

import PrintService from '@/services/printService';
import { KOT } from '@/utils/kotStorage';

// Helper: listen for billSettled events and count them
export function createBillSettledCounter() {
  let count = 0;
  const handler = () => { count += 1; };
  window.addEventListener('billSettled', handler);
  return {
    getCount: () => count,
    dispose: () => window.removeEventListener('billSettled', handler)
  };
}

// Helper: build a minimal KOT for testing
function buildTestKOT(kotNumber: string, tableId: string): KOT {
  return {
    kotNumber,
    tableId,
    items: [
      { name: 'Fried Rice', quantity: 1, price: 120, isVeg: true, category: 'rice', id: 'test-1', image: '', spicy: 0 }
    ],
    totalAmount: 120,
    timestamp: new Date().toISOString(),
    orderType: 'dine-in'
  } as unknown as KOT;
}

// Reset printed bill storage
export function resetPrintedBillsStorage() {
  localStorage.setItem('printedBillsData', JSON.stringify([]));
}

// Seed a TEMP printed bill card (unsettled)
export function seedTempPrintedBill(tableId: string) {
  const tempBill = {
    id: `TEMP_${Date.now()}`,
    kotNumber: `TEMP_${Math.random().toString(36).slice(2, 6)}`,
    tableId,
    customerName: undefined,
    customerPhone: undefined,
    originalItems: [ { name: 'Fried Rice', quantity: 1, price: 120, total: 120 } ],
    originalAmount: 120,
    paymentMethod: 'cash',
    printTime: new Date().toISOString(),
    modifications: [],
    includeGST: true,
    discount: 0,
    discountType: 'percentage',
    orderType: 'dine-in',
    isSettled: false
  };
  const existing = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
  existing.push(tempBill);
  localStorage.setItem('printedBillsData', JSON.stringify(existing));
  return tempBill.kotNumber;
}

// Diagnostic: validate non-print settlement path
export function testLeaveDontPrintSettlement(tableId = 'T1') {
  resetPrintedBillsStorage();
  const tempKot = buildTestKOT('KOT-TEST-LEAVE', tableId);
  // First create a TEMP card to mimic pre-printed bill card
  const tempCard = seedTempPrintedBill(tableId);

  const counter = createBillSettledCounter();
  PrintService.recordSettlementWithoutPrint(tempKot, null, { paymentMethod: 'cash', isSettlementPrint: true });

  const data = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
  const updated = data.find((b: any) => b.kotNumber === tempKot.kotNumber) || data.find((b: any) => b.kotNumber === tempCard);
  const result = {
    eventCount: counter.getCount(),
    foundBill: !!updated,
    isSettled: !!updated?.isSettled,
    paymentMethod: updated?.paymentMethod
  };
  counter.dispose();
  console.log('✅ Leave/No-Print settlement diagnostics:', result);
  return result;
}

// Diagnostic: validate print settlement flow storage + event dispatch
export function testPrintWithBillSettlement(tableId = 'T2') {
  resetPrintedBillsStorage();
  const finalKot = buildTestKOT('KOT-TEST-PRINT', tableId);
  // Pre-seed TEMP card to mimic printed bill before settlement
  seedTempPrintedBill(tableId);

  const counter = createBillSettledCounter();
  // Store settlement using internal storage logic and dispatch event (simulate print success)
  (PrintService as any).storePrintedBillData(finalKot, null, { paymentMethod: 'upi', isSettlementPrint: true });
  window.dispatchEvent(new CustomEvent('billSettled'));

  const data = JSON.parse(localStorage.getItem('printedBillsData') || '[]');
  const updated = data.find((b: any) => b.kotNumber === finalKot.kotNumber);
  const result = {
    eventCount: counter.getCount(),
    foundBill: !!updated,
    isSettled: !!updated?.isSettled,
    paymentMethod: updated?.paymentMethod
  };
  counter.dispose();
  console.log('✅ Print/With-Bill settlement diagnostics:', result);
  return result;
}