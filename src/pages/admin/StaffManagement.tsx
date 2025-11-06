import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Users,
  Plus,
  Search,
  Filter,
  DollarSign,
  Calendar,
  Download,
  FileText,
  RefreshCw,
  Eye,
  Edit,
  Trash2,
  CreditCard,
  TrendingUp,
  TrendingDown,
  UserPlus,
  Calculator,
  Receipt
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// Extend jsPDF type to include autoTable
declare module "jspdf" {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
    lastAutoTable: {
      finalY: number;
    };
  }
}

// Initialize autoTable plugin
if (typeof jsPDF !== 'undefined') {
  (jsPDF as any).autoTable = autoTable;
}

interface StaffMember {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: string;
  department: string;
  joinDate: string;
  salaryType: 'fixed' | 'hourly';
  basicSalary: number;
  hourlyRate?: number;
  overtimeRate?: number;
  bonusRate?: number;
  status: 'active' | 'inactive' | 'on-leave';
  advances: Advance[];
  payments: Payment[];
}

interface Advance {
  id: string;
  amount: number;
  date: string;
  reason: string;
  installmentPlan: 'full' | 'partial';
  monthlyDeduction: number;
  remainingAmount: number;
  status: 'active' | 'completed';
  staffId: string;
}

interface Payment {
  id: string;
  month: string;
  year: string;
  basicSalary: number;
  overtime: number;
  bonus: number;
  advanceDeduction: number;
  netSalary: number;
  paymentDate: string;
  status: 'pending' | 'paid';
  staffId: string;
}

