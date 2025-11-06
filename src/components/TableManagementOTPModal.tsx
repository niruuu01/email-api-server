import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertCircle, CheckCircle, XCircle } from 'lucide-react';
import { otpService } from '@/services/otpService';

interface TableManagementOTPModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onClose: () => void;
  onResendOTP: () => void;
  tableId: string;
  kotNumber: string;
  customerName?: string;
  reason?: string;
}

export const TableManagementOTPModal: React.FC<TableManagementOTPModalProps> = ({
  isOpen,
  onSuccess,
  onClose,
  onResendOTP,
  tableId,
  kotNumber,
  customerName,
  reason
}) => {
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [isLocked, setIsLocked] = useState(false);

  const maxAttempts = 3;

  useEffect(() => {
    if (isOpen) {
      setOtp('');
      setError('');
      setAttempts(0);
      setIsLocked(false);
      setIsResending(false);
    }
  }, [isOpen]);

  const handleResendOTP = async () => {
    setIsResending(true);
    setError('');
    
    try {
      await onResendOTP();
    } catch (error) {
      console.error('Error resending OTP:', error);
      setError('Failed to resend OTP. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (!otp.trim()) {
      setError('Please enter the OTP');
      return;
    }

    if (otp.length !== 6) {
      setError('OTP must be 6 digits');
      return;
    }

    setIsVerifying(true);
    setError('');

    try {
      // Get the stored OTP from localStorage
      const pendingCancellation = localStorage.getItem('pendingCancellation');
      if (!pendingCancellation) {
        setError('No pending cancellation found. Please start the cancellation process again.');
        return;
      }

      const cancellationData = JSON.parse(pendingCancellation);
      const storedOTP = cancellationData.otp;
      
      if (otp === storedOTP) {
        // OTP is valid, proceed with cancellation
        onSuccess();
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        
        if (newAttempts >= maxAttempts) {
          setIsLocked(true);
          setError('Maximum attempts reached. Please contact admin.');
        } else {
          setError(`Invalid OTP. ${maxAttempts - newAttempts} attempts remaining.`);
        }
      }
    } catch (error) {
      console.error('Error verifying OTP:', error);
      setError('Error verifying OTP. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isVerifying && !isLocked) {
      handleVerifyOTP();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-orange-500" />
            OTP Verification Required
          </DialogTitle>
          <DialogDescription>
            Please enter the OTP sent to admin emails to complete the order cancellation.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="bg-gray-50 p-3 rounded-lg">
            <div className="text-sm text-gray-600">
              <div><strong>Table:</strong> {tableId}</div>
              <div><strong>KOT Number:</strong> {kotNumber}</div>
              {customerName && <div><strong>Customer:</strong> {customerName}</div>}
              {reason && <div><strong>Reason:</strong> {reason}</div>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="otp-input">
              Enter 6-digit OTP <span className="text-red-500">*</span>
            </Label>
            <Input
              id="otp-input"
              type="text"
              placeholder="000000"
              value={otp}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                setOtp(value);
                setError('');
              }}
              onKeyDown={handleKeyPress}
              className="text-center text-2xl tracking-widest"
              disabled={isVerifying || isLocked}
              maxLength={6}
            />
            {error && (
              <div className="flex items-center gap-2 text-sm text-red-600">
                <XCircle className="h-4 w-4" />
                {error}
              </div>
            )}
            {attempts > 0 && !isLocked && (
              <p className="text-sm text-orange-600">
                Attempts: {attempts}/{maxAttempts}
              </p>
            )}
          </div>

          {isLocked && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <div className="flex items-center gap-2 text-red-800">
                <XCircle className="h-4 w-4" />
                <span className="text-sm font-medium">Account Locked</span>
              </div>
              <p className="text-sm text-red-600 mt-1">
                Too many failed attempts. Please contact the admin for assistance.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-between">
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isVerifying || isResending}
            >
              Close
            </Button>
            <Button
              variant="outline"
              onClick={handleResendOTP}
              disabled={isVerifying || isResending || isLocked}
            >
              {isResending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600 mr-2"></div>
                  Resending...
                </>
              ) : (
                'Resend OTP'
              )}
            </Button>
          </div>
          <Button
            onClick={handleVerifyOTP}
            disabled={!otp.trim() || otp.length !== 6 || isVerifying || isLocked}
            className="bg-orange-500 hover:bg-orange-600"
          >
            {isVerifying ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Verifying...
              </>
            ) : (
              <>
                <CheckCircle className="h-4 w-4 mr-2" />
                Verify OTP
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
