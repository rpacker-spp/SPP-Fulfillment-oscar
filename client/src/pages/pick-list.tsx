import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Plus, Package, Search, Trash2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import ScannerInput from "@/components/scanner-input";
import MobileHeader from "@/components/mobile-header";
import { apiRequest } from "@/lib/queryClient";
import type { PickList, PickListWithItems } from "@shared/schema";
import { useTitle } from "@/hooks/useTitle";

export default function PickListPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  useTitle("Pick Lists");
  
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newListName, setNewListName] = useState("");

  // Fetch all pick lists
  const { data: pickLists = [], isLoading } = useQuery<PickList[]>({
    queryKey: ["/api/pick-lists"],
    enabled: !!isAuthenticated,
  });

  // Create new pick list mutation
  const createPickListMutation = useMutation({
    mutationFn: async (name: string) => {
      const response = await fetch("/api/pick-lists", {
        method: "POST",
        body: JSON.stringify({ name, status: "active" }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error("Failed to create pick list");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists"] });
      setIsCreateModalOpen(false);
      setNewListName("");
      toast({
        title: "Success",
        description: "Pick list created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create pick list",
        variant: "destructive",
      });
    },
  });

  // Delete pick list mutation
  const deletePickListMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/pick-lists/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Failed to delete pick list");
      }
      return response.ok;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pick-lists"] });
      toast({
        title: "Success",
        description: "Pick list deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete pick list",
        variant: "destructive",
      });
    },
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

  const handleCreatePickList = () => {
    if (!newListName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a pick list name",
        variant: "destructive",
      });
      return;
    }
    createPickListMutation.mutate(newListName.trim());
  };

  const handleDeletePickList = (id: number) => {
    if (confirm("Are you sure you want to delete this pick list?")) {
      deletePickListMutation.mutate(id);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge variant="default">Active</Badge>;
      case "completed":
        return <Badge variant="secondary">Completed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <MobileHeader title="Pick Lists" showBackButton />
        <div className="container mx-auto p-4">
          <div className="text-center py-8">Loading pick lists...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <MobileHeader title="Pick Lists" showBackButton />
      
      <div className="container mx-auto p-4 space-y-6">
        {/* Header Actions */}
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold hidden md:block">Pick Lists</h1>
          
          <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                New Pick List
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Pick List</DialogTitle>
                <DialogDescription>
                  Create a new pick list to organize and track warehouse items for fulfillment
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="listName">Pick List Name</Label>
                  <Input
                    id="listName"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="Enter pick list name..."
                    onKeyPress={(e) => e.key === "Enter" && handleCreatePickList()}
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    onClick={handleCreatePickList}
                    disabled={createPickListMutation.isPending}
                  >
                    {createPickListMutation.isPending ? "Creating..." : "Create"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Pick Lists Grid */}
        {pickLists.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <Package className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">No Pick Lists Yet</h3>
              <p className="text-muted-foreground mb-6">
                Create your first pick list to start organizing warehouse picks
              </p>
              <Button onClick={() => setIsCreateModalOpen(true)} className="gap-2">
                <Plus className="w-4 h-4" />
                Create Pick List
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pickLists.map((pickList) => (
              <Card key={pickList.id} className="group hover:shadow-lg transition-shadow">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-lg font-semibold truncate">
                    {pickList.name}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(pickList.status)}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeletePickList(pickList.id)}
                      className="text-destructive hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-sm text-muted-foreground mb-4">
                    Created {new Date(pickList.createdAt).toLocaleDateString()}
                  </div>
                  
                  <div className="flex gap-2">
                    <Link href={`/pick-list/${pickList.id}`} className="flex-1">
                      <Button className="w-full gap-2">
                        <Package className="w-4 h-4" />
                        {pickList.status === "active" ? "Continue" : "View"}
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}