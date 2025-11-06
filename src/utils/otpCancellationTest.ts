// Test utility for OTP cancellation flow
// This file helps verify that the OTP cancellation system is working correctly

import { otpService } from '../services/otpService';
import { emailService } from '../services/emailService';
import { adminEmailConfig } from '../utils/adminEmailConfig';

export interface TestResult {
  testName: string;
  success: boolean;
  error?: string;
  details?: any;
}

export class OTPCancellationTest {
  private results: TestResult[] = [];

  async runAllTests(): Promise<TestResult[]> {
    this.results = [];
    
    console.log('🧪 Starting OTP Cancellation Tests...');
    
    await this.testOTPService();
    await this.testEmailService();
    await this.testAdminEmailConfig();
    await this.testIntegration();
    
    console.log('✅ OTP Cancellation Tests Complete');
    return this.results;
  }

  private async testOTPService(): Promise<void> {
    console.log('🔍 Testing OTP Service...');
    
    try {
      // Test OTP generation
      const otpResult = otpService.generateOTPForCancellation('TEST_TABLE', 'TEST_KOT_001', 'Test Customer');
      
      if (otpResult.success) {
        this.addResult('OTP Generation', true, 'OTP generated successfully', { otp: otpResult.otp });
        
        // Test OTP validation
        const validationResult = otpService.validateOTP('TEST_TABLE', 'TEST_KOT_001', otpResult.otp);
        
        if (validationResult.success) {
          this.addResult('OTP Validation', true, 'OTP validated successfully');
        } else {
          this.addResult('OTP Validation', false, validationResult.error);
        }
      } else {
        this.addResult('OTP Generation', false, otpResult.error);
      }
    } catch (error) {
      this.addResult('OTP Service', false, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private async testEmailService(): Promise<void> {
    console.log('🔍 Testing Email Service...');
    
    try {
      // Test email configuration
      const isConfigured = emailService.isEmailConfigured();
      
      if (isConfigured) {
        this.addResult('Email Configuration', true, 'Email service is configured');
        
        // Test OTP email sending (fallback)
        const emailResult = await emailService.sendOTPEmailFallback({
          to: ['test@example.com'],
          subject: 'Test OTP',
          otp: '123456',
          tableId: 'TEST_TABLE',
          kotNumber: 'TEST_KOT_001'
        });
        
        if (emailResult.success) {
          this.addResult('Email Sending', true, 'OTP email sent successfully (fallback)');
        } else {
          this.addResult('Email Sending', false, emailResult.error);
        }
      } else {
        this.addResult('Email Configuration', false, 'Email service not configured');
      }
    } catch (error) {
      this.addResult('Email Service', false, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private async testAdminEmailConfig(): Promise<void> {
    console.log('🔍 Testing Admin Email Config...');
    
    try {
      // Test adding admin email
      const addResult = adminEmailConfig.addAdminEmail('test@example.com', 'Test Admin');
      
      if (addResult.success) {
        this.addResult('Add Admin Email', true, 'Admin email added successfully');
        
        // Test getting active admin emails
        const activeEmails = adminEmailConfig.getActiveAdminEmails();
        
        if (activeEmails.length > 0) {
          this.addResult('Get Active Emails', true, `Found ${activeEmails.length} active admin emails`);
        } else {
          this.addResult('Get Active Emails', false, 'No active admin emails found');
        }
        
        // Test removing admin email
        const allEmails = adminEmailConfig.getAllAdminEmails();
        if (allEmails.length > 0) {
          const removeResult = adminEmailConfig.removeAdminEmail(allEmails[0].id);
          
          if (removeResult.success) {
            this.addResult('Remove Admin Email', true, 'Admin email removed successfully');
          } else {
            this.addResult('Remove Admin Email', false, removeResult.error);
          }
        }
      } else {
        this.addResult('Add Admin Email', false, addResult.error);
      }
    } catch (error) {
      this.addResult('Admin Email Config', false, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private async testIntegration(): Promise<void> {
    console.log('🔍 Testing Integration...');
    
    try {
      // Test complete flow simulation
      const tableId = 'INTEGRATION_TEST_TABLE';
      const kotNumber = 'INTEGRATION_TEST_KOT';
      const customerName = 'Integration Test Customer';
      
      // Step 1: Generate OTP
      const otpResult = otpService.generateOTPForCancellation(tableId, kotNumber, customerName);
      
      if (!otpResult.success) {
        this.addResult('Integration - OTP Generation', false, otpResult.error);
        return;
      }
      
      // Step 2: Simulate email sending
      const adminEmails = adminEmailConfig.getActiveAdminEmails();
      if (adminEmails.length === 0) {
        // Add a test admin email
        adminEmailConfig.addAdminEmail('integration@example.com', 'Integration Test Admin');
      }
      
      const emailResult = await emailService.sendOTPEmailFallback({
        to: adminEmailConfig.getActiveAdminEmails(),
        subject: `OTP for Order Cancellation - Table ${tableId}`,
        otp: otpResult.otp,
        tableId,
        kotNumber,
        customerName
      });
      
      if (!emailResult.success) {
        this.addResult('Integration - Email Sending', false, emailResult.error);
        return;
      }
      
      // Step 3: Validate OTP
      const validationResult = otpService.validateOTP(tableId, kotNumber, otpResult.otp);
      
      if (validationResult.success) {
        this.addResult('Integration - Complete Flow', true, 'Complete OTP cancellation flow works correctly');
      } else {
        this.addResult('Integration - OTP Validation', false, validationResult.error);
      }
      
    } catch (error) {
      this.addResult('Integration', false, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private addResult(testName: string, success: boolean, error?: string, details?: any): void {
    this.results.push({
      testName,
      success,
      error,
      details
    });
  }

  getResults(): TestResult[] {
    return this.results;
  }

  getSummary(): { total: number; passed: number; failed: number } {
    const total = this.results.length;
    const passed = this.results.filter(r => r.success).length;
    const failed = total - passed;
    
    return { total, passed, failed };
  }
}

// Export test instance
export const otpCancellationTest = new OTPCancellationTest();

// Quick test function for console
export const runQuickTest = async () => {
  console.log('🚀 Running Quick OTP Cancellation Test...');
  const test = new OTPCancellationTest();
  const results = await test.runAllTests();
  const summary = test.getSummary();
  
  console.log('📊 Test Summary:', summary);
  console.log('📋 Detailed Results:', results);
  
  return { results, summary };
};
