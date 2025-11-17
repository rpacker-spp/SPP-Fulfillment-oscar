import { launchBrowser, retryOperation } from "./chromium-manager";
import { Invoice } from "@shared/schema";
import * as fs from "fs/promises";
import * as fsSync from "fs";
import * as path from "path";
import { nanoid } from "nanoid";
import { determinePaymentStatus } from "../utils/payment-status";
import { ObjectStorageService } from "../objectStorage";
// GST calculation import removed - now using BigCommerce's authoritative tax data

// 🔒 GLOBAL PDF GENERATION LOCK
// Prevents concurrent PDF generation to avoid Chromium crashes
// Only one PDF can be generated at a time
let pdfGenerationLock: Promise<any> = Promise.resolve();

async function withPdfLock<T>(operation: () => Promise<T>): Promise<T> {
  const previousLock = pdfGenerationLock;
  let releaseLock: (value?: any) => void;
  
  // Create a new promise that will be the next lock
  pdfGenerationLock = new Promise(resolve => {
    releaseLock = resolve;
  });
  
  try {
    // Wait for previous operation to complete
    await previousLock;
    console.log('🔓 PDF generation lock acquired');
    // Execute our operation
    return await operation();
  } finally {
    // Release the lock for the next operation
    console.log('🔒 PDF generation lock released');
    releaseLock!();
  }
}

export interface InvoiceData {
  orderId: string;
  orderDate: Date;
  billingDetails: {
    firstName: string;
    lastName: string;
    company?: string;
    street1: string;
    street2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  };
  shippingDetails: {
    firstName: string;
    lastName: string;
    company?: string;
    street1: string;
    street2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  };
  lineItems: Array<{
    sku: string;
    name: string;
    quantity: number;
    priceExTax: number;
    priceIncTax: number;
    totalExTax: number;
    totalIncTax: number;
  }>;
  totals: {
    subtotalExTax: number;
    subtotalIncTax: number;
    shippingExTax: number;
    shippingIncTax: number;
    discountAmount: number;
    taxTotal: number;
    grandTotal: number;
  };
  shippingMethod?: string;
  paymentMethod: string;
  paymentStatus?: string;
  amountPaid?: number;
  amountOwing?: number;
  comments?: string;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-AU", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function getSPPLogo(): string {
  // Using the complete base64 encoded PNG logo
  try {
    const logoPath = path.join(process.cwd(), 'server/assets/spp-logo-complete.png');
    const logoBuffer = fsSync.readFileSync(logoPath);
    const base64Logo = logoBuffer.toString('base64');
    return `<img class="logo" src="data:image/png;base64,${base64Logo}" alt="SuperPharmacyPlus Logo" style="height: 50px; width: auto;" />`;
  } catch (error) {
    // Fallback to simple text if file not found
    return `<div class="logo" style="font-size: 24px; font-weight: bold; color: #2E86AB;">SuperPharmacyPlus</div>`;
  }
}

