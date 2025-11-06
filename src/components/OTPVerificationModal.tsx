import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { AlertCircle, CheckCircle, Loader2, Mail, Shield } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';
import { otpService } from '../services/otpService';
import { emailService } from '../services/emailService';
import { adminEmailConfig } from '../utils/adminEmailConfig';

interface OTPVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  tableId: string;
  kotNumber: string;
  customerName?: string;
  otpAlreadySent?: boolean; // New prop to indicate OTP was already sent
}

const OTPVerificationModal: React.FC<OTPVerificationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  tableId,
  kotNumber,
  customerName,
  otpAlreadySent = false
}) => {
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingOTP, setIsGeneratingOTP] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState(3);
  const [otpGenerated, setOtpGenerated] = useState(false);
  const [localAttempts, setLocalAttempts] = useState(3); // For admin order taking flow

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setOtp('');
      setError('');
      setSuccess(false);
      setOtpGenerated(otpAlreadySent); // Set based on prop
      setLocalAttempts(3); // Reset local attempts
      setRemainingAttempts(3);
    }
  }, [isOpen, otpAlreadySent]);

  // Update remaining attempts when OTP is generated
  useEffect(() => {
    if (otpGenerated) {
      // For admin order taking flow, start with 3 attempts
      if (otpAlreadySent) {
        setRemainingAttempts(3);
      } else {
        const attempts = otpService.getRemainingAttempts(tableId, kotNumber);
        setRemainingAttempts(attempts);
      }
    }
  }, [otpGenerated, tableId, kotNumber, otpAlreadySent]);

  const handleGenerateOTP = async () => {
    setIsGeneratingOTP(true);
    setError('');

    try {
      // Check if email service is configured
      if (!emailService.isEmailConfigured()) {
        setError('Email service not configured. Please configure admin email settings first.');
        setIsGeneratingOTP(false);
        return;
      }

      // Get active admin emails
      const adminEmails = adminEmailConfig.getActiveAdminEmails();
      if (adminEmails.length === 0) {
        setError('No admin emails configured. Please add admin emails first.');
        setIsGeneratingOTP(false);
        return;
      }

      // Generate OTP
      const otpResult = otpService.generateOTPForCancellation(tableId, kotNumber, customerName);
      
      if (!otpResult.success) {
        setError(otpResult.error || 'Failed to generate OTP');
        setIsGeneratingOTP(false);
        return;
      }

      // Send OTP via email
      const emailResult = await emailService.sendOTPEmailFallback({
        to: adminEmails,
        subject: `OTP for Order Cancellation - Table ${tableId}`,
        otp: otpResult.otp,
        tableId,
        kotNumber,
        customerName
      });

      if (!emailResult.success) {
        setError(`Failed to send OTP: ${emailResult.error}`);
        setIsGeneratingOTP(false);
        return;
      }

      setOtpGenerated(true);
      setLocalAttempts(3); // Reset attempts when resending
      setRemainingAttempts(3);
      console.log(`✅ OTP generated and sent to ${adminEmails.length} admin emails`);
      
    } catch (error) {
      console.error('❌ Error generating OTP:', error);
      setError('Failed to generate OTP. Please try again.');
    } finally {
      setIsGeneratingOTP(false);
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

    setIsLoading(true);
    setError('');

    try {
      // Check if this is from admin order taking flow (OTP stored in pendingCancellation)
      const pendingCancellation = localStorage.getItem('pendingCancellation');
      let isValidOTP = false;
      
      if (pendingCancellation) {
        const cancellationData = JSON.parse(pendingCancellation);
        if (cancellationData.tableId === tableId && cancellationData.otp === otp) {
          isValidOTP = true;
        }
      }
      
      // If not found in pendingCancellation, try the OTP service
      if (!isValidOTP) {
        const result = otpService.validateOTP(tableId, kotNumber, otp);
        isValidOTP = result.success;
      }
      
      if (isValidOTP) {
        setSuccess(true);
        console.log('✅ OTP verified successfully');
        
        // Wait a moment to show success state
        setTimeout(() => {
          onSuccess();
        }, 1000);
      } else {
        setError('Invalid OTP');
        
        // Handle attempts for admin order taking flow
        if (otpAlreadySent) {
          const newAttempts = localAttempts - 1;
          setLocalAttempts(newAttempts);
          setRemainingAttempts(newAttempts);
          
          if (newAttempts <= 0) {
            setError('Maximum attempts reached. Please contact admin.');
          }
        } else {
          const attempts = otpService.getRemainingAttempts(tableId, kotNumber);
          setRemainingAttempts(attempts);
        }
      }
    } catch (error) {
      console.error('❌ Error verifying OTP:', error);
      setError('Failed to verify OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOTPChange = (value: string) => {
    // Only allow digits and limit to 6 characters
    const numericValue = value.replace(/\D/g, '').slice(0, 6);
    setOtp(numericValue);
    setError('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && otp.length === 6 && !isLoading) {
      handleVerifyOTP();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-orange-600" />
            OTP Verification Required
          </DialogTitle>
          <DialogDescription>
            To cancel this order, you need to verify with an OTP that will be sent to admin emails.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Order Info */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <div className="text-sm text-gray-600">
              <div><strong>Table:</strong> {tableId}</div>
              <div><strong>KOT Number:</strong> {kotNumber}</div>
              {customerName && <div><strong>Customer:</strong> {customerName}</div>}
            </div>
          </div>

          {/* Generate OTP Section */}
          {!otpGenerated && (
            <div className="space-y-3">
              <div className="text-center">
                <Mail className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                <p className="text-sm text-gray-600">
                  Generate and send OTP to admin emails
                </p>
              </div>
              
              <Button
                onClick={handleGenerateOTP}
                disabled={isGeneratingOTP}
                className="w-full bg-orange-600 hover:bg-orange-700"
              >
                {isGeneratingOTP ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating OTP...
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4 mr-2" />
                    Generate & Send OTP
                  </>
                )}
              </Button>
            </div>
          )}

          {/* OTP Input Section */}
          {otpGenerated && (
            <div className="space-y-3">
              <div className="text-center">
                <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
                <p className="text-sm text-gray-600">
                  OTP sent to admin emails. Please enter the 6-digit code below.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="otp">Enter OTP</Label>
                <Input
                  id="otp"
                  type="text"
                  value={otp}
                  onChange={(e) => handleOTPChange(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="000000"
                  className="text-center text-lg tracking-widest"
                  maxLength={6}
                  disabled={isLoading}
                />
                <div className="text-xs text-gray-500 text-center">
                  {remainingAttempts} attempts remaining
                </div>
              </div>

              <Button
                onClick={handleVerifyOTP}
                disabled={otp.length !== 6 || isLoading || remainingAttempts === 0}
                className="w-full bg-orange-600 hover:bg-orange-700"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <Shield className="h-4 w-4 mr-2" />
                    Verify OTP
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Success State */}
          {success && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                OTP verified successfully! Proceeding with cancellation...
              </AlertDescription>
            </Alert>
          )}

          {/* Error State */}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1"
              disabled={isLoading || isGeneratingOTP}
            >
              Cancel
            </Button>
            {otpGenerated && !success && (
              <Button
                variant="outline"
                onClick={handleGenerateOTP}
                disabled={isGeneratingOTP || isLoading}
                className="flex-1"
              >
                Resend OTP
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OTPVerificationModal;
