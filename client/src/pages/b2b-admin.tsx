import { useState, useMemo, useEffect, useCallback } from "react";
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
import { Input } from "@/components/ui/input";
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
  CreditCard,
  CheckCircle2,
  X,
  Search,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Loader2,
  ExternalLink
} from "lucide-react";
import { useTitle } from "@/hooks/useTitle";
import { useToast } from "@/hooks/use-toast";
import { format, formatDistanceToNow } from "date-fns";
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
  bcOrderStatus?: string | null;
  customerEmail?: string | null;
}

interface AllInvoice {
  invoice_id: number;
  invoiceNumber: string;
  orderNumber: string;
  companyId: string;
  companyName: string;
  status: number;
  dueDate: string | null;
  invoiceDate: string | null;
  originalBalance: { value: number; code: string };
  openBalance: { value: number; code: string };
  currency: string;
  customerId: string;
  customerName: string;
  bcOrderStatus?: string | null;
}

interface CompanyGroup {
  company_name: string;
  company_id: string;
  invoices: Invoice[];
}

const PERIOD_OPTIONS = [
  { label: "Last 30 Days", days: 30 },
  { label: "Last 60 Days", days: 60 },
  { label: "Last 90 Days", days: 90 },
  { label: "Last 365 Days", days: 365 },
  { label: "All Time", days: 0 },
];

const STATUS_FILTER_OPTIONS = [
  { label: "All Statuses", value: "all" },
  { label: "Outstanding", value: "outstanding" },
  { label: "Overdue", value: "overdue" },
  { label: "Paid", value: "paid" },
];

const num = (v: any) => parseFloat(String(v ?? 0)) || 0;
const isOverdue = (dueDate: string | null) => !!dueDate && new Date(dueDate) < new Date();

