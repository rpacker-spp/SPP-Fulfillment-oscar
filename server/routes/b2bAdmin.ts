import { Router } from "express";
import { isAuthenticated } from "../replitAuth";
import { requirePermission } from "../middleware/permissions";
import { listInvoices, getInvoice, createOfflinePayment, sendInvoiceMail, getPayments } from "../services/bigcommerceB2BInvoices";
import { getOrder, getOrderByNumber, updateOrderStatus } from "../services/bigcommerceOrders";
import { getStoreHash } from "../services/bigcommerce-config";
import { sendEmail } from "../services/email-service";
import { z } from "zod";
import { db } from "../db";
import { orders } from "../../shared/schema";
import { inArray } from "drizzle-orm";

const router = Router();

// Zod schemas for validation
const paymentItemSchema = z.object({
  invoiceId: z.number(),
  amount: z.union([z.string(), z.number()]),
  customerId: z.string(),
  orderNumber: z.string(),
  currency: z.string()
});

const bulkPaymentSchema = z.object({
  items: z.array(paymentItemSchema),
  payment_method: z.string(),
  reference: z.string(),
  payment_date: z.string()
});

const resendInvoiceSchema = z.object({
  invoiceIds: z.array(z.number()),
  toEmail: z.string().optional(),
  customBody: z.string().optional(),
  combineIntoOneEmail: z.boolean().optional(),
  customerName: z.string().optional(),
  invoiceDetails: z.array(z.object({
    orderNumber: z.string(),
    invoiceDate: z.string().nullable().optional(),
    dueDate: z.string().nullable().optional(),
    amount: z.union([z.string(), z.number()])
  })).optional()
});

// Shared helpers
const toISO = (ts: any): string | null => {
  if (!ts || typeof ts !== "number" || ts <= 0) return null;
  const d = new Date(ts * 1000);
  return isNaN(d.getTime()) ? null : d.toISOString();
};

const toNum = (v: any): number => parseFloat(String(v ?? 0)) || 0;

/**
 * Fetch BC order statuses from local DB for a list of order numbers.
 * Returns a map of orderNumber (string) → orderStatus (string|null)
 */
async function fetchBcOrderStatuses(orderNumbers: string[]): Promise<Record<string, string | null>> {
  if (orderNumbers.length === 0) return {};
  try {
    const rows = await db
      .select({ bigcommerceOrderId: orders.bigcommerceOrderId, orderStatus: orders.orderStatus })
      .from(orders)
      .where(inArray(orders.bigcommerceOrderId, orderNumbers));
    const map: Record<string, string | null> = {};
    for (const row of rows) {
      map[row.bigcommerceOrderId] = row.orderStatus ?? null;
    }
    return map;
  } catch (err) {
    console.error("[B2B Admin] Failed to fetch BC order statuses:", err);
    return {};
  }
}

/**
 * Fetch customer emails from local DB for a list of order numbers.
 * Returns a map of orderNumber (string) → customerEmail (string|null)
 */
async function fetchOrderEmails(orderNumbers: string[]): Promise<Record<string, string | null>> {
  if (orderNumbers.length === 0) return {};
  try {
    const rows = await db
      .select({ bigcommerceOrderId: orders.bigcommerceOrderId, customerEmail: orders.customerEmail })
      .from(orders)
      .where(inArray(orders.bigcommerceOrderId, orderNumbers));
    const map: Record<string, string | null> = {};
    for (const row of rows) {
      map[row.bigcommerceOrderId] = row.customerEmail ?? null;
    }
    return map;
  } catch (err) {
    console.error("[B2B Admin] Failed to fetch order emails:", err);
    return {};
  }
}

/**
 * Build an HTML combined invoice email body
 */
