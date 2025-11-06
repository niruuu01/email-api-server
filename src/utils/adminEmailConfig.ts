// Admin email configuration management
// Stores admin emails in JSON format

interface AdminEmail {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  addedAt: number;
}

interface AdminEmailConfig {
  emails: AdminEmail[];
  lastUpdated: number;
}

class AdminEmailConfigManager {
  private config: AdminEmailConfig = {
    emails: [],
    lastUpdated: Date.now()
  };

  constructor() {
    this.loadConfig();
  }

  private loadConfig() {
    try {
      const stored = localStorage.getItem('adminEmailConfig');
      if (stored) {
        this.config = JSON.parse(stored);
        console.log(`✅ Loaded ${this.config.emails.length} admin emails`);
      } else {
        console.log('⚠️ No admin email config found, starting with empty list');
      }
    } catch (error) {
      console.error('❌ Error loading admin email config:', error);
      this.config = {
        emails: [],
        lastUpdated: Date.now()
      };
    }
  }

  private saveConfig() {
    try {
      this.config.lastUpdated = Date.now();
      localStorage.setItem('adminEmailConfig', JSON.stringify(this.config));
      console.log('✅ Admin email config saved');
    } catch (error) {
      console.error('❌ Error saving admin email config:', error);
    }
  }

  public addAdminEmail(email: string, name: string): { success: boolean; error?: string } {
    try {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return {
          success: false,
          error: 'Invalid email format'
        };
      }

      // Check if email already exists
      const existingEmail = this.config.emails.find(
        admin => admin.email.toLowerCase() === email.toLowerCase()
      );

      if (existingEmail) {
        return {
          success: false,
          error: 'Email already exists'
        };
      }

      // Add new admin email
      const newAdminEmail: AdminEmail = {
        id: `admin_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        email: email.toLowerCase(),
        name: name.trim(),
        isActive: true,
        addedAt: Date.now()
      };

      this.config.emails.push(newAdminEmail);
      this.saveConfig();

      console.log(`✅ Added admin email: ${email}`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error adding admin email:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public removeAdminEmail(id: string): { success: boolean; error?: string } {
    try {
      const index = this.config.emails.findIndex(admin => admin.id === id);
      
      if (index === -1) {
        return {
          success: false,
          error: 'Admin email not found'
        };
      }

      this.config.emails.splice(index, 1);
      this.saveConfig();

      console.log(`✅ Removed admin email with ID: ${id}`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error removing admin email:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public updateAdminEmail(id: string, email: string, name: string): { success: boolean; error?: string } {
    try {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return {
          success: false,
          error: 'Invalid email format'
        };
      }

      const adminEmail = this.config.emails.find(admin => admin.id === id);
      
      if (!adminEmail) {
        return {
          success: false,
          error: 'Admin email not found'
        };
      }

      // Check if email already exists (excluding current one)
      const existingEmail = this.config.emails.find(
        admin => admin.id !== id && admin.email.toLowerCase() === email.toLowerCase()
      );

      if (existingEmail) {
        return {
          success: false,
          error: 'Email already exists'
        };
      }

      // Update admin email
      adminEmail.email = email.toLowerCase();
      adminEmail.name = name.trim();
      this.saveConfig();

      console.log(`✅ Updated admin email: ${email}`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error updating admin email:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public toggleAdminEmailStatus(id: string): { success: boolean; error?: string } {
    try {
      const adminEmail = this.config.emails.find(admin => admin.id === id);
      
      if (!adminEmail) {
        return {
          success: false,
          error: 'Admin email not found'
        };
      }

      adminEmail.isActive = !adminEmail.isActive;
      this.saveConfig();

      console.log(`✅ Toggled admin email status: ${adminEmail.email} - ${adminEmail.isActive ? 'Active' : 'Inactive'}`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error toggling admin email status:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public getActiveAdminEmails(): string[] {
    return this.config.emails
      .filter(admin => admin.isActive)
      .map(admin => admin.email);
  }

  public getAllAdminEmails(): AdminEmail[] {
    return [...this.config.emails];
  }

  public getAdminEmailById(id: string): AdminEmail | null {
    return this.config.emails.find(admin => admin.id === id) || null;
  }

  public clearAllAdminEmails(): { success: boolean; error?: string } {
    try {
      this.config.emails = [];
      this.saveConfig();
      console.log('✅ All admin emails cleared');
      return { success: true };
    } catch (error) {
      console.error('❌ Error clearing admin emails:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public getConfig(): AdminEmailConfig {
    return { ...this.config };
  }
}

// Export singleton instance
export const adminEmailConfig = new AdminEmailConfigManager();

// Export types
export type { AdminEmail, AdminEmailConfig };
