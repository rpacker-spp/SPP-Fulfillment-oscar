import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calendar, TrendingUp, Package, Clock, Target, Award, BarChart3, Users, Activity, Zap, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import MobileHeader from "@/components/mobile-header";
import { useIsMobile } from "@/hooks/use-mobile";
import type { FulfillmentLog, PickList } from "@shared/schema";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useTitle } from "@/hooks/useTitle";

interface PerformanceMetrics {
  teamOrdersScanned: number;
  bigCommerceOrdersCreated: number;
  teamItemsProcessed: number;
  teamAverageOrderTime: number;
  teamAccuracyRate: number;
  teamProductivityScore: number;
  weeklyTrend: number;
  monthlyTrend: number;
  teamStreakDays: number;
  lastActivityDate: string;
  activeMembers: number;
}

interface TimelineActivity {
  date: string;
  type: 'order';
  description: string;
  itemCount: number;
  status: 'completed' | 'partial';
}

interface HourlyAnalytics {
  hourlyData: Array<{
    hour: number;
    time: string;
    ordersCompleted: number;
    itemsProcessed: number;
    averageItemsPerOrder: number;
  }>;
  currentHour: {
    ordersPerHour: number;
    itemsPerHour: number;
    ordersTrend: number;
    itemsTrend: number;
  };
  totalPeriod: {
    totalOrders: number;
    totalItems: number;
    activeHours: number;
  };
}

interface TrendData {
  dailyData: Array<{
    date: string;
    ordersCompleted: number;
    itemsProcessed: number;
    activeUsers: number;
    accuracyRate: number;
    productivity: number;
  }>;
}