function buildCombinedInvoiceEmailHtml(params: {
  customBody?: string;
  customerName?: string;
  invoiceDetails: Array<{
    orderNumber: string;
    invoiceDate?: string | null;
    dueDate?: string | null;
    amount: string | number;
  }>;
}): string {
  const { customBody, customerName, invoiceDetails } = params;
  const now = new Date();

  const formatDate = (d: string | null | undefined): string => {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleDateString("en-AU", { day: "2-digit", month: "2-digit", year: "numeric" });
    } catch {
      return "—";
    }
  };

  const bodyText = (customBody || "")
    .replace(/\{\{customerName\}\}/g, customerName || "Valued Customer")
    .replace(/\n/g, "<br>");

  const rows = invoiceDetails.map(inv => {
    const isOverdue = inv.dueDate && new Date(inv.dueDate) < now;
    const rowStyle = isOverdue
      ? 'background-color:#fff5f5; color:#c0392b;'
      : '';
    const amountNum = parseFloat(String(inv.amount)) || 0;
    return `
      <tr style="${rowStyle}">
        <td style="padding:8px 12px; border-bottom:1px solid #e5e7eb;">${inv.orderNumber}</td>
        <td style="padding:8px 12px; border-bottom:1px solid #e5e7eb;">${formatDate(inv.invoiceDate)}</td>
        <td style="padding:8px 12px; border-bottom:1px solid #e5e7eb;">${formatDate(inv.dueDate)}${isOverdue ? ' <span style="color:#c0392b; font-weight:bold;">(OVERDUE)</span>' : ''}</td>
        <td style="padding:8px 12px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:600;">$${amountNum.toFixed(2)}</td>
      </tr>`;
  }).join("");

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; color: #374151; max-width: 700px; margin: 0 auto; padding: 20px;">
  <div style="margin-bottom: 24px;">
    ${bodyText}
  </div>
  <table style="width:100%; border-collapse:collapse; border:1px solid #e5e7eb; margin-top:16px;">
    <thead>
      <tr style="background-color:#f9fafb;">
        <th style="padding:10px 12px; border-bottom:2px solid #e5e7eb; text-align:left; font-size:13px;">Order #</th>
        <th style="padding:10px 12px; border-bottom:2px solid #e5e7eb; text-align:left; font-size:13px;">Invoice Date</th>
        <th style="padding:10px 12px; border-bottom:2px solid #e5e7eb; text-align:left; font-size:13px;">Due Date</th>
        <th style="padding:10px 12px; border-bottom:2px solid #e5e7eb; text-align:right; font-size:13px;">Amount Owing</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  <p style="margin-top:24px; font-size:12px; color:#9ca3af;">
    This is an automated invoice summary. Please do not reply to this email.
  </p>
