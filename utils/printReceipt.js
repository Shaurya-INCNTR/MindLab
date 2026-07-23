import { Platform } from 'react-native';
import { authFetch } from './authFetch';

let Print = null;
if (Platform.OS !== 'web') {
  try { Print = require('expo-print'); } catch (e) { Print = null; }
}

// Fetches the server-rendered receipt HTML for a payment invoice
// (GET /admin/payment-invoices/:id/receipt) and prints it: a new tab +
// window.print() on web, or the native print/share sheet via expo-print on
// iOS/Android. Used by both PaymentInvoiceScreen and AllPaymentInvoicesScreen.
export async function printInvoiceReceipt(invoiceId) {
  const response = await authFetch(`/admin/payment-invoices/${invoiceId}/receipt`);
  if (!response.ok) {
    throw new Error('Failed to load receipt');
  }
  const html = await response.text();

  if (Platform.OS === 'web') {
    const win = window.open('', '_blank');
    if (!win) {
      throw new Error('Could not open print window. Please allow pop-ups for this site.');
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
    return;
  }

  if (!Print) {
    throw new Error('Printing is not available on this device.');
  }
  await Print.printAsync({ html });
}
