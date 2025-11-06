import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { dueSettlementManager, DueSettlement } from '@/utils/dueSettlementStorage';
import { salesManager } from '@/utils/salesStorage';
import { salesFirebaseSync } from '@/services/salesFirebaseSync';
import { ArrowLeft, DollarSign, Calendar, Phone, User, FileText, CheckCircle, Clock, AlertCircle, Eye, X } from 'lucide-react';

const mapPaymentMethodForSale = (method: 'cash' | 'card' | 'upi' | 'online'): 'cash' | 'card' | 'upi' | 'netbanking' => {
  switch (method) {
    case 'cash':
    case 'card':
    case 'upi':
      return method;
    case 'online':
      return 'netbanking';
    default:
      return 'cash';
  }
};

const DuePayments = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [dueSettlements, setDueSettlements] = useState<DueSettlement[]>([]);
  const [filteredSettlements, setFilteredSettlements] = useState<DueSettlement[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showOrderDetailsDialog, setShowOrderDetailsDialog] = useState(false);
  const [selectedDue, setSelectedDue] = useState<DueSettlement | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'upi' | 'online'>('cash');

  useEffect(() => {
    loadDueSettlements();
  }, []);

  // ESC key functionality to go back
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        navigate('/admin/dashboard');
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  useEffect(() => {
    filterSettlements();
  }, [dueSettlements, searchTerm, statusFilter]);

  const loadDueSettlements = () => {
    const allSettlements = dueSettlementManager.getAllDueSettlements();
    setDueSettlements(allSettlements);
  };

  const filterSettlements = () => {
    let filtered = dueSettlements;

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(due => due.status === statusFilter);
    }

    // Apply search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(due => 
        due.customerName.toLowerCase().includes(searchLower) ||
        due.customerPhone.includes(searchTerm) ||
        due.kotNumber.toLowerCase().includes(searchLower)
      );
    }

    setFilteredSettlements(filtered);
  };

  const handleMarkAsPaid = (due: DueSettlement) => {
    setSelectedDue(due);
    setPaymentAmount(due.originalAmount.toString());
    setPaymentMethod('cash');
    setShowPaymentDialog(true);
  };

  const handleViewOrderDetails = (due: DueSettlement) => {
    setSelectedDue(due);
    setShowOrderDetailsDialog(true);
  };

  const confirmPayment = async () => {
    if (!selectedDue || !paymentAmount || !paymentMethod) return;

    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid payment amount",
        variant: "destructive"
      });
      return;
    }

    try {
      // Mark as paid in due settlements
      const updatedDue = dueSettlementManager.markAsPaid(
        selectedDue.id,
        amount,
        paymentMethod
      );

      if (updatedDue) {
        // Add to sales analytics (this is when the money actually comes in)
        salesManager.addSale({
          orderId: `DUE_PAID_${Date.now()}`,
          tableId: updatedDue.tableId || 'N/A',
          amount: updatedDue.originalAmount,
          items: updatedDue.items,
          paymentMethod: mapPaymentMethodForSale(paymentMethod),
          customer: {
            id: `due_customer_${Date.now()}`,
            name: updatedDue.customerName,
            phone: updatedDue.customerPhone
          },
          discount: 0,
          discountType: 'fixed',
          gst: 0,
          finalAmount: amount,
          orderType: 'dine-in'
        });

        // Trigger immediate Firebase sync
        try {
          await salesFirebaseSync.syncCurrentSales();
          await salesFirebaseSync.syncRealtimeStats();
          console.log('✅ Firebase sync triggered immediately after due payment');
        } catch (error) {
          console.error('❌ Failed to trigger immediate Firebase sync:', error);
        }

        // Clear backup dashboard stats so dashboard uses live data
        localStorage.removeItem('backup_dashboard_stats');
        
        // Dispatch event to refresh dashboard
        window.dispatchEvent(new CustomEvent('salesDataChanged'));

        // Update the local state
        loadDueSettlements();

        toast({
          title: "Payment Recorded Successfully!",
          description: `Due payment of ₹${amount} has been marked as paid via ${paymentMethod}`,
        });

        setShowPaymentDialog(false);
        setSelectedDue(null);
        setPaymentAmount('');
      }
    } catch (error) {
      console.error('Error recording payment:', error);
      toast({
        title: "Error",
        description: "Failed to record payment. Please try again.",
        variant: "destructive"
      });
    }
  };

  const deleteDueSettlement = (id: string) => {
    if (window.confirm('Are you sure you want to delete this due settlement? This action cannot be undone.')) {
      dueSettlementManager.deleteDueSettlement(id);
      loadDueSettlements();
      toast({
        title: "Due Settlement Deleted",
        description: "The due settlement has been removed from the system",
      });
    }
  };

  const getStatusBadge = (status: 'pending' | 'paid') => {
    if (status === 'pending') {
      return <Badge variant="destructive" className="flex items-center gap-1"><Clock className="h-3 w-3" />Pending</Badge>;
    } else {
      return <Badge variant="default" className="flex items-center gap-1"><CheckCircle className="h-3 w-3" />Paid</Badge>;
    }
  };

  const getTotalPendingAmount = () => {
    return dueSettlements
      .filter(due => due.status === 'pending')
      .reduce((sum, due) => sum + due.originalAmount, 0);
  };

  const getTotalPaidAmount = () => {
    return dueSettlements
      .filter(due => due.status === 'paid')
      .reduce((sum, due) => sum + (due.paidAmount || 0), 0);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate('/admin/dashboard')}
              className="hover:bg-gray-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Due Payments Management</h1>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Due Amount</CardTitle>
              <AlertCircle className="h-4 w-4 text-red-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">₹{getTotalPendingAmount().toFixed(2)}</div>
              <p className="text-xs text-muted-foreground">
                {dueSettlements.filter(due => due.status === 'pending').length} pending payments
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Collected</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">₹{getTotalPaidAmount().toFixed(2)}</div>
              <p className="text-xs text-muted-foreground">
                {dueSettlements.filter(due => due.status === 'paid').length} completed payments
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Records</CardTitle>
              <FileText className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{dueSettlements.length}</div>
              <p className="text-xs text-muted-foreground">
                All due settlement records
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <Label htmlFor="search">Search</Label>
                <Input
                  id="search"
                  placeholder="Search by customer name, phone, or KOT number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="w-full md:w-48">
                <Label htmlFor="status-filter">Status</Label>
                <Select value={statusFilter} onValueChange={(value: 'all' | 'pending' | 'paid') => setStatusFilter(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Due Settlements List */}
        <Card>
          <CardHeader>
            <CardTitle>Due Settlements</CardTitle>
          </CardHeader>
          <CardContent>
            {filteredSettlements.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <FileText className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                <p>No due settlements found</p>
                {searchTerm || statusFilter !== 'all' ? (
                  <p className="text-sm">Try adjusting your search or filters</p>
                ) : (
                  <p className="text-sm">All due payments have been settled</p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSettlements.map((due) => (
                  <div
                    key={due.id}
                    className={`p-4 border rounded-lg ${
                      due.status === 'pending' 
                        ? 'border-red-200 bg-red-50' 
                        : 'border-green-200 bg-green-50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg">{due.customerName}</h3>
                          {getStatusBadge(due.status)}
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-gray-500" />
                            <span>{due.customerPhone}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <DollarSign className="h-4 w-4 text-gray-500" />
                            <span>₹{due.originalAmount.toFixed(2)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-gray-500" />
                            <span>{new Date(due.dueDate).toLocaleDateString()}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-gray-500" />
                            <span>{due.kotNumber}</span>
                          </div>
                        </div>

                        {due.notes && (
                          <div className="mt-2 text-sm text-gray-600">
                            <span className="font-medium">Notes:</span> {due.notes}
                          </div>
                        )}

                        {due.status === 'paid' && (
                          <div className="mt-2 p-2 bg-green-100 rounded border border-green-200">
                            <div className="text-sm text-green-800">
                              <span className="font-medium">Paid:</span> ₹{due.paidAmount?.toFixed(2)} via {due.paymentMethod} on {due.paidAt ? new Date(due.paidAt).toLocaleDateString() : 'N/A'}
                            </div>
                          </div>
                        )}
                      </div>

                                             <div className="flex flex-col gap-2 ml-4">
                         <Button
                           variant="outline"
                           size="sm"
                           onClick={() => handleViewOrderDetails(due)}
                           className="text-blue-600 hover:text-blue-700 border-blue-300"
                         >
                           <Eye className="h-4 w-4 mr-1" />
                           View
                         </Button>
                         {due.status === 'pending' && (
                           <Button
                             onClick={() => handleMarkAsPaid(due)}
                             className="bg-green-600 hover:bg-green-700"
                           >
                             Mark as Paid
                           </Button>
                         )}
                         <Button
                           variant="outline"
                           size="sm"
                           onClick={() => deleteDueSettlement(due.id)}
                           className="text-red-600 hover:text-red-700"
                         >
                           Delete
                         </Button>
                       </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Record the payment for {selectedDue?.customerName}'s due settlement
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="payment-amount">Payment Amount (₹)</Label>
              <Input
                id="payment-amount"
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                placeholder="Enter amount received"
                step="0.01"
                min="0"
              />
            </div>

            <div>
              <Label htmlFor="payment-method">Payment Method</Label>
              <Select value={paymentMethod} onValueChange={(value: 'cash' | 'card' | 'upi' | 'online') => setPaymentMethod(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="bg-blue-50 p-3 rounded border border-blue-200">
              <p className="text-sm text-blue-800">
                <strong>Note:</strong> This payment will be recorded in sales analytics and will appear in today's sales.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentDialog(false)}>
              Cancel
            </Button>
            <Button onClick={confirmPayment} className="bg-green-600 hover:bg-green-700">
              Confirm Payment
            </Button>
          </DialogFooter>
                 </DialogContent>
       </Dialog>

       {/* Order Details Dialog */}
       <Dialog open={showOrderDetailsDialog} onOpenChange={setShowOrderDetailsDialog}>
         <DialogContent className="max-w-2xl">
           <DialogHeader>
             <DialogTitle className="flex items-center gap-2">
               <FileText className="h-5 w-5 text-blue-500" />
               Order Details
             </DialogTitle>
             <DialogDescription>
               Order details for {selectedDue?.customerName}'s due payment
             </DialogDescription>
           </DialogHeader>
           
           {selectedDue && (
             <div className="space-y-4">
               {/* Customer Information */}
               <Card>
                 <CardHeader className="pb-3">
                   <CardTitle className="text-lg">Customer Information</CardTitle>
                 </CardHeader>
                 <CardContent className="space-y-2">
                   <div className="flex items-center gap-2">
                     <User className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">Name:</span>
                     <span>{selectedDue.customerName}</span>
                   </div>
                   <div className="flex items-center gap-2">
                     <Phone className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">Phone:</span>
                     <span>{selectedDue.customerPhone}</span>
                   </div>
                   <div className="flex items-center gap-2">
                     <Calendar className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">Due Date:</span>
                     <span>{new Date(selectedDue.dueDate).toLocaleDateString()}</span>
                   </div>
                   {selectedDue.notes && (
                     <div className="flex items-start gap-2">
                       <FileText className="h-4 w-4 text-gray-500 mt-0.5" />
                       <span className="font-medium">Notes:</span>
                       <span className="text-gray-600">{selectedDue.notes}</span>
                     </div>
                   )}
                 </CardContent>
               </Card>

               {/* Order Items */}
               <Card>
                 <CardHeader className="pb-3">
                   <CardTitle className="text-lg">Order Items</CardTitle>
                 </CardHeader>
                 <CardContent>
                   <div className="space-y-2">
                     {selectedDue.items.map((item, index) => (
                       <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                         <div className="flex items-center gap-3">
                           <span className="font-medium">{item.name}</span>
                           <span className="text-gray-500">x{item.quantity}</span>
                         </div>
                         <span className="font-medium">₹{(item.price * item.quantity).toFixed(2)}</span>
                       </div>
                     ))}
                     <div className="border-t pt-2 mt-3">
                       <div className="flex justify-between items-center font-bold text-lg">
                         <span>Total Amount:</span>
                         <span className="text-blue-600">₹{selectedDue.originalAmount.toFixed(2)}</span>
                       </div>
                     </div>
                   </div>
                 </CardContent>
               </Card>

               {/* Order Metadata */}
               <Card>
                 <CardHeader className="pb-3">
                   <CardTitle className="text-lg">Order Information</CardTitle>
                 </CardHeader>
                 <CardContent className="space-y-2">
                   <div className="flex items-center gap-2">
                     <FileText className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">KOT Number:</span>
                     <span className="font-mono">{selectedDue.kotNumber}</span>
                   </div>
                   <div className="flex items-center gap-2">
                     <Calendar className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">Created:</span>
                     <span>{new Date(selectedDue.createdAt).toLocaleString()}</span>
                   </div>
                   <div className="flex items-center gap-2">
                     <Clock className="h-4 w-4 text-gray-500" />
                     <span className="font-medium">Status:</span>
                     <Badge variant={selectedDue.status === 'pending' ? 'destructive' : 'default'}>
                       {selectedDue.status === 'pending' ? 'Pending' : 'Paid'}
                     </Badge>
                   </div>
                 </CardContent>
               </Card>
             </div>
           )}

           <DialogFooter>
             <Button onClick={() => setShowOrderDetailsDialog(false)}>
               Close
             </Button>
           </DialogFooter>
         </DialogContent>
       </Dialog>
     </div>
   );
 };

export default DuePayments;
