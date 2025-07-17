import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Users,
  Eye,
  Activity,
  Target,
  BarChart3,
  LineChart,
  PieChart,
  ArrowUp,
  ArrowDown,
  Minus,
  Package,
  Clock,
  AlertCircle,
  RefreshCw,
  Download,
  Loader2
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart as RechartsLineChart,
  Line,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ComposedChart
} from "recharts";

interface PerformanceMetrics {
  revenue: {
    total: number;
    change: number;
    trend: 'up' | 'down' | 'neutral';
    periodComparison: { current: number; previous: number };
    byChannel?: {
      storefront: number;
      api: number;
      manual: number;
      other: number;
    };
    currency?: string;
  };
  orders: {
    total: number;
    change: number;
    trend: 'up' | 'down' | 'neutral';
    averageValue: number;
    conversionRate: number;
    byChannel?: {
      storefront: number;
      api: number;
      manual: number;
      other: number;
    };
  };
  customers: {
    unique: number;
    returning: number;
    newCustomers: number;
    retentionRate: number;
  };
  products: {
    totalSold: number;
    topProducts: Array<{
      id: number;
      name: string;
      quantity: number;
      revenue: number;
    }>;
  };
  hourlyDistribution: Array<{
    hour: number;
    orders: number;
    revenue: number;
  }>;
  ordersBySource: {
    server: number;
    frontend: number;
  };
  ordersByStatus: Record<string, number>;
}

interface GoogleAnalyticsMetrics {
  sessions: number;
  users: number;
  pageviews: number;
  bounceRate: number;
  avgSessionDuration: number;
  conversionRate: number;
  transactions: number;
  revenue: number;
  topPages: Array<{ page: string; views: number }>;
  topSources: Array<{ source: string; sessions: number }>;
}

interface GoogleAdsMetrics {
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  conversionValue: number;
  ctr: number;
  cpc: number;
  roas: number;
  topCampaigns: Array<{ name: string; impressions: number; clicks: number; cost: number }>;
}

interface DailyTrend {
  date: string;
  revenue: number;
  orders: number;
  sessions: number;
  conversionRate: number;
  adSpend?: number;
  roas?: number;
}

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6'];