export default function Dashboard() {
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  
  useTitle("Performance Dashboard");
  
  const [timeRange, setTimeRange] = useState("7"); // days
  const [comparisonMode, setComparisonMode] = useState<"week" | "month">("week");
  const [analyticsRange, setAnalyticsRange] = useState("24"); // hours
  const [trendRange, setTrendRange] = useState("7"); // days - default to 7 days
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Fetch performance metrics
  const { data: metrics, isLoading: metricsLoading } = useQuery<PerformanceMetrics>({
    queryKey: [`/api/performance/metrics`, timeRange],
    queryFn: async () => {
      const response = await fetch(`/api/performance/metrics?days=${timeRange}`);
      if (!response.ok) {
        throw new Error('Failed to fetch metrics');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
  });

  // Fetch recent activity timeline
  const { data: timeline = [], isLoading: timelineLoading } = useQuery<TimelineActivity[]>({
    queryKey: [`/api/performance/timeline`, timeRange],
    queryFn: async () => {
      const response = await fetch(`/api/performance/timeline?days=${timeRange}`);
      if (!response.ok) {
        throw new Error('Failed to fetch timeline');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
  });

  // Fetch team leaderboard
  const { data: leaderboard = [], isLoading: leaderboardLoading } = useQuery<any[]>({
    queryKey: [`/api/performance/leaderboard`, timeRange],
    queryFn: async () => {
      const response = await fetch(`/api/performance/leaderboard?days=${timeRange}`);
      if (!response.ok) {
        throw new Error('Failed to fetch leaderboard');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
  });

  // Fetch real-time analytics data
  const { data: analytics, isLoading: analyticsLoading, refetch: refetchAnalytics } = useQuery<HourlyAnalytics>({
    queryKey: [`/api/performance/analytics`, analyticsRange],
    queryFn: async () => {
      const response = await fetch(`/api/performance/analytics?hours=${analyticsRange}`);
      if (!response.ok) {
        throw new Error('Failed to fetch analytics');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
    refetchInterval: autoRefresh ? 30000 : false, // Refresh every 30 seconds when auto-refresh is on
  });

  // Fetch trend data
  const { data: trends, isLoading: trendsLoading } = useQuery<TrendData>({
    queryKey: [`/api/performance/trends`, trendRange],
    queryFn: async () => {
      const response = await fetch(`/api/performance/trends?days=${trendRange}`);
      if (!response.ok) {
        throw new Error('Failed to fetch trends');
      }
      return response.json();
    },
    enabled: !!isAuthenticated,
  });

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, authLoading, toast]);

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

  const getPerformanceColor = (score: number) => {
    if (score >= 90) return "text-green-600";
    if (score >= 75) return "text-blue-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  const getPerformanceBadge = (score: number) => {
    if (score >= 90) return { label: "Excellent", variant: "default" as const, className: "bg-green-500 text-white" };
    if (score >= 75) return { label: "Good", variant: "secondary" as const, className: "bg-blue-500 text-white" };
    if (score >= 60) return { label: "Average", variant: "outline" as const, className: "bg-yellow-500 text-white" };
    return { label: "Needs Improvement", variant: "destructive" as const };
  };

  const formatTime = (minutes: number) => {
    if (minutes < 60) return `${minutes.toFixed(1)}m`;
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const formatTrendValue = (value: number, showSign = true) => {
    if (value === 0) return "0%";
    const sign = showSign && value > 0 ? "+" : "";
    return `${sign}${value.toFixed(1)}%`;
  };

  const getTrendColor = (value: number) => {
    if (value > 0) return "text-green-600";
    if (value < 0) return "text-red-600";
    return "text-gray-600";
  };

  const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="Team Performance Dashboard" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-bold hidden md:block">Team Performance Dashboard</h1>
            <p className="text-muted-foreground">
              Welcome back, {user?.firstName || user?.email}! Here's your team's warehouse performance summary.
            </p>
          </div>
          
          <div className="flex gap-2">
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Today</SelectItem>
                <SelectItem value="2">2d</SelectItem>
                <SelectItem value="3">3d</SelectItem>
                <SelectItem value="7">7d</SelectItem>
                <SelectItem value="14">14d</SelectItem>
                <SelectItem value="30">30d</SelectItem>
                <SelectItem value="ytd">YTD</SelectItem>
                <SelectItem value="365">12mo</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={comparisonMode} onValueChange={(value: "week" | "month") => setComparisonMode(value)}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">vs Week</SelectItem>
                <SelectItem value="month">vs Month</SelectItem>
              </SelectContent>
            </Select>
            
            <Button
              variant={autoRefresh ? "default" : "outline"}
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className="flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${autoRefresh ? 'animate-spin' : ''}`} />
              Live
            </Button>
          </div>
        </div>

        {/* Real-time Analytics Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Live Order Metrics */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Live Order Fulfillment
              </CardTitle>
              <div className="flex items-center gap-2">
                <Select value={analyticsRange} onValueChange={setAnalyticsRange}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0.5">30min</SelectItem>
                    <SelectItem value="1">1h</SelectItem>
                    <SelectItem value="2">2h</SelectItem>
                    <SelectItem value="4">4h</SelectItem>
                    <SelectItem value="6">6h</SelectItem>
                    <SelectItem value="8">8h</SelectItem>
                    <SelectItem value="10">10h</SelectItem>
                    <SelectItem value="12">12h</SelectItem>
                    <SelectItem value="24">24h</SelectItem>
                    <SelectItem value="48">48h</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="sm" onClick={() => refetchAnalytics()}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {analyticsLoading ? (
                <div className="h-64 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : analytics?.currentHour ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-3 bg-blue-50 rounded-lg">
                      <p className="text-2xl font-bold text-blue-600">{analytics.currentHour.ordersPerHour}</p>
                      <p className="text-sm text-blue-600">Orders/Hour</p>
                      <p className={`text-xs ${getTrendColor(analytics.currentHour.ordersTrend)}`}>
                        {formatTrendValue(analytics.currentHour.ordersTrend)} vs last hour
                      </p>
                    </div>
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <p className="text-2xl font-bold text-green-600">{analytics.currentHour.itemsPerHour}</p>
                      <p className="text-sm text-green-600">Items/Hour</p>
                      <p className={`text-xs ${getTrendColor(analytics.currentHour.itemsTrend)}`}>
                        {formatTrendValue(analytics.currentHour.itemsTrend)} vs last hour
                      </p>
                    </div>
                  </div>
                  
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.hourlyData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="hour" 
                          tickFormatter={(hour) => `${hour}:00`}
                        />
                        <YAxis />
                        <Tooltip 
                          labelFormatter={(hour) => `${hour}:00`}
                          formatter={(value, name) => [value, name === 'ordersCompleted' ? 'Orders' : 'Items']}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="ordersCompleted" 
                          stackId="1"
                          stroke="#3b82f6" 
                          fill="#3b82f6" 
                          fillOpacity={0.6}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="itemsProcessed" 
                          stackId="2"
                          stroke="#10b981" 
                          fill="#10b981" 
                          fillOpacity={0.4}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-gray-500">
                  No recent activity data available
                </div>
              )}
            </CardContent>
          </Card>

          {/* Performance Trends */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Performance Trends
              </CardTitle>
              <Select value={trendRange} onValueChange={setTrendRange}>
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Today</SelectItem>
                  <SelectItem value="2">2d</SelectItem>
                  <SelectItem value="3">3d</SelectItem>
                  <SelectItem value="7">7d</SelectItem>
                  <SelectItem value="14">14d</SelectItem>
                  <SelectItem value="30">30d</SelectItem>
                  <SelectItem value="ytd">YTD</SelectItem>
                  <SelectItem value="365">12mo</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {trendsLoading ? (
                <div className="h-64 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : trends?.dailyData ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends.dailyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="date" 
                        tickFormatter={(date) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      />
                      <YAxis />
                      <Tooltip 
                        labelFormatter={(date) => new Date(date).toLocaleDateString()}
                        formatter={(value, name) => {
                          const nameMap: Record<string, string> = {
                            ordersCompleted: 'Orders',
                            accuracyRate: 'Accuracy %',
                            productivity: 'Orders/Person'
                          };
                          return [value, nameMap[name] || name];
                        }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="ordersCompleted" 
                        stroke="#3b82f6" 
                        strokeWidth={2}
                        dot={{ fill: '#3b82f6', strokeWidth: 2 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="accuracyRate" 
                        stroke="#10b981" 
                        strokeWidth={2}
                        dot={{ fill: '#10b981', strokeWidth: 2 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="productivity" 
                        stroke="#f59e0b" 
                        strokeWidth={2}
                        dot={{ fill: '#f59e0b', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-gray-500">
                  No trend data available
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Orders Scanned</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics?.teamOrdersScanned || 0}</div>
              <p className="text-xs text-muted-foreground">
                {metrics?.weeklyTrend ? (
                  <span className={metrics.weeklyTrend >= 0 ? "text-green-600" : "text-red-600"}>
                    {metrics.weeklyTrend >= 0 ? "+" : ""}{metrics.weeklyTrend.toFixed(1)}% from last {comparisonMode}
                  </span>
                ) : (
                  "No comparison data"
                )}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">BC Orders Created</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics?.bigCommerceOrdersCreated || 0}</div>
              <p className="text-xs text-muted-foreground">
                New orders received
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Items Processed</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics?.teamItemsProcessed || 0}</div>
              <p className="text-xs text-muted-foreground">
                Active team members: {metrics?.activeMembers || 0}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Avg. Order Time</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {metrics?.teamAverageOrderTime ? formatTime(metrics.teamAverageOrderTime) : "--"}
              </div>
              <p className="text-xs text-muted-foreground">
                Per order completion
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Accuracy Rate</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {metrics?.teamAccuracyRate ? `${metrics.teamAccuracyRate.toFixed(1)}%` : "--"}
              </div>
              <p className="text-xs text-muted-foreground">
                Team scanning accuracy
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Performance Score & Streak */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="h-5 w-5" />
                Performance Score
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-3xl font-bold">
                    {metrics?.teamProductivityScore || 0}
                  </span>
                  <Badge 
                    {...getPerformanceBadge(metrics?.teamProductivityScore || 0)}
                  >
                    {getPerformanceBadge(metrics?.teamProductivityScore || 0).label}
                  </Badge>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div 
                    className="bg-primary h-2 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(metrics?.teamProductivityScore || 0, 100)}%` }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  Based on speed, accuracy, and consistency
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Current Streak
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="text-3xl font-bold">
                  {metrics?.teamStreakDays || 0} days
                </div>
                <p className="text-sm text-muted-foreground">
                  Team's consecutive workdays with completed orders
                </p>
                <p className="text-xs text-muted-foreground">
                  Last activity: {metrics?.lastActivityDate ? 
                    new Date(metrics.lastActivityDate).toLocaleDateString() : 
                    "No recent activity"
                  }
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity Timeline */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {timelineLoading ? (
              <div className="text-center py-8">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                <p className="text-sm text-muted-foreground">Loading activity...</p>
              </div>
            ) : timeline.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No recent activity in the selected time range.
              </div>
            ) : (
              <div className="space-y-4">
                {timeline.map((activity, index) => (
                  <div key={index} className="flex items-center gap-3 p-3 rounded-lg border">
                    <div className={`w-2 h-2 rounded-full ${
                      activity.type === 'order' ? 'bg-blue-500' : 'bg-green-500'
                    }`} />
                    <div className="flex-1">
                      <p className="font-medium">{activity.description}</p>
                      <p className="text-sm text-muted-foreground">
                        {activity.itemCount} items • {new Date(activity.date).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge variant={activity.status === 'completed' ? 'default' : 'secondary'}>
                      {activity.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Team Leaderboard */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Team Leaderboard
            </CardTitle>
          </CardHeader>
          <CardContent>
            {leaderboardLoading ? (
              <div className="text-center py-8">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                <p className="text-sm text-muted-foreground">Loading leaderboard...</p>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No team data available.
              </div>
            ) : (
              <div className="space-y-3">
                {leaderboard.map((member, index) => (
                  <div key={member.id} className="flex items-center gap-3 p-3 rounded-lg border">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                      index === 0 ? 'bg-yellow-500 text-white' :
                      index === 1 ? 'bg-gray-400 text-white' :
                      index === 2 ? 'bg-amber-600 text-white' :
                      'bg-muted text-muted-foreground'
                    }`}>
                      {index + 1}
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">
                        {member.name} {member.isCurrentUser && "(You)"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {member.ordersCompleted} orders • {member.itemsProcessed} items
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{member.score}</p>
                      <p className="text-xs text-muted-foreground">points</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}