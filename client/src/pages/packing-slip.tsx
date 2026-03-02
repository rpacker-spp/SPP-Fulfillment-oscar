import { useRef, useEffect } from "react";
import { useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Printer, ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OrderWithBigCommerceData, FulfillmentLog } from "@shared/schema";
import JsBarcode from "jsbarcode";

export default function PackingSlip() {
  const [, params] = useRoute("/packing-slip/:orderId");
  const orderId = params?.orderId || "";
  const barcodeRef = useRef<SVGSVGElement>(null);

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
  const shippingMethod = shipping?.shipping_method || "Standard";

  const customerName = shipping
    ? `${shipping.first_name || ""} ${shipping.last_name || ""}`.trim()
    : order?.customerName || "";

  const addressLines = shipping
    ? [
        shipping.street_1,
        shipping.street_2 || null,
        [shipping.city, shipping.state, shipping.zip].filter(Boolean).join(" "),
        shipping.country && shipping.country !== "Australia" ? shipping.country : null,
      ].filter(Boolean)
    : [];

  const orderNumber = order?.bigcommerceOrderId || orderId;
  const orderDate = order?.dateCreated
    ? format(new Date(order.dateCreated), "dd/MM/yyyy")
    : format(new Date(), "dd/MM/yyyy");

  useEffect(() => {
    if (barcodeRef.current && orderNumber) {
      try {
        JsBarcode(barcodeRef.current, String(orderNumber), {
          format: "CODE128",
          width: 1.5,
          height: 36,
          displayValue: false,
          margin: 0,
          background: "#ffffff",
          lineColor: "#000000",
        });
      } catch {
        // silently ignore
      }
    }
  }, [orderNumber, isLoading]);

  return (
    <div className="packing-slip-page bg-gray-100">
      <style>{`
        @page {
          size: A4;
          margin: 0;
        }
        @media print {
          /* Suppress browser date/title/URL chrome */
          html, body {
            margin: 0 !important;
            padding: 0 !important;
          }
          /* Hide the Replit dev banner (injected as a sibling of #root in <body>) */
          body > *:not(#root) {
            display: none !important;
          }
          /* Hide the PWA install prompt */
          .pwa-install-prompt {
            display: none !important;
          }
          /* Hide the version indicator */
          [data-testid="version-indicator"] {
            display: none !important;
          }
          .packing-slip-page {
            min-height: 0 !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
          .print-wrapper {
            padding: 0 !important;
          }
          #print-document {
            box-shadow: none !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 10mm !important;
            box-sizing: border-box !important;
          }
          img {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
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

      {/* Error state */}
      {!isLoading && !order && (
        <div className="no-print flex items-center justify-center py-24">
          <div className="text-center max-w-sm">
            <AlertCircle className="mx-auto mb-4 text-red-500" size={48} />
            <h2 className="text-xl font-semibold text-gray-800 mb-2">Order Not Found</h2>
            <p className="text-gray-600 mb-6">
              Could not load order <strong>{orderId}</strong>. The order may not exist or you may not have permission to view it.
            </p>
            <Button variant="outline" onClick={() => window.close()}>
              <ArrowLeft size={16} className="mr-2" />
              Close
            </Button>
          </div>
        </div>
      )}

      {/* Packing slip document */}
      {!isLoading && order && (
        <div className="print-wrapper p-6">
          <div
            id="print-document"
            className="bg-white mx-auto shadow-lg"
            style={{ maxWidth: "780px", fontFamily: "Arial, sans-serif", fontSize: "10pt", color: "#000" }}
          >
            {/* ── Header ── */}
            <div style={{ padding: "12px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: "18pt", fontWeight: "bold", lineHeight: 1.2, color: "#000" }}>SuperPharmacyPlus</div>
                <div style={{ fontSize: "11pt", color: "#444", marginBottom: "4px" }}>Packing Slip</div>
                <div style={{ fontSize: "8.5pt", color: "#555" }}>superpharmacyplus.com.au</div>
                <div style={{ fontSize: "8.5pt", color: "#555" }}>621 Stafford Road, Stafford, QLD 4053</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "12pt", fontWeight: "bold", color: "#000", marginBottom: "4px" }}>Invoice #{orderNumber}</div>
                <svg ref={barcodeRef} />
              </div>
            </div>

            {/* ── Date / Courier row ── */}
            <div style={{ padding: "5px 20px 8px", display: "flex", gap: "28px", fontSize: "8.5pt", color: "#444" }}>
              <span>Date {orderDate}</span>
              <span>{shippingMethod}</span>
            </div>

            {/* ── Partially Shipped banner ── */}
            {isPartiallyShipped && (
              <div style={{
                margin: "0 20px 8px",
                padding: "6px 12px",
                border: "2px solid #000",
                borderRadius: "4px",
                background: "#fff",
                color: "#000",
                fontWeight: "bold",
                fontSize: "10pt",
                letterSpacing: "0.04em",
              }}>
                ★ PARTIALLY SHIPPED — Not all items are packed
              </div>
            )}

            {/* ── Customer address box ── */}
            <div style={{
              margin: "0 20px",
              padding: "8px 12px",
              border: "1px solid #999",
              borderRadius: "4px",
              fontSize: "9.5pt",
              lineHeight: "1.5",
              color: "#000",
            }}>
              <div style={{ fontWeight: "bold" }}>{customerName}</div>
              {addressLines.map((line, i) => (
                <div key={i}>{line as string}</div>
              ))}
            </div>

            {/* ── Order reference ── */}
            <div style={{ padding: "5px 20px 8px", fontSize: "9.5pt", color: "#000" }}>
              <strong>Order#:</strong> {orderId}
            </div>

            {/* ── Items table ── */}
            <div style={{ padding: "0 20px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9.5pt" }}>
                <thead>
                  <tr style={{ background: "#f0f0f0" }}>
                    <th style={{ border: "1px solid #999", padding: "6px", textAlign: "center", width: "60px", color: "#000" }}>Image</th>
                    <th style={{ border: "1px solid #999", padding: "6px", textAlign: "center", width: "45px", color: "#000" }}>Qty</th>
                    <th style={{ border: "1px solid #999", padding: "6px", textAlign: "left", color: "#000" }}>Product</th>
                    <th style={{ border: "1px solid #999", padding: "6px", textAlign: "center", width: "85px", color: "#000" }}>SKU</th>
                    <th style={{ border: "1px solid #999", padding: "6px", textAlign: "center", width: "60px", color: "#000" }}>Packed</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item: any) => {
                    const product = (productDetails as any)[item.sku];
                    const imgUrl = product?.images?.[0]?.thumbnail_url || product?.images?.[0]?.image_url || null;
                    const packed = packedMap[item.sku] ?? 0;
                    const isUnderPacked = packed < item.quantity;

                    return (
                      <tr key={item.sku} style={{ pageBreakInside: "avoid" }}>
                        <td style={{ border: "1px solid #999", padding: "4px", textAlign: "center", verticalAlign: "middle" }}>
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={item.name}
                              style={{ maxWidth: "45px", maxHeight: "45px", objectFit: "contain", display: "block", margin: "0 auto" }}
                            />
                          ) : (
                            <div style={{ width: "45px", height: "45px", background: "#e0e0e0", borderRadius: "3px", margin: "0 auto" }} />
                          )}
                        </td>
                        <td style={{ border: "1px solid #999", padding: "4px", textAlign: "center", fontWeight: "bold", verticalAlign: "middle", color: "#000" }}>
                          {item.quantity}
                        </td>
                        <td style={{ border: "1px solid #999", padding: "4px", verticalAlign: "middle", color: "#000" }}>
                          <div style={{ fontWeight: "500" }}>{item.name}</div>
                        </td>
                        <td style={{ border: "1px solid #999", padding: "4px", textAlign: "center", color: "#444", fontSize: "8.5pt", verticalAlign: "middle" }}>
                          {item.sku}
                        </td>
                        <td style={{ border: "1px solid #999", padding: "4px", textAlign: "center", fontWeight: "bold", verticalAlign: "middle", color: "#000" }}>
                          {isUnderPacked ? `${packed}*` : packed}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Asterisk legend */}
              {isPartiallyShipped && (
                <div style={{ fontSize: "8pt", color: "#444", marginTop: "4px" }}>
                  * Item not fully packed — quantity shown is what was actually included in this shipment
                </div>
              )}
            </div>

            {/* ── Footer ── */}
            <div style={{ padding: "12px 20px 16px", fontSize: "9.5pt" }}>
              <div style={{ marginBottom: "10px", color: "#000" }}>
                Packed By: <span style={{ borderBottom: "1px solid #000", display: "inline-block", width: "180px" }}>&nbsp;</span>
              </div>
              <div style={{ textAlign: "center", color: "#444", fontSize: "8.5pt", borderTop: "1px solid #ccc", paddingTop: "8px" }}>
                {isPartiallyShipped
                  ? "We apologise that we were unable to ship your complete order at this time. Our customer service team will be in contact with you. Alternatively, please contact us at online@superpharmacyplus.com.au"
                  : "Thank you for your order! For any issues please contact us at online@superpharmacyplus.com.au"
                }
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
