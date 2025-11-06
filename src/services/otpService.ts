// OTP service for generating, storing, and validating 6-digit OTPs
// Stores OTPs in JSON file format

interface OTPData {
  otp: string;
  tableId: string;
  kotNumber: string;
  customerName?: string;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
  isValid: boolean;
}

interface OTPValidationResult {
  success: boolean;
  error?: string;
  otpData?: OTPData;
}

class OTPService {
  private otpStorage: OTPData[] = [];
  private readonly maxAttempts = 3;
  private readonly otpLength = 6;

  constructor() {
    this.loadOTPStorage();
  }

  private loadOTPStorage() {
    try {
      const stored = localStorage.getItem('otpStorage');
      if (stored) {
        this.otpStorage = JSON.parse(stored);
        // Clean up expired OTPs (older than 24 hours)
        this.cleanupExpiredOTPs();
      }
    } catch (error) {
      console.error('❌ Error loading OTP storage:', error);
      this.otpStorage = [];
    }
  }

  private saveOTPStorage() {
    try {
      localStorage.setItem('otpStorage', JSON.stringify(this.otpStorage));
    } catch (error) {
      console.error('❌ Error saving OTP storage:', error);
    }
  }

  private cleanupExpiredOTPs() {
    const now = Date.now();
    const twentyFourHours = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
    
    this.otpStorage = this.otpStorage.filter(otp => {
      const isExpired = (now - otp.createdAt) > twentyFourHours;
      if (isExpired) {
        console.log(`🧹 Cleaning up expired OTP for table ${otp.tableId}`);
      }
      return !isExpired;
    });
    
    this.saveOTPStorage();
  }

  private generateOTP(): string {
    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    console.log(`🔐 Generated OTP: ${otp}`);
    return otp;
  }

  public generateOTPForCancellation(
    tableId: string, 
    kotNumber: string, 
    customerName?: string
  ): { otp: string; success: boolean; error?: string } {
    try {
      // Check if there's already a valid OTP for this table
      const existingOTP = this.otpStorage.find(
        otp => otp.tableId === tableId && otp.kotNumber === kotNumber && otp.isValid
      );

      if (existingOTP) {
        console.log(`⚠️ OTP already exists for table ${tableId}, KOT ${kotNumber}`);
        return {
          otp: existingOTP.otp,
          success: true,
          error: 'OTP already exists for this table'
        };
      }

      // Generate new OTP
      const otp = this.generateOTP();
      
      // Create OTP data
      const otpData: OTPData = {
        otp,
        tableId,
        kotNumber,
        customerName,
        createdAt: Date.now(),
        attempts: 0,
        maxAttempts: this.maxAttempts,
        isValid: true
      };

      // Store OTP
      this.otpStorage.push(otpData);
      this.saveOTPStorage();

      console.log(`✅ OTP generated and stored for table ${tableId}, KOT ${kotNumber}`);
      
      return {
        otp,
        success: true
      };
    } catch (error) {
      console.error('❌ Error generating OTP:', error);
      return {
        otp: '',
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public validateOTP(
    tableId: string, 
    kotNumber: string, 
    enteredOTP: string
  ): OTPValidationResult {
    try {
      // Find the OTP for this table and KOT
      const otpData = this.otpStorage.find(
        otp => otp.tableId === tableId && otp.kotNumber === kotNumber && otp.isValid
      );

      if (!otpData) {
        return {
          success: false,
          error: 'No valid OTP found for this table'
        };
      }

      // Check if max attempts exceeded
      if (otpData.attempts >= otpData.maxAttempts) {
        return {
          success: false,
          error: 'Maximum OTP attempts exceeded. Please generate a new OTP.'
        };
      }

      // Increment attempts
      otpData.attempts++;
      this.saveOTPStorage();

      // Validate OTP
      if (otpData.otp === enteredOTP) {
        // Mark OTP as used (invalid)
        otpData.isValid = false;
        this.saveOTPStorage();
        
        console.log(`✅ OTP validated successfully for table ${tableId}`);
        return {
          success: true,
          otpData
        };
      } else {
        const remainingAttempts = otpData.maxAttempts - otpData.attempts;
        return {
          success: false,
          error: `Invalid OTP. ${remainingAttempts} attempts remaining.`
        };
      }
    } catch (error) {
      console.error('❌ Error validating OTP:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public getOTPData(tableId: string, kotNumber: string): OTPData | null {
    return this.otpStorage.find(
      otp => otp.tableId === tableId && otp.kotNumber === kotNumber && otp.isValid
    ) || null;
  }

  public invalidateOTP(tableId: string, kotNumber: string): boolean {
    try {
      const otpData = this.otpStorage.find(
        otp => otp.tableId === tableId && otp.kotNumber === kotNumber && otp.isValid
      );

      if (otpData) {
        otpData.isValid = false;
        this.saveOTPStorage();
        console.log(`✅ OTP invalidated for table ${tableId}, KOT ${kotNumber}`);
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ Error invalidating OTP:', error);
      return false;
    }
  }

  public getRemainingAttempts(tableId: string, kotNumber: string): number {
    const otpData = this.otpStorage.find(
      otp => otp.tableId === tableId && otp.kotNumber === kotNumber && otp.isValid
    );

    if (!otpData) return 0;
    return Math.max(0, otpData.maxAttempts - otpData.attempts);
  }

  public getAllOTPs(): OTPData[] {
    return [...this.otpStorage];
  }

  public clearAllOTPs(): void {
    this.otpStorage = [];
    this.saveOTPStorage();
    console.log('✅ All OTPs cleared');
  }
}

// Export singleton instance
export const otpService = new OTPService();

// Export types
export type { OTPData, OTPValidationResult };
