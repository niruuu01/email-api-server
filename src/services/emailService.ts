// Email service for sending OTPs to admin emails
// Uses Gmail SMTP for sending emails

interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string; // App password for Gmail
  };
}

interface OTPEmailData {
  to: string[];
  subject: string;
  otp: string;
  tableId: string;
  kotNumber: string;
  customerName?: string;
}

class EmailService {
  private config: EmailConfig | null = null;
  private isConfigured = false;

  constructor() {
    this.loadConfig();
  }

  private loadConfig() {
    try {
      const config = localStorage.getItem('emailConfig');
      if (config) {
        this.config = JSON.parse(config);
        this.isConfigured = true;
        console.log('✅ Email service configured');
      } else {
        console.log('⚠️ Email service not configured');
      }
    } catch (error) {
      console.error('❌ Error loading email config:', error);
    }
  }

  public setConfig(config: EmailConfig) {
    this.config = config;
    this.isConfigured = true;
    localStorage.setItem('emailConfig', JSON.stringify(config));
    console.log('✅ Email configuration saved');
  }

  public isEmailConfigured(): boolean {
    return this.isConfigured && this.config !== null;
  }

  public async sendOTPEmail(emailData: OTPEmailData): Promise<{ success: boolean; error?: string }> {
    if (!this.isConfigured || !this.config) {
      return { success: false, error: 'Email service not configured' };
    }

    try {
      // For now, we'll use a simple approach with fetch to a backend endpoint
      // In a real implementation, you'd need a backend service to handle SMTP
      const response = await fetch('/api/send-otp-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          config: this.config,
          emailData
        })
      });

      if (response.ok) {
        return { success: true };
      } else {
        const error = await response.text();
        return { success: false, error };
      }
    } catch (error) {
      console.error('❌ Error sending OTP email:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  // Fallback method for development/testing
  public async sendOTPEmailFallback(emailData: OTPEmailData): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.isConfigured || !this.config) {
        return { success: false, error: 'Email service not configured' };
      }

      // Check if we're running in Electron
      if (window.electronAPI && typeof window.electronAPI.invoke === 'function') {
        console.log('🔍 Using Electron IPC for OTP email');
        // Use Electron IPC to send OTP emails
        const result = await window.electronAPI.invoke('send-otp-email', {
          config: this.config,
          emailData
        });
        
        if (result.success) {
          console.log('✅ OTP email sent successfully to admin emails via Electron');
          return { success: true };
        } else {
          console.error('❌ Failed to send OTP email via Electron:', result.error);
          return { success: false, error: result.error };
        }
      } else {
        console.log('🔍 Electron API not available, falling back to HTTP');
        // Fallback for web/mobile: use configurable API base rather than hardcoded localhost
        const base = this.getEmailApiBase();
        const reachable = await this.pingEmailApi(base);
        if (!reachable) {
          const msg = `Email API not reachable at ${base}. On Android, set Settings → Email API Base to your computer's IP (e.g., http://192.168.X.X:3001) and start the server: npm run server:start.`;
          console.error('❌', msg);
          return { success: false, error: msg };
        }
        const response = await fetch(`${base}/api/send-otp-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            config: this.config,
            emailData
          })
        });

        if (response.ok) {
          console.log('✅ OTP email sent successfully to admin emails');
          return { success: true };
        } else {
          const error = await response.text();
          console.error('❌ Failed to send OTP email:', error);
          return { success: false, error };
        }
      }
    } catch (error) {
      console.error('❌ Error sending OTP email:', error);
      return { 
        success: false, 
        error: 'Failed to send OTP email. Please check your email configuration.' 
      };
    }
  }

  public async sendTestEmail(to: string): Promise<{ success: boolean; error?: string }> {
    if (!this.isConfigured || !this.config) {
      return { success: false, error: 'Email service not configured' };
    }

    try {
      // For now, we'll use a simple approach with fetch to a backend endpoint
      // In a real implementation, you'd need a backend service to handle SMTP
      const response = await fetch('/api/send-test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          config: this.config,
          to: to,
          subject: 'Zaika - Email Configuration Test',
          body: `
Hello,

This is a test email to confirm that your email configuration is working correctly.

Your Gmail SMTP settings have been successfully configured for the Zaika Restaurant Management System.

This means:
✅ OTP emails will be sent to admin emails when staff requests order cancellations
✅ Email notifications are ready for your restaurant operations

If you received this email, your configuration is working perfectly!

Best regards,
Zaika Restaurant Management System
          `
        })
      });

      if (response.ok) {
        return { success: true };
      } else {
        const error = await response.text();
        return { success: false, error };
      }
    } catch (error) {
      console.error('❌ Error sending test email:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  // Fallback method for development/testing
  public async sendTestEmailFallback(to: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.isConfigured || !this.config) {
        return { success: false, error: 'Email service not configured' };
      }

      // Debug Electron API availability
      console.log('🔍 Debug - window.electronAPI:', window.electronAPI);
      console.log('🔍 Debug - typeof window.electronAPI.invoke:', typeof window.electronAPI?.invoke);

      // Check if we're running in Electron
      if (window.electronAPI && typeof window.electronAPI.invoke === 'function') {
        console.log('🔍 Using Electron IPC for test email');
        // Use Electron IPC to send test emails
        const result = await window.electronAPI.invoke('send-test-email', {
          config: this.config,
          to: to,
          subject: 'Zaika - Email Configuration Test',
          body: 'Test email to confirm email configuration is working'
        });
        
        if (result.success) {
          console.log('✅ Test email sent successfully to:', to, 'via Electron');
          return { success: true };
        } else {
          console.error('❌ Failed to send test email via Electron:', result.error);
          return { success: false, error: result.error };
        }
      } else {
        console.log('🔍 Electron API not available, falling back to HTTP');
        // Fallback for web/mobile: use configurable API base rather than hardcoded localhost
        const base = this.getEmailApiBase();
        const reachable = await this.pingEmailApi(base);
        if (!reachable) {
          const msg = `Email API not reachable at ${base}. On Android, set Settings → Email API Base to your computer's IP (e.g., http://192.168.X.X:3001) and start the server: npm run server:start.`;
          console.error('❌', msg);
          return { success: false, error: msg };
        }
        const response = await fetch(`${base}/api/send-test-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            config: this.config,
            to: to,
            subject: 'Zaika - Email Configuration Test',
            body: 'Test email to confirm email configuration is working'
          })
        });

        if (response.ok) {
          console.log('✅ Test email sent successfully to:', to);
          return { success: true };
        } else {
          const error = await response.text();
          console.error('❌ Failed to send test email:', error);
          return { success: false, error };
        }
      }
    } catch (error) {
      console.error('❌ Error sending test email:', error);
      return { 
        success: false, 
        error: 'Failed to send test email. Please check your email configuration.' 
      };
    }
  }

  // Ping the email API base to verify reachability
  private async pingEmailApi(base: string): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${base}/health`, { cache: 'no-store', signal: controller.signal });
      clearTimeout(timeout);
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  // Determine the base URL for the email API. Priority:
  // 1) Local storage key 'emailApiBase' (user-configurable)
  // 2) Env var VITE_EMAIL_API_BASE (from .env at build/runtime)
  // 3) Fallback to http://localhost:3001 for local desktop dev
  private getEmailApiBase(): string {
    try {
      const stored = localStorage.getItem('emailApiBase');
      if (stored && stored.trim().length > 0) return stored.trim();
    } catch {}

    const envBase = (import.meta as any)?.env?.VITE_EMAIL_API_BASE;
    if (envBase && typeof envBase === 'string' && envBase.trim().length > 0) {
      return envBase.trim();
    }

    return 'http://localhost:3001';
  }

  public getConfig(): EmailConfig | null {
    return this.config;
  }

  public clearConfig() {
    this.config = null;
    this.isConfigured = false;
    localStorage.removeItem('emailConfig');
    console.log('✅ Email configuration cleared');
  }
}

// Export singleton instance
export const emailService = new EmailService();

// Export types
export type { EmailConfig, OTPEmailData };