const StaffManagement = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  // State management
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [showAddStaffDialog, setShowAddStaffDialog] = useState(false);
  const [showAdvanceDialog, setShowAdvanceDialog] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showBulkPaymentDialog, setShowBulkPaymentDialog] = useState(false);
  const [showPaymentHistoryDialog, setShowPaymentHistoryDialog] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedStaffForHistory, setSelectedStaffForHistory] = useState<StaffMember | null>(null);
  const [showDeleteConfirmDialog, setShowDeleteConfirmDialog] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<StaffMember | null>(null);
  
  // Form states
  const [staffForm, setStaffForm] = useState({
    name: '',
    phone: '',
    email: '',
    role: '',
    department: '',
    joinDate: '',
    salaryType: 'fixed' as 'fixed' | 'hourly',
    basicSalary: 0,
    hourlyRate: 0,
    overtimeRate: 0,
    bonusRate: 0
  });
  
  const [advanceForm, setAdvanceForm] = useState({
    amount: 0,
    reason: '',
    installmentPlan: 'full' as 'full' | 'partial',
    monthlyDeduction: 0
  });
  
  const [paymentForm, setPaymentForm] = useState({
    month: '',
    year: new Date().getFullYear().toString(),
    basicSalary: 0,
    overtime: 0,
    bonus: 0,
    deductAdvances: true
  });

  // Load staff data on component mount
  useEffect(() => {
    loadStaffData();
  }, []);

  // ESC key handler for back navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        navigate("/admin/dashboard");
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate]);

  const loadStaffData = () => {
    try {
      const storedStaff = localStorage.getItem('staffData');
      if (storedStaff) {
        setStaffMembers(JSON.parse(storedStaff));
      }
      
      const storedAdvances = localStorage.getItem('advancesData');
      if (storedAdvances) {
        setAdvances(JSON.parse(storedAdvances));
      }
      
      const storedPayments = localStorage.getItem('paymentsData');
      if (storedPayments) {
        setPayments(JSON.parse(storedPayments));
      }
    } catch (error) {
      console.error('Error loading staff data:', error);
    }
  };

  const saveStaffData = (staff: StaffMember[]) => {
    try {
      localStorage.setItem('staffData', JSON.stringify(staff));
      setStaffMembers(staff);
    } catch (error) {
      console.error('Error saving staff data:', error);
    }
  };

  const handleAddStaff = () => {
    if (!staffForm.name || !staffForm.phone || !staffForm.role || !staffForm.department) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive"
      });
      return;
    }

    const newStaff: StaffMember = {
      id: `staff_${Date.now()}`,
      name: staffForm.name,
      phone: staffForm.phone,
      email: staffForm.email,
      role: staffForm.role,
      department: staffForm.department,
      joinDate: staffForm.joinDate || new Date().toISOString().split('T')[0],
      salaryType: staffForm.salaryType,
      basicSalary: staffForm.basicSalary,
      hourlyRate: staffForm.hourlyRate,
      overtimeRate: staffForm.overtimeRate,
      bonusRate: staffForm.bonusRate,
      status: 'active',
      advances: [],
      payments: []
    };

    const updatedStaff = [...staffMembers, newStaff];
    saveStaffData(updatedStaff);
    
    // Reset form
    setStaffForm({
      name: '',
      phone: '',
      email: '',
      role: '',
      department: '',
      joinDate: '',
      salaryType: 'fixed',
      basicSalary: 0,
      hourlyRate: 0,
      overtimeRate: 0,
      bonusRate: 0
    });
    
    setShowAddStaffDialog(false);
    toast({
      title: "Success",
      description: "Staff member added successfully"
    });
  };

  const handleAddAdvance = () => {
    if (!selectedStaff || !advanceForm.amount || !advanceForm.reason) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive"
      });
      return;
    }

    const newAdvance: Advance = {
      id: `advance_${Date.now()}`,
      amount: advanceForm.amount,
      date: new Date().toISOString().split('T')[0],
      reason: advanceForm.reason,
      installmentPlan: advanceForm.installmentPlan,
      monthlyDeduction: advanceForm.installmentPlan === 'partial' ? advanceForm.monthlyDeduction : advanceForm.amount,
      remainingAmount: advanceForm.amount,
      status: 'active',
      staffId: selectedStaff.id
    };

    const updatedStaff = staffMembers.map(staff => 
      staff.id === selectedStaff.id 
        ? { ...staff, advances: [...staff.advances, newAdvance] }
        : staff
    );

    saveStaffData(updatedStaff);
    const updatedAdvancesGlobal = [...advances, newAdvance];
    setAdvances(updatedAdvancesGlobal);
    localStorage.setItem('advancesData', JSON.stringify(updatedAdvancesGlobal));
    setShowAdvanceDialog(false);
    setSelectedStaff(null);
    setAdvanceForm({ amount: 0, reason: '', installmentPlan: 'full', monthlyDeduction: 0 });
    
    toast({
      title: "Success",
      description: "Advance added successfully"
    });
  };

  const handleProcessPayment = () => {
    if (!selectedStaff || !paymentForm.month || !paymentForm.year) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive"
      });
      return;
    }

    // Check if payment already exists for this month and year
    const existingPayment = selectedStaff.payments.find(p => 
      p.month === paymentForm.month && p.year === paymentForm.year
    );

    if (existingPayment) {
      toast({
        title: "Payment Already Exists",
        description: `Payment for ${paymentForm.month} ${paymentForm.year} has already been made.`,
        variant: "destructive"
      });
      return;
    }

    // Calculate advance deduction only if toggle is enabled
    let advanceDeduction = 0;
    if (paymentForm.deductAdvances) {
      const activeAdvances = selectedStaff.advances.filter(adv => adv.status === 'active');
      
      activeAdvances.forEach(advance => {
        if (advance.remainingAmount > 0) {
          const deduction = Math.min(advance.monthlyDeduction, advance.remainingAmount);
          advanceDeduction += deduction;
          advance.remainingAmount -= deduction;
          
          if (advance.remainingAmount <= 0) {
            advance.status = 'completed';
          }
        }
      });
    }

    const netSalary = paymentForm.basicSalary + paymentForm.overtime + paymentForm.bonus - advanceDeduction;

    const newPayment: Payment = {
      id: `payment_${Date.now()}`,
      month: paymentForm.month,
      year: paymentForm.year,
      basicSalary: paymentForm.basicSalary,
      overtime: paymentForm.overtime,
      bonus: paymentForm.bonus,
      advanceDeduction,
      netSalary,
      paymentDate: new Date().toISOString().split('T')[0],
      status: 'paid',
      staffId: selectedStaff.id
    };

    const updatedStaff = staffMembers.map(staff => 
      staff.id === selectedStaff.id 
        ? { 
            ...staff, 
            payments: [...staff.payments, newPayment],
            advances: staff.advances.map(adv => 
              adv.status === 'active' ? adv : adv
            )
          }
        : staff
    );

    saveStaffData(updatedStaff);
    const updatedPaymentsGlobal = [...payments, newPayment];
    setPayments(updatedPaymentsGlobal);
    localStorage.setItem('paymentsData', JSON.stringify(updatedPaymentsGlobal));
    setShowPaymentDialog(false);
    setSelectedStaff(null);
    setPaymentForm({ month: '', year: new Date().getFullYear().toString(), basicSalary: 0, overtime: 0, bonus: 0, deductAdvances: true });
    
    toast({
      title: "Success",
      description: "Payment processed successfully"
    });
  };

  const handleBulkPayment = (selectedStaffIds: string[]) => {
    // Process bulk payment for selected staff
    const currentMonth = new Date().toLocaleString('default', { month: 'long' });
    const currentYear = new Date().getFullYear().toString();
    
    const bulkPaymentsAdded: Payment[] = [];
    const updatedStaff = staffMembers.map(staff => {
      if (selectedStaffIds.includes(staff.id)) {
        // Calculate advance deduction (always enabled for bulk payments)
        let advanceDeduction = 0;
        const activeAdvances = staff.advances.filter(adv => adv.status === 'active');
        
        activeAdvances.forEach(advance => {
          if (advance.remainingAmount > 0) {
            const deduction = Math.min(advance.monthlyDeduction, advance.remainingAmount);
            advanceDeduction += deduction;
            advance.remainingAmount -= deduction;
            
            if (advance.remainingAmount <= 0) {
              advance.status = 'completed';
            }
          }
        });

        const netSalary = staff.basicSalary - advanceDeduction;

        const newPayment: Payment = {
          id: `payment_${Date.now()}_${staff.id}`,
          month: currentMonth,
          year: currentYear,
          basicSalary: staff.basicSalary,
          overtime: 0,
          bonus: 0,
          advanceDeduction,
          netSalary,
          paymentDate: new Date().toISOString().split('T')[0],
          status: 'paid',
          staffId: staff.id
        };
        
        bulkPaymentsAdded.push(newPayment);

        return {
          ...staff,
          payments: [...staff.payments, newPayment],
          advances: staff.advances.map(adv => 
            adv.status === 'active' ? adv : adv
          )
        };
      }
      return staff;
    });

    saveStaffData(updatedStaff);
    const updatedPaymentsAfterBulk = [...payments, ...bulkPaymentsAdded];
    setPayments(updatedPaymentsAfterBulk);
    localStorage.setItem('paymentsData', JSON.stringify(updatedPaymentsAfterBulk));
    setShowBulkPaymentDialog(false);
    
    toast({
      title: "Success",
      description: `Bulk payment processed for ${selectedStaffIds.length} staff members`
    });
  };

  const generatePayslip = (staff: StaffMember, payment: Payment) => {
    try {
      const doc = new jsPDF();
      
      // Set document properties
      doc.setProperties({
        title: `Payslip - ${staff.name}`,
        subject: `Salary Payment for ${payment.month} ${payment.year}`,
        author: 'ZAIKA',
        creator: 'Staff Management System'
      });
      
      // Page dimensions
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;
      const margin = 20;
      const contentWidth = pageWidth - (2 * margin);
      
      // Colors
      const primaryColor: [number, number, number] = [41, 128, 185]; // Blue
      const accentColor: [number, number, number] = [231, 76, 60];   // Red
      const textColor: [number, number, number] = [52, 73, 94];     // Dark gray
      
      // Header Section
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, pageWidth, 40, 'F');
      
      // Restaurant Logo/Name
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.text('ZAIKA', pageWidth / 2, 20, { align: 'center' });
      
      // Payslip Title
      doc.setFontSize(18);
      doc.text('PAYSLIP', pageWidth / 2, 35, { align: 'center' });
      
      // Reset text color for content
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      
      // Issue Date
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Issue Date: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - margin, 50, { align: 'right' });
      
      // Staff Information Section
      let yPosition = 70;
      
      // Section Header
      doc.setFillColor(245, 245, 245);
      doc.rect(margin, yPosition - 5, contentWidth, 8, 'F');
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('STAFF INFORMATION', margin + 5, yPosition);
      
      yPosition += 20;
      
      // Staff Details Table
      const staffDetails = [
        ['Name', staff.name],
        ['Employee ID', staff.id],
        ['Role', staff.role],
        ['Department', staff.department],
        ['Join Date', new Date(staff.joinDate).toLocaleDateString('en-IN')]
      ];
      
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      
      const labelWidth = 40;
      const valueStartX = margin + labelWidth + 10;
      
      staffDetails.forEach(([label, value]) => {
        doc.text(label + ':', margin, yPosition);
        doc.text(value.toString(), valueStartX, yPosition);
        yPosition += 8;
      });
      
      yPosition += 10;
      
      // Payment Period Section
      doc.setFillColor(245, 245, 245);
      doc.rect(margin, yPosition - 5, contentWidth, 8, 'F');
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('PAYMENT PERIOD', margin + 5, yPosition);
      
      yPosition += 20;
      
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Month: ${payment.month}`, margin, yPosition);
      doc.text(`Year: ${payment.year}`, margin + 80, yPosition);
      
      yPosition += 20;
      
      // Earnings Section
      doc.setFillColor(245, 245, 245);
      doc.rect(margin, yPosition - 5, contentWidth, 8, 'F');
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('EARNINGS & DEDUCTIONS', margin + 5, yPosition);
      
      yPosition += 20;
      
      // Earnings Table - Simple format without autoTable
      const earningsData = [
        ['Description', 'Amount (₹)'],
        ['Basic Salary', payment.basicSalary.toLocaleString('en-IN')],
        ['Overtime', payment.overtime.toLocaleString('en-IN')],
        ['Bonus', payment.bonus.toLocaleString('en-IN')],
        ['Gross Earnings', (payment.basicSalary + payment.overtime + payment.bonus).toLocaleString('en-IN')]
      ];
      
      // Create simple table manually with better alignment
      let tableY = yPosition;
      const col1Width = contentWidth * 0.7;
      const col2Width = contentWidth * 0.3;
      
      // Calculate table height properly
      const earningsTableHeight = (earningsData.length * 8) + 2;
      
      // Check if table will fit on current page, if not add new page
      if (yPosition + earningsTableHeight > pageHeight - 100) {
        doc.addPage();
        yPosition = margin + 20;
        tableY = yPosition;
      }
      
      // Draw table border
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.1);
      doc.rect(margin, yPosition - 2, contentWidth, earningsTableHeight);
      
      earningsData.forEach(([label, amount], index) => {
        if (index === 0) {
          // Header row
          doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
          doc.rect(margin, tableY - 2, contentWidth, 8, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
        } else {
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.setFont('helvetica', 'normal');
        }
        
        // Left column (Description)
        doc.text(label, margin + 2, tableY + 3);
        
        // Right column (Amount) - properly aligned
        const amountX = margin + col1Width + (col2Width / 2);
        doc.text(amount, amountX, tableY + 3, { align: 'center' });
        
        // Draw horizontal line between rows
        if (index > 0) {
          doc.line(margin, tableY - 2, margin + contentWidth, tableY - 2);
        }
        
        if (index === 0) {
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.setFont('helvetica', 'normal');
        }
        
        tableY += 8;
      });
      
      yPosition = tableY + 10;
      
      // Deductions Table (if any)
      if (payment.advanceDeduction > 0) {
        const deductionsData = [
          ['Description', 'Amount (₹)'],
          ['Advance Deduction', payment.advanceDeduction.toLocaleString('en-IN')],
          ['Total Deductions', payment.advanceDeduction.toLocaleString('en-IN')]
        ];
        
        // Create deductions table manually with better alignment
        let deductionsY = yPosition;
        
        // Calculate table height properly
        const tableHeight = (deductionsData.length * 8) + 2;
        
        // Check if table will fit on current page, if not add new page
        if (deductionsY + tableHeight > pageHeight - 50) {
          doc.addPage();
          deductionsY = margin + 20;
          yPosition = deductionsY;
        }
        
        // Draw table border
        doc.rect(margin, yPosition - 2, contentWidth, tableHeight);
        
        deductionsData.forEach(([label, amount], index) => {
          if (index === 0) {
            // Header row
            doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
            doc.rect(margin, deductionsY - 2, contentWidth, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
          } else {
            doc.setTextColor(textColor[0], textColor[1], textColor[2]);
            doc.setFont('helvetica', 'normal');
          }
          
          // Left column (Description)
          doc.text(label, margin + 2, deductionsY + 3);
          
          // Right column (Amount) - properly aligned
          const amountX = margin + col1Width + (col2Width / 2);
          doc.text(amount, amountX, deductionsY + 3, { align: 'center' });
          
          // Draw horizontal line between rows
          if (index > 0) {
            doc.line(margin, deductionsY - 2, margin + contentWidth, deductionsY - 2);
          }
          
          if (index === 0) {
            doc.setTextColor(textColor[0], textColor[1], textColor[2]);
            doc.setFont('helvetica', 'normal');
          }
          
          deductionsY += 8;
        });
        
        yPosition = deductionsY + 15; // Increased spacing after deductions table
      }
      
      // Net Salary Section
      const netSalary = (payment.basicSalary + payment.overtime + payment.bonus) - payment.advanceDeduction;
      
      // Check if net salary section will fit
      if (yPosition + 30 > pageHeight - 50) {
        doc.addPage();
        yPosition = margin + 20;
      }
      
      // Net Salary Box
      doc.setFillColor(0, 128, 0); // Green for net salary
      doc.rect(margin, yPosition, contentWidth, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(`Net Salary: ₹${netSalary.toLocaleString('en-IN')}`, margin + 5, yPosition + 8);
      
      yPosition += 25;
      
      // Footer
      // Check if footer will fit
      if (yPosition + 40 > pageHeight - 30) {
        doc.addPage();
        yPosition = margin + 20;
      }
      
      doc.setTextColor(100, 100, 100);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.text('This is a computer generated document. No signature required.', margin, yPosition);
      doc.text('For any queries please contact the HR department', margin, yPosition + 8);
      doc.text('ZAIKA Restaurant Management System', margin, yPosition + 16);
      
      // Save the document
      const fileName = `payslip_${staff.name.replace(/\s+/g, '_')}_${payment.month}_${payment.year}.pdf`;
      doc.save(fileName);
      
    } catch (error) {
      console.error('Error generating payslip:', error);
      toast({
        title: "Error",
        description: "Failed to generate payslip. Please try again.",
        variant: "destructive"
      });
    }
  };

  const getFilteredStaff = () => {
    let filtered = staffMembers;

    if (searchTerm) {
      filtered = filtered.filter(staff => 
        staff.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        staff.phone.includes(searchTerm) ||
        staff.role.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (selectedDepartment !== 'all') {
      filtered = filtered.filter(staff => staff.department === selectedDepartment);
    }

    if (selectedStatus !== 'all') {
      filtered = filtered.filter(staff => staff.status === selectedStatus);
    }

    return filtered;
  };

  const getTotalAdvances = () => {
    return staffMembers.reduce((total, staff) => 
      total + staff.advances.reduce((sum, adv) => sum + adv.remainingAmount, 0), 0
    );
  };

  const getTotalMonthlyPayroll = () => {
    return staffMembers.reduce((total, staff) => total + staff.basicSalary, 0);
  };

  const getActiveStaffCount = () => {
    return staffMembers.filter(staff => staff.status === 'active').length;
  };

  const getDepartments = () => {
    const depts = [...new Set(staffMembers.map(staff => staff.department))];
    return depts.filter(dept => dept);
  };

  const handleDeleteStaff = (staff: StaffMember) => {
    setStaffToDelete(staff);
    setShowDeleteConfirmDialog(true);
  };

  const confirmDeleteStaff = () => {
    if (!staffToDelete) {
      setShowDeleteConfirmDialog(false);
      setStaffToDelete(null);
      return;
    }
    
    try {
      // Remove staff from staff list
      const updatedStaff = staffMembers.filter(s => s.id !== staffToDelete.id);
      setStaffMembers(updatedStaff);
      
      // Remove associated advances
      const updatedAdvances = advances.filter(a => a.staffId !== staffToDelete.id);
      setAdvances(updatedAdvances);
      
      // Remove associated payments
      const updatedPayments = payments.filter(p => p.staffId !== staffToDelete.id);
      setPayments(updatedPayments);
      
      // Save updated data
      localStorage.setItem('staffData', JSON.stringify(updatedStaff));
      localStorage.setItem('advancesData', JSON.stringify(updatedAdvances));
      localStorage.setItem('paymentsData', JSON.stringify(updatedPayments));
      
      // Close dialog and reset
      setShowDeleteConfirmDialog(false);
      setStaffToDelete(null);
      
      toast({
        title: "Staff Deleted",
        description: `${staffToDelete.name} has been removed from the system.`,
        variant: "default",
      });
    } catch (error) {
      console.error('Error deleting staff:', error);
      toast({
        title: "Error",
        description: "Failed to delete staff member. Please try again.",
        variant: "destructive",
      });
      // Still close the dialog even if there's an error
      setShowDeleteConfirmDialog(false);
      setStaffToDelete(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-5 py-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/admin/dashboard")}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Logo className="h-8" />
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-tight">Staff Management</h1>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-start sm:justify-end mt-2 sm:mt-0">
              <Button
                variant="default"
                size="sm"
                onClick={() => setShowAddStaffDialog(true)}
                className="flex items-center gap-2 whitespace-nowrap flex-shrink-0 px-3 sm:px-4 text-sm sm:text-base"
              >
                <UserPlus className="h-4 w-4" />
                Add Staff
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4 space-y-6">
        {/* Smart Payment Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Staff</p>
                  <p className="text-2xl font-bold text-gray-900">{staffMembers.length}</p>
                </div>
                <Users className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Active Staff</p>
                  <p className="text-2xl font-bold text-gray-900">{getActiveStaffCount()}</p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Monthly Payroll</p>
                  <p className="text-2xl font-bold text-gray-900">₹{getTotalMonthlyPayroll().toLocaleString()}</p>
                </div>
                <DollarSign className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Advances</p>
                  <p className="text-2xl font-bold text-gray-900">₹{getTotalAdvances().toLocaleString()}</p>
                </div>
                <CreditCard className="h-8 w-8 text-orange-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Payments Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Recent Payments
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(() => {
              const allPayments = staffMembers.flatMap(staff => 
                staff.payments.map(payment => ({
                  ...payment,
                  staffName: staff.name,
                  staffRole: staff.role
                }))
              ).sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
              
              const recentPayments = allPayments.slice(0, 3); // Limit to top 3
              
              return recentPayments.length > 0 ? (
                <div className="space-y-3">
                  {recentPayments.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                          <span className="text-blue-600 font-medium text-sm">
                            {payment.staffName.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{payment.staffName}</p>
                          <p className="text-sm text-gray-600">{payment.staffRole} • {payment.month} {payment.year}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-green-600">₹{payment.netSalary.toLocaleString()}</p>
                        <p className="text-xs text-gray-500">{new Date(payment.paymentDate).toLocaleDateString()}</p>
                      </div>
                    </div>
                  ))}
                  {allPayments.length > 3 && (
                    <div className="text-center pt-2">
                      <p className="text-sm text-gray-600">
                        Showing 3 of {allPayments.length} payments
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8">
                  <DollarSign className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Recent Payments</h3>
                  <p className="text-gray-600">Start processing payments to see them here</p>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        {/* Search and Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search by name, phone, or role..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              
              <div className="flex gap-2">
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="all">All Departments</option>
                  {getDepartments().map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
                
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="on-leave">On Leave</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Staff List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Staff Members ({getFilteredStaff().length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {getFilteredStaff().length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No staff members found</h3>
                <p className="text-gray-600">Add your first staff member to get started</p>
              </div>
            ) : (
              <ScrollArea className="h-[600px]">
                <div className="space-y-4">
                  {getFilteredStaff().map((staff) => (
                    <Card key={staff.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <Badge variant="outline" className="font-mono">
                                {staff.role}
                              </Badge>
                              <Badge className={`${
                                staff.status === 'active' ? 'bg-green-100 text-green-800' :
                                staff.status === 'inactive' ? 'bg-gray-100 text-gray-800' :
                                'bg-orange-100 text-orange-800'
                              }`}>
                                {staff.status === 'on-leave' ? 'On Leave' : staff.status}
                              </Badge>
                              <Badge variant="outline">
                                {staff.department}
                              </Badge>
                              <Badge variant="outline">
                                {staff.salaryType === 'fixed' ? 'Fixed Salary' : 'Hourly Rate'}
                              </Badge>
                            </div>
                            
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                              <div>
                                <p className="text-gray-600">Name</p>
                                <p className="font-medium">{staff.name}</p>
                              </div>
                              <div>
                                <p className="text-gray-600">Phone</p>
                                <p className="font-medium">{staff.phone}</p>
                              </div>
                              <div>
                                <p className="text-gray-600">Basic Salary</p>
                                <p className="font-medium">₹{staff.basicSalary.toLocaleString()}</p>
                              </div>
                              <div>
                                <p className="text-gray-600">Advances</p>
                                <p className="font-medium">₹{staff.advances.reduce((sum, adv) => sum + adv.remainingAmount, 0).toLocaleString()}</p>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                Joined: {new Date(staff.joinDate).toLocaleDateString()}
                              </span>
                              <span className="flex items-center gap-1">
                                <DollarSign className="h-3 w-3" />
                                Payments: {staff.payments.length}
                              </span>
                              {staff.payments.length > 0 && (
                                <span className="flex items-center gap-1 text-green-600">
                                  <Calendar className="h-3 w-3" />
                                  Last: {new Date(staff.payments[staff.payments.length - 1].paymentDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 ml-4">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedStaff(staff);
                                setShowAdvanceDialog(true);
                              }}
                              className="flex items-center gap-2"
                            >
                              <CreditCard className="h-4 w-4" />
                              Advance
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedStaff(staff);
                                setPaymentForm({
                                  month: new Date().toLocaleString('default', { month: 'long' }),
                                  year: new Date().getFullYear().toString(),
                                  basicSalary: staff.basicSalary,
                                  overtime: 0,
                                  bonus: 0,
                                  deductAdvances: true
                                });
                                setShowPaymentDialog(true);
                              }}
                              className="flex items-center gap-2"
                            >
                              <DollarSign className="h-4 w-4" />
                              Pay
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedStaff(staff);
                                setShowPaymentHistoryDialog(true);
                              }}
                              className="flex items-center gap-2"
                            >
                              <FileText className="h-4 w-4" />
                              History
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (staff.payments.length > 0) {
                                  generatePayslip(staff, staff.payments[staff.payments.length - 1]);
                                }
                              }}
                              className="flex items-center gap-2"
                            >
                              <Receipt className="h-4 w-4" />
                              Payslip
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteStaff(staff)}
                              className="flex items-center gap-2 text-red-600 hover:text-red-800"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Staff Dialog */}
      <Dialog open={showAddStaffDialog} onOpenChange={setShowAddStaffDialog}>
        <DialogContent className="max-w-[95vw] md:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Staff Member</DialogTitle>
            <DialogDescription>
              Enter the details for the new staff member
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                value={staffForm.name}
                onChange={(e) => setStaffForm({...staffForm, name: e.target.value})}
                placeholder="Enter full name"
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number *</Label>
              <Input
                id="phone"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({...staffForm, phone: e.target.value})}
                placeholder="Enter phone number"
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({...staffForm, email: e.target.value})}
                placeholder="Enter email address"
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="role">Role *</Label>
              <Input
                id="role"
                value={staffForm.role}
                onChange={(e) => setStaffForm({...staffForm, role: e.target.value})}
                placeholder="e.g., Waiter, Chef, Manager"
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="department">Department *</Label>
              <Input
                id="department"
                value={staffForm.department}
                onChange={(e) => setStaffForm({...staffForm, department: e.target.value})}
                placeholder="e.g., Kitchen, Service, Management"
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="joinDate">Join Date</Label>
              <Input
                id="joinDate"
                type="date"
                value={staffForm.joinDate}
                onChange={(e) => setStaffForm({...staffForm, joinDate: e.target.value})}
                className="h-10 text-sm"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="salaryType">Salary Type *</Label>
              <select
                id="salaryType"
                value={staffForm.salaryType}
                onChange={(e) => setStaffForm({...staffForm, salaryType: e.target.value as 'fixed' | 'hourly'})}
                className="w-full h-10 px-3 text-sm border border-gray-300 rounded-md"
              >
                <option value="fixed">Fixed Salary</option>
                <option value="hourly">Hourly Rate</option>
              </select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="basicSalary">Basic Salary *</Label>
              <Input
                id="basicSalary"
                type="number"
                value={staffForm.basicSalary}
                onChange={(e) => setStaffForm({...staffForm, basicSalary: Number(e.target.value)})}
                placeholder="Enter basic salary"
                className="h-10 text-sm"
              />
            </div>
            
            {staffForm.salaryType === 'hourly' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="hourlyRate">Hourly Rate</Label>
              <Input
                id="hourlyRate"
                type="number"
                value={staffForm.hourlyRate}
                onChange={(e) => setStaffForm({...staffForm, hourlyRate: Number(e.target.value)})}
                placeholder="Enter hourly rate"
                className="h-10 text-sm"
              />
            </div>
                
                <div className="space-y-2">
                  <Label htmlFor="overtimeRate">Overtime Rate</Label>
                  <Input
                    id="overtimeRate"
                    type="number"
                    value={staffForm.overtimeRate}
                    onChange={(e) => setStaffForm({...staffForm, overtimeRate: Number(e.target.value)})}
                    placeholder="Enter overtime rate"
                  />
                </div>
              </>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="bonusRate">Bonus Rate (%)</Label>
              <Input
                id="bonusRate"
                type="number"
                value={staffForm.bonusRate}
                onChange={(e) => setStaffForm({...staffForm, bonusRate: Number(e.target.value)})}
                placeholder="Enter bonus percentage"
                className="h-10 text-sm"
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddStaffDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddStaff}>
              Add Staff
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Advance Dialog */}
      <Dialog open={showAdvanceDialog} onOpenChange={setShowAdvanceDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Advance for {selectedStaff?.name}</DialogTitle>
            <DialogDescription>
              Enter advance details for the staff member
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="advanceAmount">Advance Amount *</Label>
              <Input
                id="advanceAmount"
                type="number"
                value={advanceForm.amount}
                onChange={(e) => setAdvanceForm({...advanceForm, amount: Number(e.target.value)})}
                placeholder="Enter advance amount"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="advanceReason">Reason *</Label>
              <Textarea
                id="advanceReason"
                value={advanceForm.reason}
                onChange={(e) => setAdvanceForm({...advanceForm, reason: e.target.value})}
                placeholder="Enter reason for advance"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="installmentPlan">Installment Plan</Label>
              <select
                id="installmentPlan"
                value={advanceForm.installmentPlan}
                onChange={(e) => setAdvanceForm({...advanceForm, installmentPlan: e.target.value as 'full' | 'partial'})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="full">Full Deduction (Next Month)</option>
                <option value="partial">Partial Deduction (Monthly)</option>
              </select>
            </div>
            
            {advanceForm.installmentPlan === 'partial' && (
              <div className="space-y-2">
                <Label htmlFor="monthlyDeduction">Monthly Deduction Amount</Label>
                <Input
                  id="monthlyDeduction"
                  type="number"
                  value={advanceForm.monthlyDeduction}
                  onChange={(e) => setAdvanceForm({...advanceForm, monthlyDeduction: Number(e.target.value)})}
                  placeholder="Enter monthly deduction amount"
                />
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAdvanceDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddAdvance}>
              Add Advance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Process Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="max-w-[95vw] md:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Process Payment for {selectedStaff?.name}</DialogTitle>
            <DialogDescription>
              Enter payment details for the staff member
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="paymentMonth">Month</Label>
                <select
                  id="paymentMonth"
                  value={paymentForm.month}
                  onChange={(e) => setPaymentForm({...paymentForm, month: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="">Select Month</option>
                  {[
                    'January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'
                  ].map(month => {
                    const isPaid = selectedStaff?.payments.some(p => 
                      p.month === month && p.year === paymentForm.year
                    );
                    return (
                      <option 
                        key={month} 
                        value={month}
                        disabled={isPaid}
                        className={isPaid ? 'text-gray-400' : ''}
                      >
                        {month} {isPaid ? '(Already Paid)' : ''}
                      </option>
                    );
                  })}
                </select>
                {selectedStaff && (
                  <p className="text-xs text-gray-500">
                    {selectedStaff.payments.filter(p => p.year === paymentForm.year).length} of 12 months paid in {paymentForm.year}
                  </p>
                )}
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="paymentYear">Year</Label>
                <Input
                  id="paymentYear"
                  type="number"
                  value={paymentForm.year}
                  onChange={(e) => setPaymentForm({...paymentForm, year: e.target.value})}
                  placeholder="Enter year"
                  className="w-full"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="basicSalary">Basic Salary</Label>
              <Input
                id="basicSalary"
                type="number"
                value={paymentForm.basicSalary}
                onChange={(e) => setPaymentForm({...paymentForm, basicSalary: Number(e.target.value)})}
                placeholder="Enter basic salary"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="overtime">Overtime</Label>
                <Input
                  id="overtime"
                  type="number"
                  value={paymentForm.overtime}
                  onChange={(e) => setPaymentForm({...paymentForm, overtime: Number(e.target.value)})}
                  placeholder="Enter overtime amount"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="bonus">Bonus</Label>
                <Input
                  id="bonus"
                  type="number"
                  value={paymentForm.bonus}
                  onChange={(e) => setPaymentForm({...paymentForm, bonus: Number(e.target.value)})}
                  placeholder="Enter bonus amount"
                />
              </div>
            </div>
            
            {/* Advance Deduction Toggle */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="deductAdvances"
                  checked={paymentForm.deductAdvances}
                  onChange={(e) => setPaymentForm({...paymentForm, deductAdvances: e.target.checked})}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="deductAdvances" className="text-sm font-medium">
                  Deduct Advances from Salary
                </Label>
              </div>
              <p className="text-xs text-gray-600">
                {paymentForm.deductAdvances 
                  ? "Advances will be automatically deducted from the salary"
                  : "Advances will not be deducted from the salary"
                }
              </p>
            </div>
            
            {/* Calculation Preview */}
            {selectedStaff && (
              <div className="bg-gray-50 p-4 rounded-lg border">
                <h4 className="font-medium text-gray-900 mb-3">Salary Calculation Preview</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                    <span className="text-gray-600">Basic Salary:</span>
                    <span className="font-medium">₹{paymentForm.basicSalary.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                    <span className="text-gray-600">Overtime:</span>
                    <span className="font-medium">₹{paymentForm.overtime.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                    <span className="text-gray-600">Bonus:</span>
                    <span className="font-medium">₹{paymentForm.bonus.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                    <span className="text-gray-600">Gross Salary:</span>
                    <span className="font-medium">₹{(paymentForm.basicSalary + paymentForm.overtime + paymentForm.bonus).toLocaleString()}</span>
                  </div>
                  {paymentForm.deductAdvances && selectedStaff.advances.filter(adv => adv.status === 'active').length > 0 && (
                    <>
                      <div className="border-t pt-2 mt-2">
                        <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-orange-600">
                          <span>Advance Deduction:</span>
                          <span className="font-medium">-₹{selectedStaff.advances.filter(adv => adv.status === 'active').reduce((sum, adv) => {
                            if (adv.remainingAmount > 0) {
                              return sum + Math.min(adv.monthlyDeduction, adv.remainingAmount);
                            }
                            return sum;
                          }, 0).toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-lg font-bold text-green-600 border-t pt-2">
                        <span>Net Salary:</span>
                        <span>₹{((paymentForm.basicSalary + paymentForm.overtime + paymentForm.bonus) - selectedStaff.advances.filter(adv => adv.status === 'active').reduce((sum, adv) => {
                          if (adv.remainingAmount > 0) {
                            return sum + Math.min(adv.monthlyDeduction, adv.remainingAmount);
                          }
                          return sum;
                        }, 0)).toLocaleString()}</span>
                      </div>
                    </>
                  )}
                  {!paymentForm.deductAdvances && (
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-lg font-bold text-green-600 border-t pt-2">
                      <span>Net Salary:</span>
                      <span>₹{(paymentForm.basicSalary + paymentForm.overtime + paymentForm.bonus).toLocaleString()}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {selectedStaff && selectedStaff.advances.filter(adv => adv.status === 'active').length > 0 && paymentForm.deductAdvances && (
              <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
                <p className="text-sm text-yellow-800">
                  <strong>Note:</strong> This staff member has active advances that will be automatically deducted from the salary.
                </p>
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleProcessPayment}>
              Process Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Payment Dialog */}
      <Dialog open={showBulkPaymentDialog} onOpenChange={setShowBulkPaymentDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bulk Payment Processing</DialogTitle>
            <DialogDescription>
              Process payments for multiple staff members at once
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <p className="text-sm text-blue-800">
                <strong>Info:</strong> This will process payments for all active staff members using their basic salary. 
                Advances will be automatically deducted where applicable.
              </p>
            </div>
            
            <div className="space-y-2">
              <Label>Staff Members to Process:</Label>
              <div className="max-h-60 overflow-y-auto border rounded-lg p-3">
                {staffMembers.filter(staff => staff.status === 'active').map(staff => (
                  <div key={staff.id} className="flex items-center justify-between py-2 border-b last:border-b-0">
                    <div>
                      <p className="font-medium">{staff.name}</p>
                      <p className="text-sm text-gray-600">{staff.role} - ₹{staff.basicSalary.toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">
                        Advances: ₹{staff.advances.filter(adv => adv.status === 'active').reduce((sum, adv) => sum + adv.remainingAmount, 0).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkPaymentDialog(false)}>
              Cancel
            </Button>
            <Button onClick={() => handleBulkPayment(staffMembers.filter(staff => staff.status === 'active').map(staff => staff.id))}>
              Process Bulk Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment History Dialog */}
      <Dialog open={showPaymentHistoryDialog} onOpenChange={setShowPaymentHistoryDialog}>
        <DialogContent className="max-w-[95vw] md:max-w-4xl max-h-[90vh] overflow-hidden">
          <DialogHeader>
            <DialogTitle>Payment History - {selectedStaff?.name}</DialogTitle>
            <DialogDescription>
              View all payment records for this staff member
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            {selectedStaff && (
              <>
                {/* Staff Summary */}
                <div className="bg-gray-50 p-4 rounded-lg border">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-gray-600">Total Payments</p>
                      <p className="font-medium text-lg">{selectedStaff.payments.length}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Total Paid</p>
                      <p className="font-medium text-lg text-green-600">₹{selectedStaff.payments.reduce((sum, p) => sum + p.netSalary, 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Total Advances</p>
                      <p className="font-medium text-lg text-orange-600">₹{selectedStaff.advances.reduce((sum, adv) => sum + adv.remainingAmount, 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Current Status</p>
                      <p className="font-medium text-lg">{selectedStaff.status}</p>
                    </div>
                  </div>
                </div>

                {/* Payment Records Table */}
                {selectedStaff.payments.length > 0 ? (
                  <div className="space-y-3">
                    <h4 className="font-medium text-gray-900">Payment Records</h4>
                    <div className="border rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-4 py-3 border-b sticky top-0">
                        <div className="grid grid-cols-7 gap-4 text-sm font-medium text-gray-700">
                          <div>Month/Year</div>
                          <div>Basic Salary</div>
                          <div>Overtime</div>
                          <div>Bonus</div>
                          <div>Advance Deduction</div>
                          <div>Net Salary</div>
                          <div>Actions</div>
                        </div>
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        {selectedStaff.payments
                          .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
                          .map((payment) => (
                            <div key={payment.id} className="px-4 py-3 border-b last:border-b-0 hover:bg-gray-50">
                              <div className="grid grid-cols-7 gap-4 text-sm">
                                <div className="font-medium">
                                  {payment.month} {payment.year}
                                  <p className="text-xs text-gray-500">{new Date(payment.paymentDate).toLocaleDateString()}</p>
                                </div>
                                <div>₹{payment.basicSalary.toLocaleString()}</div>
                                <div>₹{payment.overtime.toLocaleString()}</div>
                                <div>₹{payment.bonus.toLocaleString()}</div>
                                <div className="text-orange-600">-₹{payment.advanceDeduction.toLocaleString()}</div>
                                <div className="font-medium text-green-600">₹{payment.netSalary.toLocaleString()}</div>
                                <div>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => generatePayslip(selectedStaff, payment)}
                                    className="flex items-center gap-1"
                                  >
                                    <Receipt className="h-3 w-3" />
                                    Payslip
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <FileText className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No Payment Records</h3>
                    <p className="text-gray-600">This staff member hasn't received any payments yet.</p>
                  </div>
                )}

                {/* Advance Records */}
                {selectedStaff.advances.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="font-medium text-gray-900">Advance Records</h4>
                    <div className="border rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-4 py-3 border-b sticky top-0">
                        <div className="grid grid-cols-6 gap-4 text-sm font-medium text-gray-700">
                          <div>Date</div>
                          <div>Amount</div>
                          <div>Reason</div>
                          <div>Plan</div>
                          <div>Remaining</div>
                          <div>Status</div>
                        </div>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {selectedStaff.advances.map((advance) => (
                          <div key={advance.id} className="px-4 py-3 border-b last:border-b-0 hover:bg-gray-50">
                            <div className="grid grid-cols-6 gap-4 text-sm">
                              <div>{new Date(advance.date).toLocaleDateString()}</div>
                              <div className="font-medium">₹{advance.amount.toLocaleString()}</div>
                              <div className="truncate" title={advance.reason}>{advance.reason}</div>
                              <div className="capitalize">{advance.installmentPlan}</div>
                              <div className={advance.remainingAmount > 0 ? 'text-orange-600' : 'text-green-600'}>
                                ₹{advance.remainingAmount.toLocaleString()}
                              </div>
                              <div>
                                <Badge className={advance.status === 'active' ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800'}>
                                  {advance.status}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentHistoryDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog 
        open={showDeleteConfirmDialog} 
        onOpenChange={(open) => {
          if (!open) {
            setShowDeleteConfirmDialog(false);
            setStaffToDelete(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {staffToDelete?.name}? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowDeleteConfirmDialog(false);
                setStaffToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDeleteStaff}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StaffManagement;