export default function B2BAdmin() {
  useTitle("B2B Admin Dashboard");
  const { toast } = useToast();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedInvoices, setSelectedInvoices] = useState<Set<number>>(new Set());
  const [companyPeriodDays, setCompanyPeriodDays] = useState(30);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [resendModalOpen, setResendModalOpen] = useState(false);
  const [preloadedInvoices, setPreloadedInvoices] = useState<Invoice[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatusFilter, setSearchStatusFilter] = useState("all");

  const [sortColumn, setSortColumn] = useState<string>("dueDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [liveStatusMap, setLiveStatusMap] = useState<Record<string, string | null>>({});
  const [liveStatusLoading, setLiveStatusLoading] = useState(false);
  const [liveStatusLastFetched, setLiveStatusLastFetched] = useState<Date | null>(null);

  const handleSort = (col: string) => {
    if (col === sortColumn) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(col);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ col }: { col: string }) => {
    if (col !== sortColumn) return <ChevronsUpDown className="inline ml-1 h-3 w-3 text-muted-foreground/50" />;
    return sortDir === "asc"
      ? <ChevronUp className="inline ml-1 h-3 w-3" />
      : <ChevronDown className="inline ml-1 h-3 w-3" />;
  };

  const { data: companyGroups = [], isLoading, isError, refetch } = useQuery<CompanyGroup[]>({
    queryKey: ["/api/b2b-admin/invoices/outstanding"],
  });
  const { data: allStatusInvoices = [] } = useQuery<AllInvoice[]>({
    queryKey: ["/api/b2b-admin/invoices/all"],
  });
  const { data: volumeData } = useQuery<{ current30d: number; previous30d: number; percentChange: number; chartData: { date: string; value: number }[] }>({
    queryKey: ["/api/b2b-admin/volume"],
  });
  const { data: b2bConfig } = useQuery<{ storeAdminUrl: string | null }>({
    queryKey: ["/api/b2b-admin/config"],
  });

  const storeAdminUrl = b2bConfig?.storeAdminUrl ?? null;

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
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const paidLast30 = allStatusInvoices.filter(inv =>
      inv.status === 2 && inv.invoiceDate && new Date(inv.invoiceDate) >= thirtyDaysAgo
    );
    const paidLast30Value = paidLast30.reduce((sum, inv) => sum + num(inv.originalBalance.value), 0);
    return {
      openValue,
      overdueValue,
      overdueCount: overdueInvoices.length,
      totalCount: allInvoices.length,
      paidLast30Value,
      paidLast30Count: paidLast30.length
    };
  }, [allInvoices, allStatusInvoices]);

  const selectedCompany = useMemo(() => {
    return companyGroups.find(g => g.company_id === selectedCompanyId) || null;
  }, [companyGroups, selectedCompanyId]);

  const doFetchLiveStatuses = useCallback((company: typeof selectedCompany) => {
    if (!company) {
      setLiveStatusMap({});
      return;
    }
    const orderNumbers = company.invoices.map(inv => inv.orderNumber).filter(Boolean);
    if (orderNumbers.length === 0) return;

    setLiveStatusMap({});
    setLiveStatusLoading(true);
    fetch(`/api/b2b-admin/live-order-statuses?orderNumbers=${orderNumbers.join(",")}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(data => {
        setLiveStatusMap(data);
        setLiveStatusLastFetched(new Date());
      })
      .catch(err => console.error("[B2B Admin] Live status fetch failed:", err))
      .finally(() => setLiveStatusLoading(false));
  }, []);

  useEffect(() => {
    doFetchLiveStatuses(selectedCompany);
  }, [selectedCompanyId]);

  const refreshLiveStatuses = () => {
    doFetchLiveStatuses(selectedCompany);
  };

  const sortedInvoices = useMemo(() => {
    if (!selectedCompany) return [];
    const invoices = [...selectedCompany.invoices];

    const dateVal = (s: string | null) => s ? new Date(s).getTime() : null;

    invoices.sort((a, b) => {
      let aVal: any;
      let bVal: any;

      switch (sortColumn) {
        case "orderNumber":
          aVal = a.orderNumber;
          bVal = b.orderNumber;
          break;
        case "invoiceDate":
          aVal = dateVal(a.invoiceDate);
          bVal = dateVal(b.invoiceDate);
          break;
        case "dueDate":
          aVal = dateVal(a.dueDate);
          bVal = dateVal(b.dueDate);
          break;
        case "total":
          aVal = num(a.originalBalance.value);
          bVal = num(b.originalBalance.value);
          break;
        case "outstanding":
          aVal = num(a.openBalance.value);
          bVal = num(b.openBalance.value);
          break;
        default:
          return 0;
      }

      if (aVal === null && bVal === null) return 0;
      if (aVal === null) return 1;
      if (bVal === null) return -1;

      if (typeof aVal === "string") {
        return sortDir === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    });

    return invoices;
  }, [selectedCompany, sortColumn, sortDir]);

  const topCompanies = useMemo(() => {
    const cutoffDate = companyPeriodDays === 0
      ? null
      : new Date(Date.now() - companyPeriodDays * 24 * 60 * 60 * 1000);

    const groupMap: Record<string, { name: string; count: number; total: number }> = {};
    for (const inv of allStatusInvoices) {
      if (cutoffDate && inv.invoiceDate && new Date(inv.invoiceDate) < cutoffDate) continue;
      if (!groupMap[inv.companyName]) {
        groupMap[inv.companyName] = { name: inv.companyName, count: 0, total: 0 };
      }
      groupMap[inv.companyName].count++;
      groupMap[inv.companyName].total += num(inv.originalBalance.value);
    }

    return Object.values(groupMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [allStatusInvoices, companyPeriodDays]);

  const chartData = volumeData?.chartData || [];

  const toggleInvoice = (id: number) => {
    const newSet = new Set(selectedInvoices);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedInvoices(newSet);
  };

  const getInvoiceStatusLabel = (inv: AllInvoice | Invoice) => {
    if (inv.status === 2) return "paid";
    if (isOverdue((inv as any).dueDate)) return "overdue";
    return "outstanding";
  };

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const hasFilter = query.length > 0 || searchStatusFilter !== "all";
    if (!hasFilter) return null;

    return allStatusInvoices.filter(inv => {
      const matchesQuery = query === "" || (
        inv.orderNumber.toLowerCase().includes(query) ||
        inv.companyName.toLowerCase().includes(query) ||
        inv.invoiceNumber.toLowerCase().includes(query)
      );
      const statusLabel = getInvoiceStatusLabel(inv);
      const matchesStatus = searchStatusFilter === "all" || statusLabel === searchStatusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [allStatusInvoices, searchQuery, searchStatusFilter]);

  // Helper: render an order number, optionally linked to BC admin
  const OrderLink = ({ orderNumber }: { orderNumber: string }) => {
    if (storeAdminUrl) {
      return (
        <a
          href={`${storeAdminUrl}/${orderNumber}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 underline font-semibold"
        >
          {orderNumber}
          <ExternalLink className="h-3 w-3 flex-shrink-0" />
        </a>
      );
    }
    return <span className="font-semibold">{orderNumber}</span>;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="border-b bg-background px-6 py-4">
          <h1 className="text-2xl font-bold">B2B Admin</h1>
          <p className="text-sm text-muted-foreground">Manage B2B invoices and company accounts</p>
        </div>
        <div className="container mx-auto p-4 space-y-6">
          <div className="flex items-center gap-3 py-4">
            <RefreshCw className="h-5 w-5 animate-spin text-primary" />
            <span className="text-muted-foreground">Loading B2B invoices...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 w-full" />)}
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
        <div className="border-b bg-background px-6 py-4">
          <h1 className="text-2xl font-bold">B2B Admin</h1>
          <p className="text-sm text-muted-foreground">Manage B2B invoices and company accounts</p>
        </div>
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
      {/* Plain page header — no hamburger, no home button */}
      <div className="border-b bg-background px-6 py-4">
        <h1 className="text-2xl font-bold">B2B Admin</h1>
        <p className="text-sm text-muted-foreground">Manage B2B invoices, payments and company accounts</p>
      </div>

      <div className="container mx-auto p-4 space-y-6">

        {/* 4-column Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Outstanding Value</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${stats.openValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
              <p className="text-xs text-muted-foreground">{stats.totalCount} open invoice{stats.totalCount !== 1 ? "s" : ""}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Overdue Value</CardTitle>
              <AlertCircle className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">${stats.overdueValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
              <p className="text-xs text-muted-foreground">{stats.overdueCount} overdue invoice{stats.overdueCount !== 1 ? "s" : ""}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total B2B Volume (30d)</CardTitle>
              {isGrowthPositive
                ? <TrendingUp className="h-4 w-4 text-green-500" />
                : <TrendingDown className="h-4 w-4 text-destructive" />}
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${(volumeData?.current30d ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
              <p className={`text-xs ${isGrowthPositive ? "text-green-600" : "text-destructive"}`}>
                {isGrowthPositive ? "+" : ""}{volumeGrowth}% vs previous 30d
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Paid (Last 30d)</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">${stats.paidLast30Value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
              <p className="text-xs text-muted-foreground">{stats.paidLast30Count} invoice{stats.paidLast30Count !== 1 ? "s" : ""} paid</p>
            </CardContent>
          </Card>
        </div>

        {/* Global Search */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Search All Invoices</CardTitle>
            <CardDescription>Search across all B2B invoices by order number, company, or invoice number</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search by Order # or company name…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>
              <Select value={searchStatusFilter} onValueChange={setSearchStatusFilter}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTER_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(searchQuery || searchStatusFilter !== "all") && (
                <Button variant="ghost" size="icon" onClick={() => { setSearchQuery(""); setSearchStatusFilter("all"); }}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>

            {searchResults === null ? (
              <p className="text-sm text-muted-foreground py-2">Type a search term or choose a status filter to see results.</p>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2">No invoices match your search.</p>
            ) : (
              <div className="overflow-x-auto border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="font-semibold">Order #</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>
                        <span title="Status sourced from local DB cache — select the company to see live status">
                          Shipping Status
                        </span>
                      </TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Outstanding</TableHead>
                      <TableHead className="w-[80px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {searchResults.map(inv => {
                      const statusLabel = getInvoiceStatusLabel(inv);
                      return (
                        <TableRow key={inv.invoice_id}>
                          <TableCell className="font-semibold">
                            <OrderLink orderNumber={inv.orderNumber} />
                          </TableCell>
                          <TableCell className="text-sm">{inv.companyName}</TableCell>
                          <TableCell>
                            {statusLabel === "paid" && (
                              <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border-green-200">Paid</Badge>
                            )}
                            {statusLabel === "overdue" && (
                              <Badge variant="destructive">Overdue</Badge>
                            )}
                            {statusLabel === "outstanding" && (
                              <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200">Outstanding</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <span
                              className="text-xs text-muted-foreground"
                              title="Sourced from local DB cache — select the company to see live status"
                            >
                              {inv.bcOrderStatus ?? "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm">
                            {inv.invoiceDate ? format(new Date(inv.invoiceDate), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {inv.status === 2 ? "—" : `$${num(inv.openBalance.value).toFixed(2)}`}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              {inv.status !== 2 && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0"
                                  title="Record payment"
                                  onClick={() => {
                                    const asInvoice: Invoice = {
                                      invoice_id: inv.invoice_id,
                                      invoiceNumber: inv.invoiceNumber,
                                      orderNumber: inv.orderNumber,
                                      dueDate: inv.dueDate,
                                      invoiceDate: inv.invoiceDate,
                                      originalBalance: inv.originalBalance,
                                      openBalance: inv.openBalance,
                                      currency: inv.currency,
                                      customerId: inv.customerId,
                                      customerName: inv.customerName,
                                      status: inv.status,
                                      bcOrderStatus: inv.bcOrderStatus
                                    };
                                    setPreloadedInvoices([asInvoice]);
                                    setPaymentModalOpen(true);
                                  }}
                                >
                                  <Plus className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                title="Resend invoice email"
                                onClick={() => {
                                  const asInvoice: Invoice = {
                                    invoice_id: inv.invoice_id,
                                    invoiceNumber: inv.invoiceNumber,
                                    orderNumber: inv.orderNumber,
                                    dueDate: inv.dueDate,
                                    invoiceDate: inv.invoiceDate,
                                    originalBalance: inv.originalBalance,
                                    openBalance: inv.openBalance,
                                    currency: inv.currency,
                                    customerId: inv.customerId,
                                    customerName: inv.customerName,
                                    status: inv.status,
                                    bcOrderStatus: inv.bcOrderStatus
                                  };
                                  setPreloadedInvoices([asInvoice]);
                                  setResendModalOpen(true);
                                }}
                              >
                                <Send className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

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
                  const overdueInvs = group.invoices.filter(inv => isOverdue(inv.dueDate));
                  const overdueAmt = overdueInvs.reduce((sum, inv) => sum + num(inv.openBalance.value), 0);
                  const hasOverdue = overdueInvs.length > 0;
                  return (
                    <div
                      key={group.company_id}
                      className={`p-3 cursor-pointer hover:bg-accent transition-colors ${
                        selectedCompanyId === group.company_id ? "bg-accent border-r-4 border-primary" : ""
                      }`}
                      onClick={() => {
                        setSelectedCompanyId(group.company_id);
                        setSelectedInvoices(new Set());
                        setSortColumn("dueDate");
                        setSortDir("asc");
                      }}
                    >
                      <div className={`font-medium truncate text-sm ${hasOverdue ? "text-destructive" : ""}`}>
                        {group.company_name}
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground mt-0.5">
                        <span>{group.invoices.length} inv.</span>
                        <span className="font-semibold text-foreground">
                          ${groupTotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </span>
                      </div>
                      {hasOverdue && (
                        <div className="flex justify-end mt-0.5">
                          <span className="text-xs text-destructive font-medium">
                            ${overdueAmt.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} overdue
                          </span>
                        </div>
                      )}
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
                        <TableHead
                          className="cursor-pointer select-none font-semibold hover:text-foreground"
                          onClick={() => handleSort("orderNumber")}
                        >Order # <SortIcon col="orderNumber" /></TableHead>
                        <TableHead
                          className="cursor-pointer select-none hover:text-foreground"
                          onClick={() => handleSort("invoiceDate")}
                        >Invoice Date <SortIcon col="invoiceDate" /></TableHead>
                        <TableHead
                          className="cursor-pointer select-none hover:text-foreground"
                          onClick={() => handleSort("dueDate")}
                        >Due Date <SortIcon col="dueDate" /></TableHead>
                        <TableHead>
                          <div className="flex items-center gap-1.5">
                            <span>Shipping Status</span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                              title="Refresh live shipping statuses from BigCommerce"
                              disabled={liveStatusLoading}
                              onClick={refreshLiveStatuses}
                            >
                              <RefreshCw className={`h-3 w-3 ${liveStatusLoading ? "animate-spin" : ""}`} />
                            </Button>
                          </div>
                          {liveStatusLastFetched && !liveStatusLoading && (
                            <div className="text-[10px] text-muted-foreground font-normal mt-0.5">
                              Live · {formatDistanceToNow(liveStatusLastFetched, { addSuffix: true })}
                            </div>
                          )}
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-right hover:text-foreground"
                          onClick={() => handleSort("total")}
                        >Total <SortIcon col="total" /></TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-right hover:text-foreground"
                          onClick={() => handleSort("outstanding")}
                        >Outstanding <SortIcon col="outstanding" /></TableHead>
                        <TableHead className="w-[70px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedInvoices.map(inv => (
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
                          <TableCell>
                            <OrderLink orderNumber={inv.orderNumber} />
                          </TableCell>
                          <TableCell className="text-sm">
                            {inv.invoiceDate ? format(new Date(inv.invoiceDate), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm">{inv.dueDate ? format(new Date(inv.dueDate), "dd/MM/yyyy") : "—"}</span>
                              {isOverdue(inv.dueDate) && (
                                <Badge variant="destructive" className="w-fit mt-1 text-[10px] h-4">OVERDUE</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {liveStatusLoading ? (
                              <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {Object.hasOwn(liveStatusMap, inv.orderNumber)
                                  ? (liveStatusMap[inv.orderNumber] || "—")
                                  : (inv.bcOrderStatus || "—")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-sm">${num(inv.originalBalance.value).toFixed(2)}</TableCell>
                          <TableCell className="text-right font-semibold">
                            ${num(inv.openBalance.value).toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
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
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                title="Resend invoice email"
                                onClick={() => {
                                  setPreloadedInvoices([inv]);
                                  setResendModalOpen(true);
                                }}
                              >
                                <Send className="h-4 w-4" />
                              </Button>
                            </div>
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
                <CardDescription>By invoice volume in selected period (all statuses)</CardDescription>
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

      {/* Sticky Bulk Action Bar — requires 2+ selected invoices */}
      {selectedInvoices.size >= 2 && (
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
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full text-primary-foreground hover:bg-primary/80"
              onClick={() => setSelectedInvoices(new Set())}
            >
              <X className="w-4 h-4" />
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
        orderNumbers={preloadedInvoices.map(inv => inv.orderNumber)}
        invoiceDetails={preloadedInvoices.map(inv => ({
          orderNumber: inv.orderNumber,
          invoiceDate: inv.invoiceDate,
          dueDate: inv.dueDate,
          amount: inv.openBalance.value
        }))}
        defaultEmail={preloadedInvoices[0]?.customerEmail || ""}
        customerName={preloadedInvoices[0]?.customerName}
      />
    </div>
  );
}
