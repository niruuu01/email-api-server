// Staff Mode Management Utility
// This utility manages staff mode access and prevents staff from accessing admin dashboard

export interface StaffModeSettings {
  isStaffMode: boolean;
  enteredAt: string;
  lastActivity: string;
}

class StaffModeManager {
  private readonly STORAGE_KEY = 'restaurant_staff_mode';
  private readonly STAFF_MODE_TIMEOUT = 8 * 60 * 60 * 1000; // 8 hours in milliseconds

  // Enter staff mode (bypass admin dashboard)
  enterStaffMode(): boolean {
    try {
      const settings: StaffModeSettings = {
        isStaffMode: true,
        enteredAt: new Date().toISOString(),
        lastActivity: new Date().toISOString()
      };
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(settings));
      
      // Trigger custom event to notify components
      window.dispatchEvent(new CustomEvent('staffModeChanged', { 
        detail: settings 
      }));
      
      return true;
    } catch (error) {
      console.error('Error entering staff mode:', error);
      return false;
    }
  }

  // Exit staff mode (return to normal admin access)
  exitStaffMode(): boolean {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
      
      // Trigger custom event to notify components
      window.dispatchEvent(new CustomEvent('staffModeChanged', { 
        detail: { isStaffMode: false, enteredAt: '', lastActivity: '' } 
      }));
      
      return true;
    } catch (error) {
      console.error('Error exiting staff mode:', error);
      return false;
    }
  }

  // Check if currently in staff mode
  isStaffMode(): boolean {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return false;
      
      const settings: StaffModeSettings = JSON.parse(stored);
      
      // Check if staff mode has expired (8 hours)
      const enteredAt = new Date(settings.enteredAt).getTime();
      const now = new Date().getTime();
      
      if (now - enteredAt > this.STAFF_MODE_TIMEOUT) {
        // Staff mode expired, auto-exit
        this.exitStaffMode();
        return false;
      }
      
      // Update last activity
      this.updateLastActivity();
      
      return settings.isStaffMode;
    } catch (error) {
      console.error('Error checking staff mode:', error);
      return false;
    }
  }

  // Update last activity timestamp
  private updateLastActivity(): void {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const settings: StaffModeSettings = JSON.parse(stored);
        settings.lastActivity = new Date().toISOString();
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(settings));
      }
    } catch (error) {
      console.error('Error updating last activity:', error);
    }
  }

  // Get staff mode settings
  getStaffModeSettings(): StaffModeSettings | null {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.error('Error reading staff mode settings:', error);
    }
    return null;
  }

  // Check if user can access admin dashboard
  canAccessAdminDashboard(): boolean {
    return !this.isStaffMode();
  }

  // Get staff mode status for display
  getStaffModeStatus(): {
    isStaffMode: boolean;
    timeRemaining: string;
    canAccessAdmin: boolean;
  } {
    const isStaff = this.isStaffMode();
    const settings = this.getStaffModeSettings();
    
    if (!isStaff || !settings) {
      return {
        isStaffMode: false,
        timeRemaining: '',
        canAccessAdmin: true
      };
    }

    // Calculate time remaining
    const enteredAt = new Date(settings.enteredAt).getTime();
    const now = new Date().getTime();
    const timeRemaining = this.STAFF_MODE_TIMEOUT - (now - enteredAt);
    
    const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
    const minutes = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
    
    return {
      isStaffMode: true,
      timeRemaining: `${hours}h ${minutes}m remaining`,
      canAccessAdmin: false
    };
  }

  // Force exit staff mode (for admin override)
  forceExitStaffMode(): boolean {
    return this.exitStaffMode();
  }
}

// Export singleton instance
export const staffModeManager = new StaffModeManager();

// Hook for React components to use staff mode
export const useStaffMode = () => {
  const [staffModeStatus, setStaffModeStatus] = React.useState(
    staffModeManager.getStaffModeStatus()
  );

  React.useEffect(() => {
    const handleStaffModeChange = (event: CustomEvent<StaffModeSettings>) => {
      setStaffModeStatus(staffModeManager.getStaffModeStatus());
    };

    window.addEventListener('staffModeChanged', handleStaffModeChange as EventListener);
    
    return () => {
      window.removeEventListener('staffModeChanged', handleStaffModeChange as EventListener);
    };
  }, []);

  return {
    staffModeStatus,
    enterStaffMode: staffModeManager.enterStaffMode.bind(staffModeManager),
    exitStaffMode: staffModeManager.exitStaffMode.bind(staffModeManager),
    canAccessAdminDashboard: staffModeManager.canAccessAdminDashboard.bind(staffModeManager)
  };
};

// Import React for the hook
import React from 'react';
