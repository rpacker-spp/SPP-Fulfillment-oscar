import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { LoadingDots } from "@/components/micro-interactions";
import { Bot, MessageSquare, Download, Copy, Home, Sparkles } from "lucide-react";
import { Link } from "wouter";

interface AIQueryResponse {
  summary: string;
  orderData: any[];
  confidence: number;
}

interface ConversationMessage {
  type: 'user' | 'ai';
  content: string;
  timestamp: Date;
  orderData?: any[];
}

export default function BigCommerceAI() {
  const { user, isAuthenticated } = useAuth();
  const [query, setQuery] = useState("");
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);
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

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const exportConversation = () => {
    const exportData = conversation.map(msg => ({
      type: msg.type,
      content: msg.content,
      timestamp: msg.timestamp.toISOString(),
      orderCount: msg.orderData?.length || 0
    }));

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { 
      type: 'application/json' 
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bigcommerce-ai-conversation-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast({
      title: "Conversation Exported",
      description: "AI conversation saved as JSON file",
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast({
        title: "Copied to Clipboard",
        description: "Response copied successfully",
      });
    });
  };

  const exampleQueries = [
    "What is the status of order 414083?",
    "How do I update shipping rates in BigCommerce?",
    "When was order 465928 shipped?",
    "What's our store's return policy?",
    "Show me orders from yesterday",
    "How can I set up automatic order notifications?",
    "What payment methods do we accept?",
    "How do I create a customer group discount?",
    "Show me incomplete orders that need attention",
    "What are our best selling products this month?"
  ];

  if (!isAuthenticated) {
    window.location.href = '/';
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link href="/">
              <Button variant="outline" size="sm">
                <Home className="h-4 w-4 mr-2" />
                Home
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900 flex items-center">
                <Bot className="h-8 w-8 mr-3 text-blue-500" />
                BigCommerce AI Assistant
              </h1>
              <p className="text-gray-600">Ask questions about orders, customers, and fulfillment status</p>
            </div>
          </div>
          
          {conversation.length > 0 && (
            <Button onClick={exportConversation} variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Export Conversation
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Chat Area */}
          <div className="lg:col-span-2">
            <Card className="h-[600px] flex flex-col">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <MessageSquare className="h-5 w-5" />
                  <span>AI Conversation</span>
                  {aiQueryMutation.isPending && (
                    <Badge variant="secondary" className="ml-2">
                      <Sparkles className="h-3 w-3 mr-1" />
                      Processing...
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              
              <CardContent className="flex-1 flex flex-col">
                {/* Conversation Area */}
                <div className="flex-1 space-y-4 overflow-y-auto max-h-[400px] mb-4">
                  {conversation.length === 0 ? (
                    <div className="text-center py-12 text-gray-500">
                      <Bot className="h-16 w-16 mx-auto mb-4 text-gray-300" />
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
                          className={`max-w-[85%] rounded-lg p-4 ${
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
                            {message.type === 'ai' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => copyToClipboard(message.content)}
                                className="opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                          <div className="flex items-center justify-between mt-2">
                            <p className={`text-xs ${
                              message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
                            }`}>
                              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                            {message.type === 'ai' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => copyToClipboard(message.content)}
                                className="opacity-70 hover:opacity-100"
                              >
                                <Copy className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  
                  {aiQueryMutation.isPending && (
                    <div className="flex justify-start">
                      <div className="bg-gray-100 text-gray-900 border rounded-lg p-4 max-w-[85%]">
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
                </div>

                {/* Input Area */}
                <div className="space-y-3">
                  <div className="flex space-x-2">
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyPress={handleKeyPress}
                      placeholder="Ask about orders, BigCommerce features, or general store questions..."
                      className="flex-1"
                      disabled={aiQueryMutation.isPending}
                    />
                    <Button 
                      onClick={handleSubmit}
                      disabled={!query.trim() || aiQueryMutation.isPending}
                      className="bg-blue-500 hover:bg-blue-600"
                    >
                      {aiQueryMutation.isPending ? <LoadingDots /> : 'Submit'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar with Examples */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Example Queries</CardTitle>
                <CardDescription>
                  Try specific order questions or general BigCommerce help
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {exampleQueries.map((example, index) => (
                  <Button
                    key={index}
                    variant="outline"
                    className="w-full text-left h-auto p-3 justify-start whitespace-normal"
                    onClick={() => setQuery(example)}
                    disabled={aiQueryMutation.isPending}
                  >
                    <span className="text-sm">{example}</span>
                  </Button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Quick Tips</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-gray-600">
                <div className="flex items-start space-x-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                  <p>Ask about specific orders (e.g., "Order 414083 status")</p>
                </div>
                <div className="flex items-start space-x-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                  <p>Get BigCommerce help (e.g., "How to update shipping rates")</p>
                </div>
                <div className="flex items-start space-x-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                  <p>Ask about store operations and policies</p>
                </div>
                <div className="flex items-start space-x-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                  <p>Export conversations for record keeping</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}