export default function BigCommercePerformance() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState("30");
  const [channelFilter, setChannelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("exclude-default");
  const [refreshKey, setRefreshKey] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Authentication Required",
        description: "Please log in to access this page",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
    }
  }, [isAuthenticated, authLoading, toast]);

  // Auto-refresh every 5 minutes
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      setRefreshKey(prev => prev + 1);
    }, 300000); // 5 minutes
    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Fetch BigCommerce performance metrics
  const { data: metrics, isLoading: metricsLoading } = useQuery<PerformanceMetrics>({
    queryKey: [`/api/bigcommerce/performance-metrics?days=${dateRange}&channel=${channelFilter}&status=${statusFilter}`, refreshKey],
    queryOptions: {
      enabled: isAuthenticated,
      staleTime: 60000, // 1 minute
    },
  });

  // Fetch Google Analytics data
  const { data: analyticsData, isLoading: analyticsLoading } = useQuery<GoogleAnalyticsMetrics>({
    queryKey: ['/api/google/analytics-data', dateRange, refreshKey],
    queryOptions: {
      enabled: isAuthenticated,
      staleTime: 60000,
    },
  });

  // Fetch Google Ads data
  const { data: adsData, isLoading: adsLoading } = useQuery<GoogleAdsMetrics>({
    queryKey: ['/api/google/ads-data', dateRange, refreshKey],
    queryOptions: {
      enabled: isAuthenticated,
      staleTime: 60000,
    },
  });

  // Fetch daily trends
  const { data: dailyTrends, isLoading: trendsLoading } = useQuery<DailyTrend[]>({
    queryKey: ['/api/bigcommerce/daily-trends', dateRange, refreshKey],
    queryOptions: {
      enabled: isAuthenticated,
      staleTime: 60000,
    },
  });

  if (authLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const loading = metricsLoading || analyticsLoading || adsLoading || trendsLoading;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('en-AU').format(value);
  };

  const formatPercent = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return <ArrowUp className="h-4 w-4" />;
      case 'down':
        return <ArrowDown className="h-4 w-4" />;
      default:
        return <Minus className="h-4 w-4" />;
    }
  };

  const getTrendColor = (trend: 'up' | 'down' | 'neutral', isPositiveGood = true) => {
    if (trend === 'neutral') return 'text-gray-600';
    if (trend === 'up') return isPositiveGood ? 'text-green-600' : 'text-red-600';
    return isPositiveGood ? 'text-red-600' : 'text-green-600';
  };

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="BigCommerce Performance" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">BigCommerce Performance Dashboard</h1>
            <p className="text-muted-foreground">
              Comprehensive analytics and insights for your e-commerce business
            </p>
            {statusFilter === "exclude-default" && (
              <p className="text-xs text-muted-foreground mt-1">
                Note: Excludes Incomplete, Refunded, Cancelled and Manual Verification Required orders
              </p>
            )}
          </div>
          
          <div className="flex flex-wrap gap-2">
            <Select value={dateRange} onValueChange={setDateRange}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 days</SelectItem>
                <SelectItem value="14">14 days</SelectItem>
                <SelectItem value="30">30 days</SelectItem>
                <SelectItem value="60">60 days</SelectItem>
                <SelectItem value="90">90 days</SelectItem>
                <SelectItem value="ytd">YTD</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={channelFilter} onValueChange={setChannelFilter}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Channels</SelectItem>
                <SelectItem value="storefront">Storefront</SelectItem>
                <SelectItem value="api">API/External</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exclude-default">Exclude Default</SelectItem>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="awaiting-fulfillment">Awaiting Fulfillment</SelectItem>
                <SelectItem value="awaiting-shipment">Awaiting Shipment</SelectItem>
                <SelectItem value="partially-shipped">Partially Shipped</SelectItem>
                <SelectItem value="shipped">Shipped</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="awaiting-pickup">Awaiting Pickup</SelectItem>
                <SelectItem value="incomplete">Incomplete</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="manual-verification">Manual Verification</SelectItem>
              </SelectContent>
            </Select>
            
            <Button
              variant={autoRefresh ? "default" : "outline"}
              size="icon"
              onClick={() => setAutoRefresh(!autoRefresh)}
              title={autoRefresh ? "Auto-refresh enabled" : "Enable auto-refresh"}
            >
              <RefreshCw className={`h-4 w-4 ${autoRefresh ? 'animate-spin' : ''}`} />
            </Button>
            
            <Button
              variant="outline"
              size="icon"
              onClick={() => setRefreshKey(prev => prev + 1)}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </Button>
            
            <Button variant="outline" size="icon">
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Revenue Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {metrics ? `$${formatCurrency(metrics.revenue.total)} AUD` : '--'}
              </div>
              {metrics && (
                <div className={`flex items-center gap-1 text-xs ${getTrendColor(metrics.revenue.trend)}`}>
                  {getTrendIcon(metrics.revenue.trend)}
                  <span>{formatPercent(Math.abs(metrics.revenue.change))}</span>
                  <span className="text-muted-foreground">vs previous period</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Orders Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
              <ShoppingCart className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {metrics ? formatNumber(metrics.orders.total) : '--'}
              </div>
              {metrics && (
                <div className={`flex items-center gap-1 text-xs ${getTrendColor(metrics.orders.trend)}`}>
                  {getTrendIcon(metrics.orders.trend)}
                  <span>{formatPercent(Math.abs(metrics.orders.change))}</span>
                  <span className="text-muted-foreground">AOV: {formatCurrency(metrics.orders.averageValue)}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Conversion Rate Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Conversion Rate</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {analyticsData ? formatPercent(analyticsData.conversionRate) : '--'}
              </div>
              {analyticsData && (
                <div className="text-xs text-muted-foreground">
                  <span>{formatNumber(analyticsData.transactions)} transactions</span>
                  <span className="mx-1">•</span>
                  <span>{formatNumber(analyticsData.sessions)} sessions</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Site Visits Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Site Visits</CardTitle>
              <Eye className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {analyticsData ? formatNumber(analyticsData.sessions) : '--'}
              </div>
              {analyticsData && (
                <div className="text-xs text-muted-foreground">
                  <span>{formatNumber(analyticsData.users)} unique users</span>
                  <span className="mx-1">•</span>
                  <span>{formatPercent(analyticsData.bounceRate)} bounce</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Main Charts Section */}
        <Tabs defaultValue="revenue" className="space-y-4">
          <TabsList className="grid w-full grid-cols-4 lg:w-auto lg:inline-grid">
            <TabsTrigger value="revenue">Revenue</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="traffic">Traffic</TabsTrigger>
            <TabsTrigger value="marketing">Marketing</TabsTrigger>
          </TabsList>

          {/* Revenue Tab */}
          <TabsContent value="revenue" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Revenue Trends</CardTitle>
                <CardDescription>
                  Daily revenue performance and comparison
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`} />
                      <Tooltip 
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(label) => `Date: ${label}`}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.6}
                        name="Revenue"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Revenue by Hour */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Revenue by Hour</CardTitle>
                  <CardDescription>Peak sales times analysis</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics?.hourlyDistribution}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="hour" />
                        <YAxis tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`} />
                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                        <Bar dataKey="revenue" fill="#3b82f6" name="Revenue" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Revenue by Channel</CardTitle>
                  <CardDescription>Revenue breakdown by order source</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsPieChart>
                        <Pie
                          data={metrics?.revenue.byChannel ? [
                            { name: 'Storefront', value: metrics.revenue.byChannel.storefront },
                            { name: 'API/External', value: metrics.revenue.byChannel.api },
                            { name: 'Manual', value: metrics.revenue.byChannel.manual },
                            { name: 'Other', value: metrics.revenue.byChannel.other }
                          ].filter(item => item.value > 0) : []}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          fill="#8884d8"
                          dataKey="value"
                          label={(entry) => `$${formatCurrency(entry.value)}`}
                        >
                          <Cell fill="#3b82f6" />
                          <Cell fill="#10b981" />
                          <Cell fill="#f59e0b" />
                          <Cell fill="#ef4444" />
                        </Pie>
                        <Tooltip formatter={(value: number) => `$${formatCurrency(value)} AUD`} />
                        <Legend />
                      </RechartsPieChart>
                    </ResponsiveContainer>
                  </div>
                  {metrics?.revenue.byChannel && (
                    <div className="mt-4 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Storefront:</span>
                        <span className="font-medium">${formatCurrency(metrics.revenue.byChannel.storefront)} AUD</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">API/External:</span>
                        <span className="font-medium">${formatCurrency(metrics.revenue.byChannel.api)} AUD</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Manual:</span>
                        <span className="font-medium">${formatCurrency(metrics.revenue.byChannel.manual)} AUD</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Other:</span>
                        <span className="font-medium">${formatCurrency(metrics.revenue.byChannel.other)} AUD</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Orders Tab */}
          <TabsContent value="orders" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Order Volume & Conversion</CardTitle>
                <CardDescription>
                  Daily order trends and conversion rates
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis yAxisId="left" />
                      <YAxis yAxisId="right" orientation="right" />
                      <Tooltip />
                      <Legend />
                      <Bar yAxisId="left" dataKey="orders" fill="#10b981" name="Orders" />
                      <Line 
                        yAxisId="right" 
                        type="monotone" 
                        dataKey="conversionRate" 
                        stroke="#f59e0b" 
                        name="Conversion Rate (%)"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Top Products */}
            <Card>
              <CardHeader>
                <CardTitle>Top Selling Products</CardTitle>
                <CardDescription>Best performing products by revenue</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {metrics?.products.topProducts.map((product, index) => (
                    <div key={product.id} className="flex items-center gap-4">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium">
                        {index + 1}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {product.quantity} units sold
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{formatCurrency(product.revenue)}</p>
                        <Progress 
                          value={(product.revenue / (metrics.revenue.total || 1)) * 100} 
                          className="h-2 w-24"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Traffic Tab */}
          <TabsContent value="traffic" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Traffic & Engagement</CardTitle>
                <CardDescription>
                  Website visitor behavior and engagement metrics
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line 
                        type="monotone" 
                        dataKey="sessions" 
                        stroke="#3b82f6" 
                        name="Sessions"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Traffic Sources & Pages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Top Traffic Sources</CardTitle>
                  <CardDescription>Where your visitors come from</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {analyticsData?.topSources.map((source, index) => (
                      <div key={source.source} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                          />
                          <span className="text-sm">{source.source}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{formatNumber(source.sessions)}</span>
                          <Progress 
                            value={(source.sessions / (analyticsData.sessions || 1)) * 100} 
                            className="h-2 w-24"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Top Pages</CardTitle>
                  <CardDescription>Most visited pages on your site</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {analyticsData?.topPages.map((page, index) => (
                      <div key={page.page} className="flex items-center justify-between">
                        <span className="text-sm truncate flex-1">{page.page}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{formatNumber(page.views)}</span>
                          <Progress 
                            value={(page.views / (analyticsData.pageviews || 1)) * 100} 
                            className="h-2 w-24"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Marketing Tab */}
          <TabsContent value="marketing" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Google Ads Performance</CardTitle>
                <CardDescription>
                  Return on ad spend and campaign effectiveness
                </CardDescription>
              </CardHeader>
              <CardContent>
                {adsData ? (
                  <div className="space-y-6">
                    {/* Key Ad Metrics */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">Ad Spend</p>
                        <p className="text-xl font-bold">{formatCurrency(adsData.cost)}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">ROAS</p>
                        <p className="text-xl font-bold">{adsData.roas.toFixed(2)}x</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Conversions</p>
                        <p className="text-xl font-bold">{formatNumber(adsData.conversions)}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">CPC</p>
                        <p className="text-xl font-bold">{formatCurrency(adsData.cpc)}</p>
                      </div>
                    </div>

                    <Separator />

                    {/* Campaign Performance */}
                    <div>
                      <h4 className="font-medium mb-4">Top Campaigns</h4>
                      <div className="space-y-3">
                        {adsData.topCampaigns.map((campaign) => (
                          <div key={campaign.name} className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">{campaign.name}</span>
                              <Badge variant="outline">
                                {formatCurrency(campaign.cost)} spent
                              </Badge>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <span>{formatNumber(campaign.impressions)} impressions</span>
                              <span>•</span>
                              <span>{formatNumber(campaign.clicks)} clicks</span>
                              <span>•</span>
                              <span>{((campaign.clicks / campaign.impressions) * 100).toFixed(2)}% CTR</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-muted-foreground">
                      Google Ads data not available. Please connect your Google Ads account.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Customer Insights */}
        <Card>
          <CardHeader>
            <CardTitle>Customer Insights</CardTitle>
            <CardDescription>
              Customer behavior and retention metrics
            </CardDescription>
          </CardHeader>
          <CardContent>
            {metrics && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-primary">
                    {formatNumber(metrics.customers.unique)}
                  </div>
                  <p className="text-sm text-muted-foreground">Unique Customers</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-green-600">
                    {formatNumber(metrics.customers.newCustomers)}
                  </div>
                  <p className="text-sm text-muted-foreground">New Customers</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">
                    {formatNumber(metrics.customers.returning)}
                  </div>
                  <p className="text-sm text-muted-foreground">Returning Customers</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-purple-600">
                    {formatPercent(metrics.customers.retentionRate)}
                  </div>
                  <p className="text-sm text-muted-foreground">Retention Rate</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}