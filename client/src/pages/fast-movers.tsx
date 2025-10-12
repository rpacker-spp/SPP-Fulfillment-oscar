import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Printer, TrendingUp, Package, DollarSign, Calendar } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface FastMover {
  sku: string;
  name: string;
  quantitySold: number;
  valueSold: number;
  ratePerMonth: number;
  ratePer90Days: number;
}

type PresetRange = 'last30days' | 'lastmonth' | 'thismonth' | 'ytd' | 'alltime' | 'custom';

export default function FastMovers() {
  // Calculate preset date ranges
  const getPresetRange = (preset: PresetRange) => {
    const end = new Date();
    const start = new Date();
    
    switch (preset) {
      case 'last30days':
        start.setDate(start.getDate() - 30);
        break;
      case 'lastmonth':
        start.setMonth(start.getMonth() - 1);
        start.setDate(1);
        end.setDate(0); // Last day of previous month
        break;
      case 'thismonth':
        start.setDate(1);
        break;
      case 'ytd':
        start.setMonth(0);
        start.setDate(1);
        break;
      case 'alltime':
        start.setFullYear(2020, 0, 1); // BigCommerce start date
        break;
      default:
        start.setMonth(start.getMonth() - 1);
    }
    
    return {
      start: start.toISOString().split('T')[0],
      end: end.toISOString().split('T')[0]
    };
  };

  const defaultRange = getPresetRange('lastmonth');
  const [selectedPreset, setSelectedPreset] = useState<PresetRange>('lastmonth');
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [appliedDateRange, setAppliedDateRange] = useState({
    start: defaultRange.start,
    end: defaultRange.end
  });

  // Fetch fast movers data
  const { data, isLoading, refetch } = useQuery<{
    success: boolean;
    products: FastMover[];
    totalProducts: number;
    dateRange: { start: string; end: string; days: number };
  }>({
    queryKey: ['/api/admin/fast-movers', appliedDateRange.start, appliedDateRange.end],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: appliedDateRange.start,
        endDate: appliedDateRange.end
      });
      const response = await fetch(`/api/admin/fast-movers?${params}`);
      if (!response.ok) throw new Error('Failed to fetch fast movers data');
      return response.json();
    },
    enabled: !!appliedDateRange.start && !!appliedDateRange.end
  });

  const handlePresetChange = (preset: PresetRange) => {
    setSelectedPreset(preset);
    if (preset !== 'custom') {
      const range = getPresetRange(preset);
      setStartDate(range.start);
      setEndDate(range.end);
      setAppliedDateRange(range);
    }
  };

  const handleApplyFilter = () => {
    setSelectedPreset('custom');
    setAppliedDateRange({ start: startDate, end: endDate });
  };

  const handlePrint = () => {
    window.print();
  };

  const products = data?.products || [];

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-blue-600">Fast Movers Analytics</h1>
          <p className="text-muted-foreground mt-1">
            Track top-selling products to optimize ordering and picking
          </p>
        </div>
      </div>

      {/* Filters Card - Hide on print */}
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Date Range Filter
          </CardTitle>
          <CardDescription>
            Select a date range to analyze product sales
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <Label htmlFor="preset-range">Quick Select</Label>
              <Select value={selectedPreset} onValueChange={handlePresetChange}>
                <SelectTrigger id="preset-range" className="mt-1">
                  <SelectValue placeholder="Select a preset range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last30days">Last 30 Days</SelectItem>
                  <SelectItem value="lastmonth">Last Month</SelectItem>
                  <SelectItem value="thismonth">This Month</SelectItem>
                  <SelectItem value="ytd">Year to Date</SelectItem>
                  <SelectItem value="alltime">All Time</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="start-date">Start Date</Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="end-date">End Date</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button 
                  onClick={handleApplyFilter}
                  className="flex-1"
                  data-testid="button-apply-filter"
                >
                  Apply Filter
                </Button>
                <Button 
                  onClick={handlePrint}
                  variant="outline"
                  className="flex items-center gap-2"
                  data-testid="button-print"
                >
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats - Always show */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4" />
                Total Products
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.totalProducts}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Total Units Sold
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {products.reduce((sum, p) => sum + p.quantitySold, 0).toLocaleString()}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Total Value
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${products.reduce((sum, p) => sum + p.valueSold, 0).toFixed(2)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Date Range Header for Print */}
      <div className="hidden print:block text-center mb-4">
        <h2 className="text-xl font-bold">Fast Movers Report</h2>
        <p className="text-muted-foreground">
          {appliedDateRange.start} to {appliedDateRange.end}
        </p>
      </div>

      {/* Products Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Top Products by Sales Volume
          </CardTitle>
          <CardDescription>
            Ranked by quantity sold (highest to lowest)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : products.length === 0 ? (
            <div className="text-center p-8 text-muted-foreground">
              No sales data found for the selected date range
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Rank</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Product Name</TableHead>
                    <TableHead className="text-right">Qty Sold</TableHead>
                    <TableHead className="text-right">Value Sold</TableHead>
                    <TableHead className="text-right">Rate/Month</TableHead>
                    <TableHead className="text-right">Rate/90 Days</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product, index) => (
                    <TableRow key={product.sku} data-testid={`row-product-${index}`}>
                      <TableCell className="font-medium">#{index + 1}</TableCell>
                      <TableCell className="font-mono text-sm">{product.sku}</TableCell>
                      <TableCell>{product.name}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {product.quantitySold.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        ${product.valueSold.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right text-blue-600">
                        {product.ratePerMonth.toFixed(1)} units
                      </TableCell>
                      <TableCell className="text-right text-green-600">
                        {product.ratePer90Days.toFixed(1)} units
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Print Styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .container, .container * {
            visibility: visible;
          }
          .container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .print\\:hidden {
            display: none !important;
          }
          .print\\:block {
            display: block !important;
          }
          table {
            page-break-inside: auto;
          }
          tr {
            page-break-inside: avoid;
            page-break-after: auto;
          }
          @page {
            size: A4;
            margin: 1cm;
          }
        }
      `}</style>
    </div>
  );
}
