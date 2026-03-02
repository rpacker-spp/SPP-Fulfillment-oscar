import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Printer, ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OrderWithBigCommerceData, FulfillmentLog } from "@shared/schema";

export default function PackingSlip() {
  const [, params] = useRoute("/packing-slip/:orderId");
  const orderId = params?.orderId || "";

  const { data: order, isLoading: orderLoading } = useQuery<OrderWithBigCommerceData>({
    queryKey: [`/api/orders/${orderId}`],
    enabled: !!orderId,
  });

  const { data: fulfillmentLogs = [], isLoading: logsLoading } = useQuery<FulfillmentLog[]>({
    queryKey: [`/api/fulfillment-logs/order/${orderId}`],
    enabled: !!orderId,
  });

  const { data: productDetails = {}, isLoading: productsLoading } = useQuery({
    queryKey: [`/api/products/batch-lookup`, orderId],
    queryFn: async () => {
      if (!order?.items || order.items.length === 0) return {};
      const skus = order.items.map((item: any) => item.sku);
      try {
        const response = await fetch("/api/products/batch-lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ skus }),
        });
        return response.ok ? await response.json() : {};
      } catch {
        return {};
      }
    },
    enabled: !!order?.items && order.items.length > 0,
  });

  const isLoading = orderLoading || logsLoading || productsLoading;

  const mostRecentLog = fulfillmentLogs.length > 0
    ? [...fulfillmentLogs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0]
    : null;

  const packedMap: Record<string, number> = {};
  if (mostRecentLog?.items) {
    for (const item of mostRecentLog.items as any[]) {
      packedMap[item.sku] = (item.scanned || 0) + (item.manual || 0);
    }
  }

  const items = order?.items || [];
  const isPartiallyShipped = items.some((item: any) => {
    const packed = packedMap[item.sku] ?? 0;
    return packed < item.quantity;
  });

  const shipping = order?.bigcommerceData?.shippingAddresses?.[0];
  const shippingMethod = shipping?.shipping_method || "Local";

  const customerName = shipping
    ? `${shipping.first_name || ""} ${shipping.last_name || ""}`.trim()
    : order?.customerName || "";

  const addressLines = shipping
    ? [
        shipping.street_1,
        shipping.street_2 || null,
        [shipping.city, shipping.state, shipping.zip].filter(Boolean).join(" "),
        shipping.country !== "Australia" ? shipping.country : null,
      ].filter(Boolean)
    : [];

  const orderNumber = order?.bigcommerceOrderId || orderId;
  const orderDate = order?.dateCreated
    ? format(new Date(order.dateCreated), "dd/MM/yyyy")
    : format(new Date(), "dd/MM/yyyy");

  return (
    <div className="min-h-screen bg-gray-100">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: white !important; margin: 0; }
          .print-card { box-shadow: none !important; border: none !important; margin: 0 !important; max-width: 100% !important; }
        }
        @page {
          size: A4;
          margin: 12mm;
        }
      `}</style>

      {/* Screen-only controls */}
      <div className="no-print bg-white border-b px-6 py-3 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <Button variant="outline" size="sm" onClick={() => window.close()}>
          <ArrowLeft size={16} className="mr-2" />
          Close
        </Button>
        <h1 className="font-semibold text-gray-700">Packing Slip Preview</h1>
        <Button
          onClick={() => window.print()}
          disabled={isLoading}
          className="bg-blue-600 hover:bg-blue-700 text-white"
          size="sm"
        >
          <Printer size={16} className="mr-2" />
          Print / Save PDF
        </Button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="no-print flex items-center justify-center py-24">
          <Loader2 className="animate-spin mr-3 text-blue-600" size={28} />
          <span className="text-gray-600 text-lg">Loading order data…</span>
        </div>
      )}

      {/* Packing slip document */}
      {!isLoading && order && (
        <div className="p-6 print:p-0">
          <div
            className="print-card bg-white mx-auto shadow-lg"
            style={{ maxWidth: "780px", fontFamily: "Arial, sans-serif", fontSize: "11pt" }}
          >
            {/* ── Header ── */}
            <div style={{ padding: "20px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: "20pt", fontWeight: "bold", lineHeight: 1.2 }}>SuperPharmacyPlus</div>
                <div style={{ fontSize: "12pt", color: "#555", marginBottom: "6px" }}>Packing Slip</div>
                <div style={{ fontSize: "9pt", color: "#666" }}>superpharmacy.com.au</div>
                <div style={{ fontSize: "9pt", color: "#666" }}>621 Stafford Road, Stafford, QLD 4053</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "13pt", fontWeight: "bold" }}>Invoice #{orderNumber}</div>
              </div>
            </div>

            {/* ── Date / Courier row ── */}
            <div style={{ padding: "8px 24px", display: "flex", gap: "32px", fontSize: "9pt", color: "#444" }}>
              <span>Date {orderDate}</span>
              <span>Courier ({shippingMethod} -)</span>
            </div>

            {/* ── Partially Shipped banner ── */}
            {isPartiallyShipped && (
              <div style={{
                margin: "0 24px 10px",
                padding: "8px 14px",
                border: "2px solid #dc2626",
                borderRadius: "4px",
                background: "#fef2f2",
                color: "#dc2626",
                fontWeight: "bold",
                fontSize: "11pt",
                letterSpacing: "0.05em",
              }}>
                ★ PARTIALLY SHIPPED — Not all items are packed
              </div>
            )}

            {/* ── Customer address box ── */}
            <div style={{
              margin: "0 24px",
              padding: "12px 14px",
              border: "1px solid #ccc",
              borderRadius: "4px",
              fontSize: "10pt",
              lineHeight: "1.6",
              minHeight: "80px",
            }}>
              <div style={{ fontWeight: "bold" }}>{customerName}</div>
              {addressLines.map((line, i) => (
                <div key={i}>{line as string}</div>
              ))}
            </div>

            {/* ── Quote/Order reference ── */}
            <div style={{ padding: "8px 24px 12px", fontSize: "10pt" }}>
              <strong>Quote#:</strong> {orderId}
            </div>

            {/* ── Items table ── */}
            <div style={{ padding: "0 24px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10pt" }}>
                <thead>
                  <tr style={{ background: "#f3f4f6" }}>
                    <th style={{ border: "1px solid #ccc", padding: "8px", textAlign: "center", width: "70px" }}>Image</th>
                    <th style={{ border: "1px solid #ccc", padding: "8px", textAlign: "center", width: "50px" }}>Qty</th>
                    <th style={{ border: "1px solid #ccc", padding: "8px", textAlign: "left" }}>Product</th>
                    <th style={{ border: "1px solid #ccc", padding: "8px", textAlign: "center", width: "90px" }}>SKU</th>
                    <th style={{ border: "1px solid #ccc", padding: "8px", textAlign: "center", width: "60px" }}>Packed</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item: any) => {
                    const product = (productDetails as any)[item.sku];
                    const imgUrl = product?.images?.[0]?.thumbnail_url || product?.images?.[0]?.image_url || null;
                    const packed = packedMap[item.sku] ?? 0;
                    const packedColor =
                      packed === item.quantity ? "#16a34a"
                      : packed > 0 ? "#d97706"
                      : "#dc2626";

                    return (
                      <tr key={item.sku} style={{ pageBreakInside: "avoid" }}>
                        <td style={{ border: "1px solid #ccc", padding: "6px", textAlign: "center", verticalAlign: "middle" }}>
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={item.name}
                              style={{ maxWidth: "55px", maxHeight: "55px", objectFit: "contain", display: "block", margin: "0 auto" }}
                            />
                          ) : (
                            <div style={{ width: "55px", height: "55px", background: "#e5e7eb", borderRadius: "4px", margin: "0 auto" }} />
                          )}
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "6px", textAlign: "center", fontWeight: "bold", verticalAlign: "middle" }}>
                          {item.quantity}
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "6px", verticalAlign: "middle" }}>
                          <div style={{ fontWeight: "500" }}>{item.name}</div>
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "6px", textAlign: "center", color: "#555", fontSize: "9pt", verticalAlign: "middle" }}>
                          {item.sku}
                        </td>
                        <td style={{ border: "1px solid #ccc", padding: "6px", textAlign: "center", fontWeight: "bold", color: packedColor, verticalAlign: "middle" }}>
                          {packed}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Footer ── */}
            <div style={{ padding: "20px 24px 24px", fontSize: "10pt" }}>
              <div style={{ marginBottom: "16px" }}>
                Packed By: <span style={{ borderBottom: "1px solid #333", display: "inline-block", width: "200px" }}>&nbsp;</span>
              </div>
              <div style={{ textAlign: "center", color: "#555", fontSize: "9pt", borderTop: "1px solid #e5e7eb", paddingTop: "12px" }}>
                Thank you for your order! If there are any issues, please contact us via online@superpharmacy.com.au
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
