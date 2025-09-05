import puppeteer from "puppeteer";
import { Invoice } from "@shared/schema";
import * as fs from "fs/promises";
import * as path from "path";
import { nanoid } from "nanoid";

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
    taxTotal: number;
    grandTotal: number;
  };
  paymentMethod: string;
  paymentStatus?: string;
  amountPaid?: number;
  amountOwing?: number;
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

function generateInvoiceHTML(data: InvoiceData): string {
  const isPaid =
    data.paymentMethod?.toLowerCase() === "paypal" ||
    data.paymentMethod?.toLowerCase() === "credit card" ||
    data.paymentMethod?.toLowerCase() === "credit cards" ||
    data.paymentMethod?.toLowerCase() === "creditcard" ||
    data.paymentStatus === "paid" ||
    data.paymentStatus === "captured";

  const paymentDetails = isPaid
    ? `<div class="payment-status paid">PAID</div>`
    : `
      <div class="payment-method">
        <strong>PAYMENT METHOD</strong><br>
        <span>BANK TRANSFER</span><br>
        <span>#1042</span>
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
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="logo-section">
        <img class="logo" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAACMoAAAKjCAYAAADmwnFWAAAACXBIWXMAACE4AAAhOAFFljFgAAAE02lUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPD94cGFja2V0IGJlZ2luPSfvu78nIGlkPSdXNU0wTXBDZWhpSHpyZVN6TlRjemtjOWQnPz4KPHg6eG1wbWV0YSB4bWxuczp4PSdhZG9iZTpuczptZXRhLyc+CjxyZGY6UkRGIHhtbG5zOnJkZj0naHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyc+CgogPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9JycKICB4bWxuczpBdHRyaWI9J2h0dHA6Ly9ucy5hdHRyaWJ1dGlvbi5jb20vYWRzLzEuMC8nPgogIDxBdHRyaWI6QWRzPgogIDxyZGY6U2VxPgogICAgPHJkZjpsaSByZGY6cGFyc2VUeXBlPSdSZXNvdXJjZSc+CiAgICAgPEF0dHJpYjpDcmVhdGVkPjIwMjUtMDgtMjE8L0F0dHJpYjpDcmVhdGVkPgogICAgIDxBdHRyaWI6RXh0SWQ+NDc0NTE0YWMtNjY1YS00MjE1LTg2MWItNzRiODVmNGM1ZWEyPC9BdHRyaWI6RXh0SWQ+CiAgICAgPEF0dHJpYjpGYklkPjUyNTI2NTkxNDE3OTU4MDwvQXR0cmliOkZiSWQ+CiAgICAgPEF0dHJpYjpUb3VjaFR5cGU+MjwvQXR0cmliOlRvdWNoVHlwZT4KICAgIDwvcmRmOmxpPgogICA8L3JkZjpTZXE+CiAgPC9BdHRyaWI6QWRzPgogPC9yZGY6RGVzY3JpcHRpb24+CgogPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9JycKICB4bWxuczpkYz0naHR0cDovL3B1cmwub3JnL2RjL2VsZW1lbnRzLzEuMS8nPgogIDxkYzp0aXRsZT4KICAgPHJkZjpBbHQ+CiAgICA8cmRmOmxpIHhtbDpsYW5nPSd4LWRlZmF1bHQnPlNQUCBMb2dvIDIwMjUgVHJhbnNwYXJlbnQgU1ZHIC0gMTwvcmRmOmxpPgogICA8L3JkZjpBbHQ+CiAgPC9kYzp0aXRsZT4KIDwvcmRmOkRlc2NyaXB0aW9uPgoKIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PScnCiAgeG1sbnM6cGRmPSdodHRwOi8vbnMuYWRvYmUuY29tL3BkZi8xLjMvJz4KICA8cGRmOkF1dGhvcj5TdXBlcnBoYXJtYWN5cGx1cyBQbHVzPC9wZGY6QXV0aG9yPgogPC9yZGY6RGVzY3JpcHRpb24+CgogPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9JycKICB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8nPgogIDx4bXA6Q3JlYXRvclRvb2w+Q2FudmEgKFJlbmRlcmVyKSBkb2M9REFHaHFRSVFXU2sgdXNlcj1VQUZwSDluOUhMRSBicmFuZD1CQUZwSDBMeFpCNCB0ZW1wbGF0ZT08L3htcDpDcmVhdG9yVG9vbD4KIDwvcmRmOkRlc2NyaXB0aW9uPgo8L3JkZjpSREY+CjwveDp4bXBtZXRhPgo8P3hwYWNrZXQgZW5kPSdyJz8+wVEWLAAA7c5LEREVHic7NoxAQAwDICw1r/putgOEgUIYAcAAAAAAAAAAAL2dwAAAAAAAAAAALxglAEAAAAAAAAAIMEoAwAAAAAAABAgwSgDAAAAAAAAAECCUQYAAAAAAAAAgASjDAAAAAAAAAAACUYZAAAAAAAAAAASjDIAAAAAAAAAACQYZQAAAAAAAAAASDDKAAAAAAAAAACQYJQBAAAAAAAAACDBKAMAAAAAAAAAQIJRBgAAAAAAAACABKMMAAAAAAAAAAAJRhkAAAAAAAAAABKMMgAAAAAAAAAAJBhlAAAAAAAAAABIMMoAAAAAAAAAAJBglAEAAAAAAAAAIMEoAwAAAAAAAABAglEGAAAAAAAAAIAEowwAAAAAAAAAAAlGGQAAAAAAAAAAEowyAAAAAAAAAAAkGGUAAAAAAAAAAEgwygAAAAAAAAAAkGCUAQAAAAAAAAAgwSgDAAAAAAAAAECC" alt="SuperPharmacyPlus Logo" />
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
    
    <table class="items-table">
      <thead>
        <tr>
          <th>ITEM</th>
          <th>DESCRIPTION</th>
          <th style="text-align: center;">QUANTITY</th>
          <th>UNIT PRICE INCL. GST</th>
          <th>GST</th>
          <th>TOTAL</th>
        </tr>
      </thead>
      <tbody>
        ${data.lineItems
          .map(
            (item) => `
        <tr>
          <td>${item.sku}</td>
          <td class="item-name">${item.name}</td>
          <td class="quantity-cell">${item.quantity}</td>
          <td style="text-align: right;">${formatCurrency(item.priceIncTax)}</td>
          <td style="text-align: right;">10%</td>
          <td style="text-align: right;">${formatCurrency(item.totalIncTax)}</td>
        </tr>
        `,
          )
          .join("")}
      </tbody>
    </table>
    
    <div class="totals-section">
      <div class="totals-table">
        <table>
          <tr>
            <td colspan="4">Total excl. GST</td>
            <td class="amount">${formatCurrency(data.totals.subtotalExTax + data.totals.shippingExTax)}</td>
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
        <div>onlineinvoices@superpharmacyplus.com.au</div>
        <div>View this document online at:</div>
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
  const browser = await puppeteer.launch({
    headless: true,
    executablePath:
      "/nix/store/zi4f80l169xlmivz8vja8wlphq74qqk0-chromium-125.0.6422.141/bin/chromium",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--single-process",
      "--disable-gpu",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
    ],
  });

  try {
    const page = await browser.newPage();
    const html = generateInvoiceHTML(data);

    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    const fileName = `invoice-${data.orderId}-${Date.now()}.pdf`;

    return { pdfBuffer: Buffer.from(pdfBuffer), fileName };
  } finally {
    await browser.close();
  }
}

export async function saveInvoicePDF(
  pdfBuffer: Buffer,
  fileName: string,
): Promise<{ path: string; token: string }> {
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
