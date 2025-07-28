import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Package, FileSpreadsheet, ArrowRight, Search, Bot, Send, Loader2, MessageSquare } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "wouter";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { LoadingDots } from "@/components/micro-interactions";

interface AIQueryResponse {
  summary: string;
  orderData: any[];
  confidence: number;
}

export default function AdminTools() {
  const { user, isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const [conversation, setConversation] = useState<Array<{
    type: 'user' | 'ai';
    content: string;
    timestamp: Date;
    orderData?: any[];
  }>>([]);
  const { toast } = useToast();

  const aiQueryMutation = useMutation({
    mutationFn: async (userQuery: string) => {
      const response = await apiRequest("POST", "/api/bigcommerce-ai/query", {
        query: userQuery
      });
      const data = await response.json();
      return data as AIQueryResponse;
    },
    onSuccess: (response) => {
      console.log('BigCommerce AI Response:', response);
      console.log('Summary:', response.summary);
      console.log('Order Data:', response.orderData);
      
      setConversation(prev => [
        ...prev,
        {
          type: 'ai',
          content: response.summary,
          timestamp: new Date(),
          orderData: response.orderData
        }
      ]);
      setQuery("");
    },
    onError: (error: any) => {
      console.error('BigCommerce AI Error:', error);
      console.error('Error details:', JSON.stringify(error, null, 2));
      
      toast({
        title: "Query Failed",
        description: error?.message || "Failed to process AI query",
        variant: "destructive"
      });
    }
  });

  const handleSubmit = () => {
    if (!query.trim()) return;
    
    // Add user message to conversation
    setConversation(prev => [
      ...prev,
      {
        type: 'user',
        content: query,
        timestamp: new Date()
      }
    ]);

    // Process AI query
    aiQueryMutation.mutate(query);
  };

  const exampleQueries = [
    "What is the status of order 465928?",
    "Show me all orders from yesterday",
    "Find orders with status 'Awaiting Shipment'",
    "Show me partial orders that need attention"
  ];

  // The admin role check is done server-side
  // Non-admin users will get 403 errors when trying to access admin endpoints
  if (!isAuthenticated) {
    window.location.href = '/';
    return null;
  }

  const adminTools = [
    {
      title: "AP Manifest Correction Fee",
      description: "Upload Australia Post weight discrepancy reports and reconcile with BigCommerce orders",
      icon: Package,
      href: "/admin/ap-manifest-correction",
      color: "text-blue-600"
    },
    {
      title: "Geat2Go Reconciliation",
      description: "Upload Geat2Go statements to reconcile payment status with BigCommerce orders",
      icon: FileSpreadsheet,
      href: "/admin/geat2go-reconciliation",
      color: "text-green-600"
    },
    {
      title: "Google Search Console 404 Redirects",
      description: "Upload 404 URLs from GSC, use AI to infer products, and generate Searchspring redirects",
      icon: Search,
      href: "/admin/gsc-redirects",
      color: "text-purple-600"
    },
    {
      title: "BigCommerce AI Query",
      description: "Ask AI-powered questions about BigCommerce orders, customers, and fulfillment status",
      icon: Bot,
      href: "#bigcommerce-ai",
      color: "text-blue-500"
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Admin Tools</h1>
          <p className="text-gray-600 mt-2">Advanced administrative features for managing orders and reconciliation</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {adminTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Card key={tool.href} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <Icon className={`h-8 w-8 ${tool.color}`} />
                    <CardTitle>{tool.title}</CardTitle>
                  </div>
                  <CardDescription className="mt-2">
                    {tool.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {tool.href.startsWith('#') ? (
                    <Button 
                      className="w-full" 
                      variant="outline"
                      onClick={() => {
                        document.getElementById('bigcommerce-ai')?.scrollIntoView({ 
                          behavior: 'smooth' 
                        });
                      }}
                    >
                      Access Tool
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  ) : (
                    <Link href={tool.href}>
                      <Button className="w-full" variant="outline">
                        Access Tool
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-8">
          <Link href="/dashboard">
            <Button variant="ghost">← Back to Dashboard</Button>
          </Link>
        </div>

        {/* BigCommerce AI Section */}
        <div id="bigcommerce-ai" className="mt-12">
          <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
            <CardHeader>
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-blue-500 rounded-lg">
                  <Bot className="h-6 w-6 text-white" />
                </div>
                <div>
                  <CardTitle className="text-xl text-blue-900">BigCommerce AI Assistant</CardTitle>
                  <CardDescription className="text-blue-700">
                    Ask questions about orders, customers, and fulfillment status
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Conversation Area */}
              <Card className="min-h-[300px]">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2 text-base">
                    <MessageSquare className="h-4 w-4" />
                    <span>AI Conversation</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 max-h-[400px] overflow-y-auto">
                  {conversation.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <Bot className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                      <p className="text-lg font-medium mb-2">Welcome to BigCommerce AI</p>
                      <p className="text-sm">Ask questions about your BigCommerce orders below</p>
                    </div>
                  ) : (
                    conversation.map((message, index) => (
                      <div
                        key={index}
                        className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-lg p-4 ${
                            message.type === 'user'
                              ? 'bg-blue-500 text-white'
                              : 'bg-gray-100 text-gray-900 border'
                          }`}
                        >
                          <div className="flex items-start space-x-2">
                            {message.type === 'ai' && (
                              <Bot className="h-5 w-5 mt-0.5 text-blue-500 flex-shrink-0" />
                            )}
                            <div className="flex-1">
                              <p className="whitespace-pre-wrap">{message.content}</p>
                              {message.orderData && message.orderData.length > 0 && (
                                <div className="mt-3 space-y-2">
                                  <p className="text-sm font-medium text-gray-600">
                                    Found {message.orderData.length} order(s):
                                  </p>
                                  <div className="space-y-1">
                                    {message.orderData.slice(0, 3).map((order: any, orderIndex: number) => (
                                      <div key={orderIndex} className="text-xs bg-white p-2 rounded border">
                                        <div className="flex items-center justify-between">
                                          <span className="font-medium">#{order.id || order.bigcommerceOrderId}</span>
                                          <Badge variant="outline" className="text-xs">
                                            {order.status}
                                          </Badge>
                                        </div>
                                        {order.customerName && (
                                          <p className="text-gray-600 mt-1">{order.customerName}</p>
                                        )}
                                      </div>
                                    ))}
                                    {message.orderData.length > 3 && (
                                      <p className="text-xs text-gray-500">
                                        ... and {message.orderData.length - 3} more orders
                                      </p>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                          <p className={`text-xs mt-2 ${
                            message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
                          }`}>
                            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                  
                  {aiQueryMutation.isPending && (
                    <div className="flex justify-start">
                      <div className="bg-gray-100 text-gray-900 border rounded-lg p-4 max-w-[80%]">
                        <div className="flex items-center space-x-2">
                          <Bot className="h-5 w-5 text-blue-500" />
                          <div>
                            <LoadingDots />
                            <p className="text-sm text-gray-600 mt-1">Analyzing your query...</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Input Area */}
              <div className="space-y-4">
                <div className="flex space-x-2">
                  <Textarea
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder="Ask about BigCommerce orders... (e.g., 'What is the status of order 465928?')"
                    className="flex-1 resize-none"
                    rows={2}
                    disabled={aiQueryMutation.isPending}
                  />
                  <Button
                    onClick={handleSubmit}
                    disabled={!query.trim() || aiQueryMutation.isPending}
                    className="bg-blue-500 hover:bg-blue-600 text-white self-end"
                  >
                    {aiQueryMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                
                {/* Example Queries */}
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Example queries:</p>
                  <div className="flex flex-wrap gap-2">
                    {exampleQueries.map((example, index) => (
                      <Button
                        key={index}
                        variant="outline"
                        size="sm"
                        onClick={() => setQuery(example)}
                        disabled={aiQueryMutation.isPending}
                        className="text-xs"
                      >
                        {example}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}