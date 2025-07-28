import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Bot, Send, Loader2, MessageSquare, Search, Home } from "lucide-react";
import { SlideIn, LoadingDots } from "@/components/micro-interactions";
import { useLocation } from "wouter";

interface AIQueryResponse {
  summary: string;
  orderData: any[];
  confidence: number;
}

export default function BigCommerceAI() {
  const [query, setQuery] = useState("");
  const [conversation, setConversation] = useState<Array<{
    type: 'user' | 'ai';
    content: string;
    timestamp: Date;
    orderData?: any[];
  }>>([]);
  const { toast } = useToast();
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  const aiQueryMutation = useMutation({
    mutationFn: async (userQuery: string) => {
      const response = await apiRequest("POST", "/api/bigcommerce-ai/query", {
        query: userQuery
      });
      return response as AIQueryResponse;
    },
    onSuccess: (response) => {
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

  const formatTimestamp = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const exampleQueries = [
    "What is the status of order 465928?",
    "Show me all orders from customer John Smith",
    "Find orders with status 'Awaiting Shipment'",
    "What orders were created yesterday?",
    "Show me partial orders that need attention"
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <SlideIn delay={0}>
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-blue-500 rounded-lg">
                  <Bot className="h-6 w-6 text-white" />
                </div>
                <div>
                  <CardTitle className="text-xl text-blue-900">BigCommerce AI Assistant</CardTitle>
                  <p className="text-sm text-blue-700 mt-1">
                    Ask questions about orders, customers, and fulfillment status
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setLocation("/")}
                variant="outline"
                size="sm"
                className="text-secondary border-secondary/20 hover:bg-secondary/5"
              >
                <Home className="w-4 h-4 mr-2" />
                Home
              </Button>
            </div>
          </CardHeader>
        </Card>
      </SlideIn>

      {/* Conversation Area */}
      <SlideIn delay={100}>
        <Card className="min-h-[400px]">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <MessageSquare className="h-5 w-5" />
              <span>Conversation</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-h-[500px] overflow-y-auto">
            {conversation.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Bot className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                <p className="text-lg font-medium mb-2">Welcome to BigCommerce AI</p>
                <p className="text-sm">Start by asking a question about your orders below</p>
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
                              {message.orderData.slice(0, 5).map((order: any, orderIndex: number) => (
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
                              {message.orderData.length > 5 && (
                                <p className="text-xs text-gray-500">
                                  ... and {message.orderData.length - 5} more orders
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
                      {formatTimestamp(message.timestamp)}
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
      </SlideIn>

      {/* Input Area */}
      <SlideIn delay={200}>
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="flex space-x-2">
                <Textarea
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Ask me anything about your BigCommerce orders... (e.g., 'What is the status of order 465928?')"
                  className="flex-1 resize-none"
                  rows={3}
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
      </SlideIn>
    </div>
  );
}