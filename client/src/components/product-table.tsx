import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { OrderItem } from "@shared/schema";

interface ProductTableProps {
  items: OrderItem[];
  scannedItems: Record<string, number>;
  manualQuantities: Record<string, number>;
  onQuantityChange: (sku: string, quantity: number) => void;
  getTotalQuantity: (sku: string) => number;
}

export default function ProductTable({ 
  items, 
  scannedItems, 
  manualQuantities, 
  onQuantityChange, 
  getTotalQuantity 
}: ProductTableProps) {
  
  const getStatusBadge = (item: OrderItem) => {
    const totalQty = getTotalQuantity(item.sku);
    const isComplete = totalQty >= item.quantity;
    
    if (isComplete) {
      return (
        <Badge className="bg-green-100 text-green-800">
          <i className="fas fa-check-circle mr-1"></i>Complete
        </Badge>
      );
    } else {
      return (
        <Badge className="bg-yellow-100 text-yellow-800">
          <i className="fas fa-clock mr-1"></i>Pending
        </Badge>
      );
    }
  };

  const getQuantityColor = (current: number, expected: number) => {
    if (current >= expected) return "text-success";
    if (current > 0) return "text-warning";
    return "text-warning";
  };

  return (
    <Card className="bg-surface rounded-xl shadow-lg overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-secondary">
          <i className="fas fa-list text-primary mr-2"></i>Order Items
        </h3>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Product
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                Expected
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                Scanned
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                Manual Qty
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {items.map((item) => (
              <tr key={item.sku} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div>
                    <div className="text-sm font-medium text-gray-900">{item.name}</div>
                    <div className="text-sm text-gray-500">SKU: {item.sku}</div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-center">
                  <span className="text-lg font-semibold text-secondary">{item.quantity}</span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-center">
                  <span className={`text-lg font-semibold ${getQuantityColor(scannedItems[item.sku] || 0, item.quantity)}`}>
                    {scannedItems[item.sku] || 0}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-center">
                  <div className="flex items-center justify-center space-x-2">
                    <Button
                      onClick={() => onQuantityChange(item.sku, Math.max(0, (manualQuantities[item.sku] || 0) - 1))}
                      variant="outline"
                      size="sm"
                      className="w-8 h-8 rounded-full p-0 hover:bg-red-50 hover:border-red-300"
                      disabled={(manualQuantities[item.sku] || 0) <= 0}
                    >
                      <i className="fas fa-minus text-xs"></i>
                    </Button>
                    <Input
                      type="number"
                      min="0"
                      value={manualQuantities[item.sku] || 0}
                      onChange={(e) => onQuantityChange(item.sku, parseInt(e.target.value) || 0)}
                      className="w-16 text-center"
                    />
                    <Button
                      onClick={() => onQuantityChange(item.sku, (manualQuantities[item.sku] || 0) + 1)}
                      variant="outline"
                      size="sm"
                      className="w-8 h-8 rounded-full p-0 hover:bg-green-50 hover:border-green-300"
                    >
                      <i className="fas fa-plus text-xs"></i>
                    </Button>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-center">
                  {getStatusBadge(item)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