</body>
</html>`;
}

/**
 * GET /api/b2b-admin/config
 * Returns store admin URL for linking to BC admin order views
 */
router.get("/config", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const storeHash = getStoreHash();
    const storeAdminUrl = storeHash
      ? `https://store-${storeHash}.mybigcommerce.com/manage/orders`
      : null;
    res.json({ storeAdminUrl });
  } catch (error: any) {
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/invoices/outstanding
 * Returns outstanding invoices grouped by company (status 0 + 1)
 */
router.get("/invoices/outstanding", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const filter = req.query.filter as string;
    const now = Math.floor(Date.now() / 1000);

    // Fetch open (0) and partial (1) invoices
    const [openRes, partialRes] = await Promise.all([
      listInvoices({ status: 0, limit: 250 }),
      listInvoices({ status: 1, limit: 250 })
    ]);

    let allInvoices = [...(openRes.data || []), ...(partialRes.data || [])];

    // Apply overdue filter if requested
    if (filter === "overdue") {
      allInvoices = allInvoices.filter(inv => inv.dueDate && inv.dueDate < now);
    }

    // Enrich with BC order status and customer emails from local DB
    const orderNumbers = Array.from(new Set(allInvoices.map(inv => String(inv.orderNumber))));
    const [bcStatusMap, emailMap] = await Promise.all([
      fetchBcOrderStatuses(orderNumbers),
      fetchOrderEmails(orderNumbers)
    ]);

    // Group by customerId
    const grouped = allInvoices.reduce((acc: any, inv) => {
      const companyId = inv.customerId;
      if (!acc[companyId]) {
        acc[companyId] = {
          company_name: inv.customerName,
          company_id: companyId,
          invoices: []
        };
      }
      const orderNum = String(inv.orderNumber);
      acc[companyId].invoices.push({
        invoice_id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        orderNumber: orderNum,
        dueDate: toISO(inv.dueDate),
        invoiceDate: toISO(inv.details?.header?.orderDate),
        originalBalance: {
          value: toNum(inv.originalBalance?.value),
          code: inv.originalBalance?.code || "AUD"
        },
        openBalance: {
          value: toNum(inv.openBalance?.value),
          code: inv.openBalance?.code || "AUD"
        },
        currency: inv.originalBalance?.code || "AUD",
        customerId: inv.customerId,
        customerName: inv.customerName,
        status: inv.status,
        bcOrderStatus: bcStatusMap[orderNum] ?? null,
        customerEmail: emailMap[orderNum] ?? null
      });
      return acc;
    }, {});

    res.json(Object.values(grouped));
  } catch (error: any) {
    console.error("Error fetching outstanding invoices:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/invoices/all
 * Returns ALL invoices (open + partial + paid) as a flat array.
 * MUST be registered before the /:invoiceId wildcard route.
 */
router.get("/invoices/all", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const [openRes, partialRes, paidRes] = await Promise.all([
      listInvoices({ status: 0, limit: 250 }),
      listInvoices({ status: 1, limit: 250 }),
      listInvoices({ status: 2, limit: 250 })
    ]);

    const allInvoices = [
      ...(openRes.data || []),
      ...(partialRes.data || []),
      ...(paidRes.data || [])
    ];

    // Enrich with BC order status from local DB
    const orderNumbers = Array.from(new Set(allInvoices.map(inv => String(inv.orderNumber))));
    const bcStatusMap = await fetchBcOrderStatuses(orderNumbers);

    const normalized = allInvoices.map(inv => ({
      invoice_id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      orderNumber: String(inv.orderNumber),
      companyId: inv.customerId,
      companyName: inv.customerName,
      status: inv.status,
      dueDate: toISO(inv.dueDate),
      invoiceDate: toISO(inv.details?.header?.orderDate),
      originalBalance: {
        value: toNum(inv.originalBalance?.value),
        code: inv.originalBalance?.code || "AUD"
      },
      openBalance: {
        value: toNum(inv.openBalance?.value),
        code: inv.openBalance?.code || "AUD"
      },
      currency: inv.originalBalance?.code || "AUD",
      customerId: inv.customerId,
      customerName: inv.customerName,
      bcOrderStatus: bcStatusMap[String(inv.orderNumber)] ?? null
    }));

    res.json(normalized);
  } catch (error: any) {
    console.error("Error fetching all invoices:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/invoices/:invoiceId
 * Returns single invoice details with payment history
 */
router.get("/invoices/:invoiceId", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const { invoiceId } = req.params;
    const [invoice, payments] = await Promise.all([
      getInvoice(invoiceId),
      getPayments({ invoiceId: parseInt(invoiceId) })
    ]);

    res.json({
      ...invoice,
      payments: payments.data || []
    });
  } catch (error: any) {
    console.error(`Error fetching invoice ${req.params.invoiceId}:`, error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * POST /api/b2b-admin/payments
 * Bulk record offline payments
 */
router.post("/payments", isAuthenticated, requirePermission('b2b.admin.payments'), async (req, res) => {
  try {
    const body = bulkPaymentSchema.parse(req.body);
    const { items, payment_method, reference, payment_date } = body;

    // Group items by customerId
    const companyGroups = items.reduce((acc: any, item) => {
      if (!acc[item.customerId]) acc[item.customerId] = [];
      acc[item.customerId].push(item);
      return acc;
    }, {});

    const results = [];

    for (const companyId of Object.keys(companyGroups)) {
      const companyItems = companyGroups[companyId];
      
      try {
        const payload = {
          lineItems: companyItems.map((item: any) => ({
            invoiceId: item.invoiceId,
            amount: item.amount
          })),
          currency: companyItems[0].currency,
          details: { memo: reference },
          customerId: companyId,
          payerName: payment_method,
          processingStatus: 3
        };

        await createOfflinePayment(payload);

        for (const item of companyItems) {
          try {
            const updatedInvoice = await getInvoice(item.invoiceId);
            let orderStatusChanged = false;
            let newOrderStatus = null;

            if (updatedInvoice.status === 2) {
              const bcOrder = await updateOrderStatus(item.orderNumber, 11, {
                payment_method: payment_method,
                external_source: "B2B Admin"
              });
              orderStatusChanged = true;
              newOrderStatus = bcOrder.status;
            }

            results.push({
              invoiceId: item.invoiceId,
              success: true,
              orderStatusChanged,
              newOrderStatus
            });
          } catch (err: any) {
            results.push({
              invoiceId: item.invoiceId,
              success: true,
              orderStatusChanged: false,
              error: `Order update failed: ${err.message}`
            });
          }
        }
      } catch (err: any) {
        for (const item of companyItems) {
          results.push({
            invoiceId: item.invoiceId,
            success: false,
            error: err.message
          });
        }
      }
    }

    res.json({ results });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Validation error", errors: error.errors });
    }
    console.error("Error processing bulk payments:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * POST /api/b2b-admin/invoices/resend
 * Resend invoice emails — supports single combined email for multiple invoices
 */
router.post("/invoices/resend", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const { invoiceIds, toEmail, customBody, combineIntoOneEmail, customerName, invoiceDetails } = resendInvoiceSchema.parse(req.body);

    // Single combined email mode
    if (combineIntoOneEmail && invoiceIds.length > 1 && toEmail && invoiceDetails && invoiceDetails.length > 0) {
      const html = buildCombinedInvoiceEmailHtml({ customBody, customerName, invoiceDetails });
      const emailResult = await sendEmail({
        to: toEmail,
        subject: "Your Outstanding Invoices",
        html
      });

      if (!emailResult.success) {
        console.error("[B2B Admin] Combined email failed:", emailResult.error);
        return res.status(500).json({ successCount: 0, failCount: invoiceIds.length, error: emailResult.error });
      }

      // Also notify BC of each send (fire-and-forget, don't fail if these error)
      for (const id of invoiceIds) {
        sendInvoiceMail(id, {}).catch(err =>
          console.warn(`[B2B Admin] BC send-mail notification failed for invoice ${id}:`, err.message)
        );
      }

      return res.json({ successCount: invoiceIds.length, failCount: 0 });
    }

    // Default: send individual emails for each invoice
    let successCount = 0;
    let failCount = 0;

    for (const id of invoiceIds) {
      try {
        await sendInvoiceMail(id, { toEmail, customBody });
        successCount++;
      } catch (err) {
        console.error(`Failed to resend invoice ${id}:`, err);
        failCount++;
      }
    }

    res.json({ successCount, failCount });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Validation error", errors: error.errors });
    }
    console.error("Error resending invoices:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/volume
 * Returns 30-day and previous 30-day invoice volume (ALL statuses).
 * NOTE: Must NOT use /invoices/volume — that path is caught by /invoices/:invoiceId first.
 */
router.get("/volume", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const result = await listInvoices({ limit: 250 });
    const invoices = result.data || [];

    const nowSec = Math.floor(Date.now() / 1000);
    const day30 = 30 * 24 * 60 * 60;
    const day60 = 60 * 24 * 60 * 60;

    let current30d = 0;
    let previous30d = 0;
    const dailyMap: Record<string, number> = {};

    for (const inv of invoices) {
      const orderDate = inv.details?.header?.orderDate;
      if (!orderDate || typeof orderDate !== "number" || orderDate <= 0) continue;

      const amount = toNum(inv.originalBalance?.value);
      const age = nowSec - orderDate;

      if (age >= 0 && age <= day30) {
        current30d += amount;
        const dateKey = new Date(orderDate * 1000).toISOString().slice(0, 10);
        dailyMap[dateKey] = (dailyMap[dateKey] || 0) + amount;
      } else if (age > day30 && age <= day60) {
        previous30d += amount;
      }
    }

    const chartData: { date: string; value: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-AU", { month: "short", day: "numeric" });
      chartData.push({ date: label, value: dailyMap[dateKey] || 0 });
    }

    const percentChange = previous30d === 0
      ? (current30d > 0 ? 100 : 0)
      : Math.round(((current30d - previous30d) / previous30d) * 100);

    res.json({ current30d, previous30d, percentChange, chartData });
  } catch (error: any) {
    console.error("Error fetching B2B volume:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/live-order-statuses?orderNumbers=123,456,...
 * Fetches live order status labels directly from BigCommerce API (not local DB).
 * Returns { [orderNumber]: statusLabel | null }
 */
router.get("/live-order-statuses", isAuthenticated, requirePermission('b2b.admin.view'), async (req, res) => {
  try {
    const raw = req.query.orderNumbers as string;
    if (!raw) return res.json({});

    const orderNumbers = raw.split(",").map(s => s.trim()).filter(Boolean);
    if (orderNumbers.length === 0) return res.json({});

    const results = await Promise.all(
      orderNumbers.map(async (num) => {
        try {
          const order = await getOrderByNumber(num);
          return { num, status: order?.status ?? null };
        } catch {
          return { num, status: null };
        }
      })
    );

    const map: Record<string, string | null> = {};
    for (const r of results) map[r.num] = r.status;
    res.json(map);
  } catch (error: any) {
    console.error("Error fetching live order statuses:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

/**
 * GET /api/b2b-admin/b2b-order-ids
 * Returns list of order IDs that have B2B invoices
 */
const orderIdCache = {
  data: [] as number[],
  timestamp: 0,
  TTL: 5 * 60 * 1000
};

router.get("/b2b-order-ids", isAuthenticated, async (req, res) => {
  try {
    const now = Date.now();
    if (orderIdCache.timestamp && (now - orderIdCache.timestamp < orderIdCache.TTL)) {
      return res.json({ orderIds: orderIdCache.data });
    }

    let allOrderIds: number[] = [];
    let offset = 0;
    const limit = 250;
    let hasMore = true;

    while (hasMore) {
      const result = await listInvoices({ limit, offset });
      const invoices = result.data || [];
      if (invoices.length === 0) break;

      const ids = invoices.map(inv => parseInt(String(inv.orderNumber))).filter(id => !isNaN(id));
      allOrderIds = [...allOrderIds, ...ids];
      
      if (invoices.length < limit) {
        hasMore = false;
      } else {
        offset += limit;
      }
    }

    const uniqueOrderIds = Array.from(new Set(allOrderIds));
    orderIdCache.data = uniqueOrderIds;
    orderIdCache.timestamp = now;

    res.json({ orderIds: uniqueOrderIds });
  } catch (error: any) {
    console.error("Error fetching B2B order IDs:", error);
    res.status(500).json({ message: error.message || "Internal server error" });
  }
});

export default router;
