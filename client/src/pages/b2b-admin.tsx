import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Building2,
  AlertCircle,
  DollarSign,
  Send,
  Plus,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  CreditCard
} from "lucide-react";
import MobileHeader from "@/components/mobile-header";
import { useTitle } from "@/hooks/useTitle";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import PaymentModal from "@/components/B2BAdmin/PaymentModal";
import ResendInvoiceModal from "@/components/B2BAdmin/ResendInvoiceModal";

interface Invoice {
  invoice_id: number;
  invoiceNumber: string;
  orderNumber: string;
  dueDate: string | null;
  invoiceDate: string | null;
  originalBalance: { value: number; code: string };
  openBalance: { value: number; code: string };
  currency: string;
  customerId: string;
  customerName: string;
  status: number;
}

interface CompanyGroup {
  company_name: string;
  company_id: string;
  invoices: Invoice[];
}

interface VolumeData {
  current30d: number;
  previous30d: number;
  percentChange: number;
  chartData: { date: string; value: number }[];
}

const PERIOD_OPTIONS = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
  { label: "Last 6 months", days: 180 },
  { label: "Last 12 months", days: 365 },
  { label: "All time", days: 0 },
];

export default function B2BAdmin() {
  useTitle("B2B Admin Dashboard");
  const { toast } = useToast();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedInvoices, setSelectedInvoices] = useState<Set<number>>(new Set());
  const [companyPeriodDays, setCompanyPeriodDays] = useState(30);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [resendModalOpen, setResendModalOpen] = useState(false);
  const [preloadedInvoices, setPreloadedInvoices] = useState<Invoice[]>([]);

  const { data: companyGroups = [], isLoading, isError, refetch } = useQuery<CompanyGroup[]>({
    queryKey: ["/api/b2b-admin/invoices/outstanding"],
  });

  const { data: volumeData } = useQuery<VolumeData>({
    queryKey: ["/api/b2b-admin/volume"],
  });

  const num = (v: any): number => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? 0));
    return isNaN(n) ? 0 : n;
  };

  const isOverdue = (dateStr: string | null | undefined): boolean => {
    if (!dateStr) return false;
    return new Date(dateStr) < new Date();
  };

  const allInvoices = useMemo(() => {
    return companyGroups.flatMap(group => group.invoices);
  }, [companyGroups]);

  const sortedCompanyGroups = useMemo(() => {
    return [...companyGroups].sort((a, b) => {
      const aTotal = a.invoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
      const bTotal = b.invoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
      return bTotal - aTotal;
    });
  }, [companyGroups]);

  const stats = useMemo(() => {
    const openValue = allInvoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
    const overdueInvoices = allInvoices.filter(inv => isOverdue(inv.dueDate));
    const overdueValue = overdueInvoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
    return { openValue, overdueValue, overdueCount: overdueInvoices.length, totalCount: allInvoices.length };
  }, [allInvoices]);

  const selectedCompany = useMemo(() => {
    return companyGroups.find(g => g.company_id === selectedCompanyId) || null;
  }, [companyGroups, selectedCompanyId]);

  const topCompanies = useMemo(() => {
    const cutoffDate = companyPeriodDays === 0
      ? null
      : new Date(Date.now() - companyPeriodDays * 24 * 60 * 60 * 1000);

    return companyGroups
      .map(group => {
        const filtered = cutoffDate
          ? group.invoices.filter(inv => inv.invoiceDate && new Date(inv.invoiceDate) >= cutoffDate)
          : group.invoices;
        return {
          name: group.company_name,
          count: filtered.length,
          total: filtered.reduce((sum, inv) => sum + num(inv.originalBalance.value), 0),
        };
      })
      .filter(c => c.count > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [companyGroups, companyPeriodDays]);

  const chartData = volumeData?.chartData || [];

  const toggleInvoice = (id: number) => {
    const newSet = new Set(selectedInvoices);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedInvoices(newSet);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="B2B Admin" showBackButton />
        <div className="container mx-auto p-4 space-y-6">
          <div className="flex items-center gap-3 py-4">
            <RefreshCw className="h-5 w-5 animate-spin text-primary" />
            <span className="text-muted-foreground">Loading B2B invoices...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <Skeleton className="lg:col-span-1 h-[600px]" />
            <Skeleton className="lg:col-span-3 h-[600px]" />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="B2B Admin" showBackButton />
        <div className="container mx-auto p-4 pt-8 max-w-2xl">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Could not load B2B invoices</AlertTitle>
            <AlertDescription className="mt-2 space-y-3">
              <p>There was a problem connecting to the B2B Edition API. This is usually caused by an invalid or missing API token.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="mt-2 border-red-300 text-red-700 hover:bg-red-50"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  const volumeGrowth = volumeData?.percentChange ?? 0;
  const isGrowthPositive = volumeGrowth >= 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      <MobileHeader title="B2B Admin" showBackButton />

      <div className="container mx-auto p-4 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">B2B Admin Dashboard</h1>
            <p className="text-muted-foreground">Manage B2B invoices and company accounts</p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Open Orders Value</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${stats.openValue.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">{stats.totalCount} outstanding invoices</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Overdue Orders Value</CardTitle>
              <AlertCircle className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">${stats.overdueValue.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">{stats.overdueCount} overdue invoices</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total B2B Volume (30d)</CardTitle>
              {isGrowthPositive
                ? <TrendingUp className="h-4 w-4 text-green-500" />
                : <TrendingDown className="h-4 w-4 text-destructive" />
              }
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-2">
                <div className="text-2xl font-bold">
                  ${volumeData ? Math.round(volumeData.current30d).toLocaleString() : "—"}
                </div>
                {volumeData && (
                  <Badge
                    variant={isGrowthPositive ? "default" : "destructive"}
                    className={`mb-0.5 text-xs ${isGrowthPositive ? "bg-green-100 text-green-700 hover:bg-green-100" : ""}`}
                  >
                    {isGrowthPositive ? "▲" : "▼"} {Math.abs(volumeGrowth)}%
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {volumeData
                  ? `vs $${Math.round(volumeData.previous30d).toLocaleString()} prev. 30 days`
                  : "Loading..."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content: Company Sidebar + Invoice Table */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Company List Sidebar — sorted by outstanding value desc */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-lg">Companies</CardTitle>
              <CardDescription>Sorted by outstanding value</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y max-h-[600px] overflow-y-auto">
                {sortedCompanyGroups.map(group => {
                  const groupTotal = group.invoices.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
                  return (
                    <div
                      key={group.company_id}
                      className={`p-4 cursor-pointer hover:bg-accent transition-colors ${
                        selectedCompanyId === group.company_id ? "bg-accent border-r-4 border-primary" : ""
                      }`}
                      onClick={() => {
                        setSelectedCompanyId(group.company_id);
                        setSelectedInvoices(new Set());
                      }}
                    >
                      <div className="font-medium truncate text-sm">{group.company_name}</div>
                      <div className="flex justify-between text-xs text-muted-foreground mt-1">
                        <span>{group.invoices.length} inv.</span>
                        <span className="font-semibold text-foreground">
                          ${groupTotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Invoice Table */}
          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{selectedCompany?.company_name || "Select a Company"}</CardTitle>
                <CardDescription>
                  {selectedCompany
                    ? `${selectedCompany.invoices.length} outstanding invoice${selectedCompany.invoices.length !== 1 ? "s" : ""} · $${selectedCompany.invoices.reduce((s, i) => s + num(i.openBalance.value), 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} outstanding`
                    : "Choose a company from the panel on the left"}
                  </CardDescription>
              </div>
              {selectedCompany && (
                <Button
                  size="sm"
                  onClick={() => {
                    setPreloadedInvoices(selectedCompany.invoices);
                    setPaymentModalOpen(true);
                  }}
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  Record Payment
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              {!selectedCompany ? (
                <div className="flex flex-col items-center justify-center h-[380px] text-muted-foreground gap-4 px-6">
                  <Building2 className="h-14 w-14 opacity-15" />
                  <div className="text-center space-y-1">
                    <p className="font-semibold text-foreground text-base">Select a company</p>
                    <p className="text-sm">
                      Choose a company from the panel on the left to view their outstanding invoices and record payments.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[40px]"></TableHead>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Order #</TableHead>
                        <TableHead>Invoice Date</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Outstanding</TableHead>
                        <TableHead className="w-[40px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedCompany.invoices.map(inv => (
                        <TableRow
                          key={inv.invoice_id}
                          className={isOverdue(inv.dueDate) ? "bg-destructive/5" : ""}
                        >
                          <TableCell>
                            <Checkbox
                              checked={selectedInvoices.has(inv.invoice_id)}
                              onCheckedChange={() => toggleInvoice(inv.invoice_id)}
                            />
                          </TableCell>
                          <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                          <TableCell>{inv.orderNumber}</TableCell>
                          <TableCell>
                            {inv.invoiceDate ? format(new Date(inv.invoiceDate), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span>{inv.dueDate ? format(new Date(inv.dueDate), "dd/MM/yyyy") : "—"}</span>
                              {isOverdue(inv.dueDate) && (
                                <Badge variant="destructive" className="w-fit mt-1 text-[10px] h-4">OVERDUE</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">${num(inv.originalBalance.value).toFixed(2)}</TableCell>
                          <TableCell className="text-right font-semibold">
                            ${num(inv.openBalance.value).toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              title="Record payment for this invoice"
                              onClick={() => {
                                setPreloadedInvoices([inv]);
                                setPaymentModalOpen(true);
                              }}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {selectedCompany.invoices.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                            No outstanding invoices for this company.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bottom Section: Chart + Top Companies */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>B2B Sales Volume (30 Days)</CardTitle>
              <CardDescription>All invoices including paid — sourced from B2B Edition</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      interval={6}
                    />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                    <Tooltip
                      formatter={(value: number) => [`$${value.toLocaleString()}`, "Revenue"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorValue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Top B2B Companies</CardTitle>
                <CardDescription>By invoice volume in selected period</CardDescription>
              </div>
              <Select
                value={String(companyPeriodDays)}
                onValueChange={v => setCompanyPeriodDays(Number(v))}
              >
                <SelectTrigger className="w-[150px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIOD_OPTIONS.map(opt => (
                    <SelectItem key={opt.days} value={String(opt.days)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="p-0">
              {topCompanies.length === 0 ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  No invoices found in this period.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Company</TableHead>
                      <TableHead className="text-center">Invoices</TableHead>
                      <TableHead className="text-right">Total Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCompanies.map((company, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium text-sm">{company.name}</TableCell>
                        <TableCell className="text-center">{company.count}</TableCell>
                        <TableCell className="text-right font-semibold">
                          ${company.total.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedInvoices.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-2xl bg-primary text-primary-foreground shadow-2xl rounded-full px-6 py-3 flex items-center justify-between animate-in slide-in-from-bottom-4 z-50">
          <div className="flex items-center gap-4">
            <Badge variant="secondary" className="rounded-full">
              {selectedInvoices.size} Selected
            </Badge>
            <div className="text-sm font-medium">
              Total: $
              {allInvoices
                .filter(inv => selectedInvoices.has(inv.invoice_id))
                .reduce((sum, inv) => sum + num(inv.openBalance.value), 0)
                .toFixed(2)}
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full"
              onClick={() => {
                const selected = allInvoices.filter(inv => selectedInvoices.has(inv.invoice_id));
                setPreloadedInvoices(selected);
                setResendModalOpen(true);
              }}
            >
              <Send className="w-4 h-4 mr-2" />
              Resend
            </Button>
            <Button
              variant="default"
              size="sm"
              className="rounded-full bg-white text-primary hover:bg-gray-100"
              onClick={() => {
                const selected = allInvoices.filter(inv => selectedInvoices.has(inv.invoice_id));
                setPreloadedInvoices(selected);
                setPaymentModalOpen(true);
              }}
            >
              <CreditCard className="w-4 h-4 mr-2" />
              Record Payment
            </Button>
          </div>
        </div>
      )}

      {/* Modals */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedInvoices(new Set());
        }}
        preloadedInvoices={preloadedInvoices}
        allOutstandingInvoices={allInvoices}
      />

      <ResendInvoiceModal
        isOpen={resendModalOpen}
        onClose={() => {
          setResendModalOpen(false);
          setSelectedInvoices(new Set());
        }}
        invoiceIds={preloadedInvoices.map(inv => inv.invoice_id)}
        invoiceNumbers={preloadedInvoices.map(inv => inv.invoiceNumber)}
      />
    </div>
  );
}