function generateInvoiceHTML(data: InvoiceData): string {
  // Debug: Log the billing details being used in PDF generation
  console.log(`📋 PDF Generation - Billing details for order ${data.orderId}:`, {
    firstName: data.billingDetails?.firstName,
    lastName: data.billingDetails?.lastName,
    company: data.billingDetails?.company,
    street1: data.billingDetails?.street1,
    city: data.billingDetails?.city,
    state: data.billingDetails?.state
  });
  
  // Use centralized payment status logic
  const paymentResult = determinePaymentStatus(data.paymentMethod);
  
  // Override with explicit payment status if provided  
  const isPaid = data.paymentStatus === "paid" || data.paymentStatus === "captured" || paymentResult.isPaid;

  const isBankDeposit = data.paymentMethod?.toLowerCase().includes('bank') || data.paymentMethod?.toLowerCase().includes('deposit');
  
  const paymentDetails = isPaid
    ? `<div class="payment-status paid">PAID</div>
       <div class="payment-method-info" style="margin-top: 8px; font-size: 10px; color: #666;">
         <strong>PAYMENT METHOD:</strong> ${data.paymentMethod || 'Online Payment'}
       </div>`
    : `
      <div class="payment-status unpaid">UNPAID</div>
      <div class="payment-method-info" style="margin-top: 8px; font-size: 10px; color: #666;">
        <strong>PAYMENT METHOD:</strong> ${data.paymentMethod || 'Bank Transfer'}
      </div>`;

  const totalSection =
    isPaid && data.amountPaid && data.amountOwing
      ? `
      <tr class="total-paid">
        <td colspan="4">AMOUNT PAID</td>
        <td class="amount">${formatCurrency(data.amountPaid)}</td>
      </tr>
      <tr class="total-owing">
        <td colspan="4">AMOUNT OWING</td>
        <td class="amount">${formatCurrency(data.amountOwing)}</td>
      </tr>`
      : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tax Invoice - ${data.orderId}</title>
  <style>
    @page {
      size: A4;
      margin: 0;
    }
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      font-size: 11px;
      line-height: 1.4;
      color: #404040;
      background: white;
    }
    
    .container {
      padding: 3.5em;
      min-height: 100vh;
      position: relative;
    }
    
    /* Header */
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 3em;
    }
    
    .logo-section {
      flex: 1;
    }
    
    .logo {
      height: 50px;
      margin-bottom: 1em;
    }
    
    .invoice-header {
      display: flex;
      gap: 0;
    }
    
    .invoice-box, .dates-box {
      background: #f5f5f5;
      padding: 1em 1.5em;
      min-width: 150px;
    }
    
    .invoice-box {
      text-align: left;
    }
    
    .dates-box {
      background: #4a90e2;
      color: white;
      text-align: right;
    }
    
    .invoice-number {
      font-size: 1.4em;
      font-weight: bold;
      color: #333;
      margin-top: 0.3em;
    }
    
    .date-label {
      font-size: 0.9em;
      opacity: 0.9;
      text-transform: uppercase;
    }
    
    .date-value {
      font-weight: bold;
      margin-top: 0.2em;
      padding-bottom: 0.5em;
      border-bottom: 1px solid rgba(255,255,255,0.3);
    }
    
    .date-value:last-child {
      border-bottom: none;
    }
    
    /* Info Blocks */
    .info-section {
      display: grid;
      grid-template-columns: 1fr 1fr 1.5fr;
      gap: 2em;
      margin: 3em 0;
      padding-bottom: 2em;
      position: relative;
    }
    
    .info-section::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 1px;
      background: repeating-linear-gradient(
        to right,
        #ccc,
        #ccc 2px,
        transparent 2px,
        transparent 4px
      );
    }
    
    .info-block h3 {
      text-transform: uppercase;
      font-size: 0.9em;
      font-weight: normal;
      color: #666;
      margin-bottom: 0.5em;
    }
    
    .company-name {
      font-weight: bold;
      font-size: 1.1em;
      color: #333;
      margin-bottom: 0.3em;
    }
    
    .address {
      line-height: 1.5;
    }
    
    .contact-details {
      margin-top: 0.5em;
    }
    
    .contact-details div {
      margin: 0.2em 0;
    }
    
    /* Payment Section */
    .payment-section {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin: 2em 0 3em 0;
    }
    
    .payment-method {
      font-size: 0.9em;
    }
    
    .payment-status.paid {
      background: #4CAF50;
      color: white;
      padding: 0.5em 1.5em;
      font-weight: bold;
      font-size: 1.2em;
      border-radius: 3px;
    }
    
    .payment-status.unpaid {
      background: #FF6B35;
      color: white;
      padding: 0.5em 1.5em;
      font-weight: bold;
      font-size: 1.2em;
      border-radius: 3px;
    }
    
    .thank-you {
      text-align: right;
    }
    
    .thank-you h2 {
      font-size: 2em;
      font-weight: normal;
      color: #333;
      margin-bottom: 0.2em;
    }
    
    .payment-details-text {
      font-size: 0.9em;
      color: #666;
      line-height: 1.5;
    }
    
    /* Table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 2em 0;
    }
    
    .items-table thead {
      background: #f5f5f5;
    }
    
    .items-table th {
      padding: 0.8em 1em;
      text-align: left;
      font-weight: bold;
      text-transform: uppercase;
      color: #333;
      font-size: 0.9em;
    }
    
    .items-table th:last-child,
    .items-table td:last-child {
      text-align: right;
    }
    
    .items-table td {
      padding: 0.8em 1em;
      border-bottom: 1px solid #f0f0f0;
    }
    
    .items-table tbody tr:nth-child(odd) {
      background: #fafafa;
    }
    
    .item-name {
      font-weight: bold;
      color: #333;
    }
    
    .quantity-cell {
      text-align: center;
    }
    
    /* Totals */
    .totals-section {
      display: flex;
      justify-content: flex-end;
      margin-top: 2em;
    }
    
    .totals-table {
      width: 350px;
    }
    
    .totals-table table {
      width: 100%;
      border-collapse: collapse;
    }
    
    .totals-table td {
      padding: 0.6em 1em;
      font-weight: bold;
      color: #333;
    }
    
    .totals-table tr:nth-child(odd):not(.grand-total):not(.total-paid):not(.total-owing) {
      background: #fafafa;
    }
    
    .totals-table .amount {
      text-align: right;
    }
    
    .grand-total {
      background: #4a90e2;
      color: white;
    }
    
    .grand-total td {
      padding: 0.8em 1em;
      font-size: 1.1em;
      text-transform: uppercase;
    }
    
    .total-paid {
      background: #4CAF50;
      color: white;
    }
    
    .total-owing {
      background: #ff9800;
      color: white;
    }
    
    /* Footer */
    footer {
      position: absolute;
      bottom: 3em;
      left: 3.5em;
      right: 3.5em;
      border-top: 1px solid #e0e0e0;
      padding-top: 1.5em;
      font-size: 0.9em;
      color: #666;
    }
    
    .footer-company {
      font-weight: bold;
      color: #333;
      margin-bottom: 0.5em;
    }
    
    .footer-details {
      display: flex;
      gap: 2em;
      margin-bottom: 0.5em;
    }
    
    .footer-link {
      color: #4a90e2;
      text-decoration: none;
    }
    
    /* Comments Section */
    .comments-section {
      margin: 2em 0;
      padding: 1.5em;
      background: #f8f9fa;
      border-left: 4px solid #4a90e2;
      border-radius: 4px;
    }
    
    .comments-section h3 {
      text-transform: uppercase;
      font-size: 0.9em;
      font-weight: bold;
      color: #333;
      margin-bottom: 0.8em;
    }
    
    .comments-content {
      font-size: 11px;
      line-height: 1.6;
      color: #555;
      white-space: pre-wrap;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="logo-section">
        ${getSPPLogo()}
      </div>
      
      <div class="invoice-header">
        <div class="invoice-box">
          <div style="text-transform: uppercase; font-size: 0.9em;">TAX INVOICE</div>
          <div class="invoice-number">${data.orderId}</div>
        </div>
        <div class="dates-box">
          <div>
            <div class="date-label">ISSUE DATE</div>
            <div class="date-value">${formatDate(data.orderDate)}</div>
          </div>
        </div>
      </div>
    </header>
    
    <div class="info-section">
      <div class="info-block">
        <h3>FROM</h3>
        <div class="company-name">SUPERPHARMACY PLUS</div>
        <div class="address">
          621 Stafford Road<br>
          STAFFORD QLD 4053<br>
          ABN: 50 280 623 275<br>
          <div class="contact-details">
            <div>superpharmacyplus.com.au</div>
            <div>cs@superpharmacyplus.com.au</div>
          </div>
        </div>
      </div>
      
      <div class="info-block">
        <h3>SHIPPING ADDRESS</h3>
        <div class="company-name">
          ${data.shippingDetails.company || `${data.shippingDetails.firstName} ${data.shippingDetails.lastName}`}
        </div>
        <div class="address">
          ${data.shippingDetails.firstName} ${data.shippingDetails.lastName}<br>
          ${data.shippingDetails.street1}<br>
          ${data.shippingDetails.street2 ? `${data.shippingDetails.street2}<br>` : ""}
          ${data.shippingDetails.city}, ${data.shippingDetails.state} ${data.shippingDetails.zipCode}<br>
          ${data.shippingDetails.country}<br>
          ${data.shippingDetails.phone ? `Phone: ${data.shippingDetails.phone}` : ""}
        </div>
      </div>
      
      <div class="info-block">
        <h3>BILLING ADDRESS</h3>
        <div class="company-name">
          ${data.billingDetails.company || `${data.billingDetails.firstName} ${data.billingDetails.lastName}`}
        </div>
        <div class="address">
          ${data.billingDetails.firstName} ${data.billingDetails.lastName}<br>
          ${data.billingDetails.street1}<br>
          ${data.billingDetails.street2 ? `${data.billingDetails.street2}<br>` : ""}
          ${data.billingDetails.city}, ${data.billingDetails.state} ${data.billingDetails.zipCode}<br>
          ${data.billingDetails.country}<br>
          ${data.billingDetails.phone ? `Phone: ${data.billingDetails.phone}` : ""}
        </div>
      </div>
    </div>
    
    <div class="payment-section">
      ${paymentDetails}
      <div class="thank-you">
        <h2>THANK YOU FOR YOUR PURCHASE.</h2>
        ${
          !isPaid
            ? `
        <div class="payment-details-text">
          For payment of invoice via Bank Deposit/Purchase Order payment methods, <br>please use the following payment details:<br>
          <strong>SuperPharmacyPlus</strong><br>
          Account Name: SuperPharmacyPlus<br>
          BSB: 084-034<br>
          Account Number: 30-713-4433<br>
          ABN 50 280 623 275<br><br>
          **Please include Order #${data.orderId} as the reference**<br><br>
          Please send remittance advice to:<br>
          remittance@superpharmacyplus.com.au
        </div>`
            : ""
        }
      </div>
    </div>
    
    ${data.comments ? `
    <div class="comments-section">
      <h3>Order Comments</h3>
      <div class="comments-content">${data.comments}</div>
    </div>
    ` : ''}
    
    <table class="items-table">
      <thead>
        <tr>
          <th>ITEM</th>
          <th>DESCRIPTION</th>
          <th style="text-align: center;">QUANTITY</th>
          <th>UNIT PRICE INCL. GST</th>
          <th>GST AMOUNT</th>
          <th>TOTAL</th>
        </tr>
      </thead>
      <tbody>
        ${data.lineItems
          .map(
            (item) => {
              // Use BigCommerce's authoritative tax data instead of local calculation
              const unitGstAmount = item.priceIncTax - item.priceExTax;
              const totalGstAmount = item.totalIncTax - item.totalExTax;
              return `
        <tr>
          <td>${item.sku}</td>
          <td class="item-name">${item.name}</td>
          <td class="quantity-cell">${item.quantity}</td>
          <td style="text-align: right;">${formatCurrency(item.priceIncTax)}</td>
          <td style="text-align: right;">${formatCurrency(totalGstAmount)}</td>
          <td style="text-align: right;">${formatCurrency(item.totalIncTax)}</td>
        </tr>
        `;
            }
          )
          .join("")}
        ${(data.shippingMethod || (data.totals.shippingIncTax && data.totals.shippingIncTax > 0)) ? `
        <tr>
          <td>SHIPPING</td>
          <td class="item-name">${data.shippingMethod || 'Shipping'}</td>
          <td class="quantity-cell">1</td>
          <td style="text-align: right;">${formatCurrency(data.totals.shippingIncTax || 0)}</td>
          <td style="text-align: right;">${formatCurrency(data.totals.shippingIncTax - data.totals.shippingExTax)}</td>
          <td style="text-align: right;">${formatCurrency(data.totals.shippingIncTax || 0)}</td>
        </tr>
        ` : ''}
        ${(data.totals.discountAmount && data.totals.discountAmount > 0) ? `
        <tr>
          <td>DISCOUNT</td>
          <td class="item-name">Order Discount</td>
          <td class="quantity-cell">1</td>
          <td style="text-align: right;">-${formatCurrency(data.totals.discountAmount || 0)}</td>
          <td style="text-align: right;">-${formatCurrency(0)}</td>
          <td style="text-align: right;">-${formatCurrency(data.totals.discountAmount || 0)}</td>
        </tr>
        ` : ''}
      </tbody>
    </table>
    
    <div class="totals-section">
      <div class="totals-table">
        <table>
          <tr>
            <td colspan="4">Total excl. GST</td>
            <td class="amount">${formatCurrency(data.totals.subtotalExTax + data.totals.shippingExTax - data.totals.discountAmount)}</td>
          </tr>
          <tr>
            <td colspan="4">GST</td>
            <td class="amount">${formatCurrency(data.totals.taxTotal)}</td>
          </tr>
          ${totalSection}
          <tr class="grand-total">
            <td colspan="4">TOTAL INCL. GST</td>
            <td class="amount">${formatCurrency(data.totals.grandTotal)}</td>
          </tr>
        </table>
      </div>
    </div>
    
    <footer>
      <div class="footer-company">SuperPharmacyPlus</div>
      <div class="footer-details">
        <div>cs@superpharmacyplus.com.au</div>
      </div>
      <div>
        <a href="https://superpharmacyplus.com.au" class="footer-link">https://superpharmacyplus.com.au</a>
      </div>
    </footer>
  </div>
</body>
</html>
  `;
}

export async function generateInvoicePDF(
  data: InvoiceData,
): Promise<{ pdfBuffer: Buffer; fileName: string }> {
  // 🔒 Wrap entire PDF generation in lock to prevent concurrent generation
  return withPdfLock(async () => {
    console.log(`🎨 Starting PDF generation for order ${data.orderId}`);
    
    return retryOperation(async () => {
      let browser;
      let page;
      
      try {
        // Use the managed browser launcher to avoid ETXTBSY errors
        console.log(`🚀 Launching browser for order ${data.orderId}...`);
        browser = await launchBrowser();
        console.log(`✅ Browser launched for order ${data.orderId}`);
        
        console.log(`📄 Creating new page for order ${data.orderId}...`);
        page = await browser.newPage();
        console.log(`✅ Page created for order ${data.orderId}`);
        
        const html = generateInvoiceHTML(data);
        console.log(`📝 Setting page content for order ${data.orderId}...`);
        await page.setContent(html, { waitUntil: "networkidle0" });
        console.log(`✅ Page content set for order ${data.orderId}`);

        console.log(`🖨️  Generating PDF for order ${data.orderId}...`);
        const pdfBuffer = await page.pdf({
          format: "A4",
          printBackground: true,
          margin: { top: 0, right: 0, bottom: 0, left: 0 },
        });

        const fileName = `invoice-${data.orderId}-${Date.now()}.pdf`;
        console.log(`✅ Generated PDF for invoice ${data.orderId}`);

        return { pdfBuffer: Buffer.from(pdfBuffer), fileName };
      } catch (error: any) {
        let browserConnected = false;
        if (browser) {
          try {
            browserConnected = await browser.isConnected();
          } catch {
            browserConnected = false;
          }
        }
        
        console.error(`❌ PDF generation failed for order ${data.orderId}:`, {
          message: error.message,
          code: error.code,
          browserConnected,
          pageExists: !!page
        });
        throw error;
      } finally {
        // Ensure browser is closed even if there's an error
        if (browser) {
          try {
            console.log(`🔒 Closing browser for order ${data.orderId}...`);
            await browser.close();
            console.log(`✅ Browser closed for order ${data.orderId}`);
          } catch (closeError: any) {
            console.error(`⚠️ Error closing browser for order ${data.orderId}:`, closeError.message);
          }
        }
      }
    });
  });
}

export async function saveInvoicePDF(
  pdfBuffer: Buffer,
  fileName: string,
): Promise<{ path: string; token: string }> {
  console.log(`📄 Saving PDF to App Storage: ${fileName}`);
  
  try {
    const objectStorageService = new ObjectStorageService();
    const result = await objectStorageService.saveInvoicePDF(pdfBuffer, fileName);
    
    console.log(`✅ PDF saved to App Storage: ${result.path}`);
    return result;
  } catch (error) {
    console.error(`❌ Failed to save PDF to App Storage:`, error);
    
    // Fallback to local storage for development/testing
    console.log(`🔄 Falling back to local storage for ${fileName}`);
    const token = nanoid(32);
    const invoicesDir = path.join(process.cwd(), "invoices");

    // Create invoices directory if it doesn't exist
    await fs.mkdir(invoicesDir, { recursive: true });

    const filePath = path.join(invoicesDir, fileName);
    await fs.writeFile(filePath, pdfBuffer);

    return {
      path: `invoices/${fileName}`,
      token,
    };
  }
}
