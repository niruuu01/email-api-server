// Business Date Utility for Restaurant Operations
// Handles business day logic where restaurant day doesn't align with calendar day

export interface BusinessDaySettings {
  endTime: string; // Format: "HH:MM" (24-hour format, e.g., "02:00" for 2 AM)
  enabled: boolean;
  lastUpdated: string;
}

class BusinessDateManager {
  private readonly STORAGE_KEY = 'businessDaySettings';
  private readonly DEFAULT_SETTINGS: BusinessDaySettings = {
    endTime: "02:00", // Default: 2:00 AM
    enabled: true,
    lastUpdated: new Date().toISOString()
  };

  // Get business day settings from localStorage
  getBusinessDaySettings(): BusinessDaySettings {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const settings = JSON.parse(stored);
        return {
          ...this.DEFAULT_SETTINGS,
          ...settings
        };
      }
    } catch (error) {
      console.error('Error reading business day settings from storage:', error);
    }
    return { ...this.DEFAULT_SETTINGS };
  }

  // Save business day settings to localStorage
  saveBusinessDaySettings(settings: Partial<BusinessDaySettings>): void {
    try {
      const currentSettings = this.getBusinessDaySettings();
      const updatedSettings = {
        ...currentSettings,
        ...settings,
        lastUpdated: new Date().toISOString()
      };
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedSettings));
      
      // Trigger a custom event to notify components about settings change
      window.dispatchEvent(new CustomEvent('businessDaySettingsChanged', {
        detail: updatedSettings
      }));
    } catch (error) {
      console.error('Error saving business day settings to storage:', error);
    }
  }

  // Get the business date based on current time and settings
  getBusinessDate(currentTime?: Date): Date {
    const settings = this.getBusinessDaySettings();

    if (!settings.enabled) {
      // If business day logic is disabled, return current date
      return currentTime || new Date();
    }

    const now = currentTime || new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();

    // Parse the end time (format: "HH:MM")
    const [endHour, endMinute] = settings.endTime.split(':').map(Number);

    // Convert current time and end time to minutes for easier comparison
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    const endTimeInMinutes = endHour * 60 + endMinute;

    // If current time is between midnight (00:00) and business day end time,
    // use the previous calendar day as the business date
    if (currentTimeInMinutes >= 0 && currentTimeInMinutes < endTimeInMinutes) {
      const businessDate = new Date(now);
      businessDate.setDate(businessDate.getDate() - 1);
      return businessDate;
    }

    // Otherwise, use the current calendar date
    return now;
  }

  // Get formatted business date string
  getFormattedBusinessDate(currentTime?: Date, locale: string = 'en-IN'): string {
    const businessDate = this.getBusinessDate(currentTime);
    // Use consistent YYYY-MM-DD format for proper date matching
    return businessDate.toISOString().split('T')[0];
  }

  // Get formatted business date and time
  getFormattedBusinessDateTime(currentTime?: Date, locale: string = 'en-IN'): { date: string; time: string } {
    const now = currentTime || new Date();
    const businessDate = this.getBusinessDate(now);

    // Fix: Use the actual current time for time display, not business date time
    // This ensures AM/PM is displayed correctly while maintaining business date logic
    const currentTimeForDisplay = currentTime || new Date();
    
    return {
      date: businessDate.toLocaleDateString(locale),
      time: this.formatTime12Hour(currentTimeForDisplay, locale)
    };
  }

  // Helper function to ensure correct 12-hour time formatting with AM/PM
  private formatTime12Hour(date: Date, locale: string = 'en-IN'): string {
    try {
      // Use toLocaleTimeString with explicit options for reliable AM/PM display
      const formattedTime = date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata' // Ensure consistent timezone for Indian locale
      });
      
      // Convert lowercase am/pm to uppercase AM/PM for consistency
      let finalTime = formattedTime.replace(/am|pm/gi, (match) => match.toUpperCase());
      
      // CRITICAL FIX: Check if the locale returned inverted AM/PM and correct it
      const hours = date.getHours();
      const expectedAMPM = this.getExpectedAMPM(hours);
      
      // If the locale returned wrong AM/PM, use our manual calculation
      if (finalTime.includes('AM') && expectedAMPM === 'PM') {
        finalTime = finalTime.replace('AM', 'PM');
      } else if (finalTime.includes('PM') && expectedAMPM === 'AM') {
        finalTime = finalTime.replace('PM', 'AM');
      }
      
      return finalTime;
    } catch (error) {
      // Fallback: manual formatting if toLocaleTimeString fails
      console.warn('Time formatting failed, using fallback:', error);
      return this.manualTimeFormatting(date);
    }
  }

  // Helper function to get expected AM/PM based on hour
  private getExpectedAMPM(hours: number): string {
    if (hours === 0) return 'AM';      // Midnight (00:00) = AM
    if (hours === 12) return 'PM';     // Noon (12:00) = PM
    if (hours > 12) return 'PM';       // Afternoon/Evening (13:00-23:59) = PM
    return 'AM';                        // Morning (1:00-11:59) = AM
  }

  // Manual time formatting as fallback
  private manualTimeFormatting(date: Date): string {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    
    // FIX: Correct AM/PM logic - hours < 12 is AM, hours >= 12 is PM
    // But 0 (midnight) should be AM, and 12 (noon) should be PM
    let ampm = 'AM';
    let displayHours = hours;
    
    if (hours === 0) {
      // Midnight (00:00) = 12:00 AM
      displayHours = 12;
      ampm = 'AM';
    } else if (hours === 12) {
      // Noon (12:00) = 12:00 PM
      displayHours = 12;
      ampm = 'PM';
    } else if (hours > 12) {
      // Afternoon/Evening (13:00-23:59) = 1:00 PM - 11:59 PM
      displayHours = hours - 12;
      ampm = 'PM';
    } else {
      // Morning (1:00-11:59) = 1:00 AM - 11:59 AM
      displayHours = hours;
      ampm = 'AM';
    }
    
    const fallbackTime = `${displayHours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')} ${ampm}`;
    
    // Debug: Log fallback time
    console.log(`🔍 Debug: Fallback time: "${fallbackTime}" (hours: ${hours}, displayHours: ${displayHours}, ampm: ${ampm})`);
    
    return fallbackTime;
  }

  // Test function to verify time formatting (for debugging)
  testTimeFormatting(): void {
    console.log('🧪 Testing time formatting...');
    
    // Test case 1: 12:20 AM (midnight + 20 minutes)
    const testTime1 = new Date();
    testTime1.setHours(0, 20, 0, 0); // 00:20:00
    console.log(`🔍 Test 1 - Raw hours: ${testTime1.getHours()}, minutes: ${testTime1.getMinutes()}`);
    const result1 = this.formatTime12Hour(testTime1);
    console.log(`Test 1 - 00:20:00 -> ${result1} (Expected: 12:20 AM)`);
    
    // Test case 2: 4:30 PM (4:30 in afternoon)
    const testTime2 = new Date();
    testTime2.setHours(16, 30, 0, 0); // 16:30:00
    console.log(`🔍 Test 2 - Raw hours: ${testTime2.getHours()}, minutes: ${testTime2.getMinutes()}`);
    const result2 = this.formatTime12Hour(testTime2);
    console.log(`Test 2 - 16:30:00 -> ${result2} (Expected: 4:30 PM)`);
    
    // Test case 3: 12:00 PM (noon)
    const testTime3 = new Date();
    testTime3.setHours(12, 0, 0, 0); // 12:00:00
    console.log(`🔍 Test 3 - Raw hours: ${testTime3.getHours()}, minutes: ${testTime3.getMinutes()}`);
    const result3 = this.formatTime12Hour(testTime3);
    console.log(`Test 3 - 12:00:00 -> ${result3} (Expected: 12:00 PM)`);
    
    // Test case 4: 12:00 AM (midnight)
    const testTime4 = new Date();
    testTime4.setHours(0, 0, 0, 0); // 00:00:00
    console.log(`🔍 Test 4 - Raw hours: ${testTime4.getHours()}, minutes: ${testTime4.getMinutes()}`);
    const result4 = this.formatTime12Hour(testTime4);
    console.log(`Test 4 - 00:00:00 -> ${result4} (Expected: 12:00 AM)`);
    
    // Test case 5: 12:27 PM (the time from the bill image)
    const testTime5 = new Date();
    testTime5.setHours(12, 27, 0, 0); // 12:27:00
    console.log(`🔍 Test 5 - Raw hours: ${testTime5.getHours()}, minutes: ${testTime5.getMinutes()}`);
    const result5 = this.formatTime12Hour(testTime5);
    console.log(`Test 5 - 12:27:00 -> ${result5} (Expected: 12:27 PM)`);
    
    // Test case 6: 12:20 PM (noon + 20 minutes)
    const testTime6 = new Date();
    testTime6.setHours(12, 20, 0, 0); // 12:20:00
    console.log(`🔍 Test 6 - Raw hours: ${testTime6.getHours()}, minutes: ${testTime6.getMinutes()}`);
    const result6 = this.formatTime12Hour(testTime6);
    console.log(`Test 6 - 12:20:00 -> ${result6} (Expected: 12:20 PM)`);
    
    // Test case 7: 4:30 AM (early morning)
    const testTime7 = new Date();
    testTime7.setHours(4, 30, 0, 0); // 04:30:00
    console.log(`🔍 Test 7 - Raw hours: ${testTime7.getHours()}, minutes: ${testTime7.getMinutes()}`);
    const result7 = this.formatTime12Hour(testTime7);
    console.log(`Test 7 - 04:30:00 -> ${result7} (Expected: 4:30 AM)`);
    
    // Test current time
    const now = new Date();
    console.log(`🔍 Current time - Raw hours: ${now.getHours()}, minutes: ${now.getMinutes()}`);
    const currentResult = this.formatTime12Hour(now);
    console.log(`Current time -> ${currentResult}`);
  }

  // Check if business day logic is currently active
  isBusinessDayActive(currentTime?: Date): boolean {
    const settings = this.getBusinessDaySettings();
    
    if (!settings.enabled) {
      return false;
    }

    const now = currentTime || new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    
    const [endHour, endMinute] = settings.endTime.split(':').map(Number);
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    const endTimeInMinutes = endHour * 60 + endMinute;
    
    // Business day logic is active if current time is between midnight and end time
    return currentTimeInMinutes >= 0 && currentTimeInMinutes < endTimeInMinutes;
  }

  // Get business day summary for display
  getBusinessDaySummary(): string {
    const settings = this.getBusinessDaySettings();
    
    if (!settings.enabled) {
      return "Business day follows calendar day";
    }
    
    const [hour, minute] = settings.endTime.split(':').map(Number);
    const endTime = new Date();
    endTime.setHours(hour, minute, 0, 0);
    
    const formattedEndTime = endTime.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    
    return `Business day ends at ${formattedEndTime}`;
  }

  // Validate time format (HH:MM)
  validateTimeFormat(time: string): boolean {
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    return timeRegex.test(time);
  }

  // Convert 12-hour format to 24-hour format
  convertTo24Hour(time12h: string): string {
    const [time, modifier] = time12h.split(' ');
    let [hours, minutes] = time.split(':');
    
    if (hours === '12') {
      hours = '00';
    }
    
    if (modifier === 'PM' || modifier === 'pm') {
      hours = (parseInt(hours, 10) + 12).toString();
    }
    
    return `${hours.padStart(2, '0')}:${minutes}`;
  }

  // Convert 24-hour format to 12-hour format for display
  convertTo12Hour(time24h: string): string {
    const [hours, minutes] = time24h.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }
}

// Create singleton instance
export const businessDateManager = new BusinessDateManager();

// Convenience functions for easy access
export const getBusinessDate = (currentTime?: Date): Date => {
  return businessDateManager.getBusinessDate(currentTime);
};

export const getFormattedBusinessDate = (currentTime?: Date, locale: string = 'en-IN'): string => {
  return businessDateManager.getFormattedBusinessDate(currentTime, locale);
};

export const getFormattedBusinessDateTime = (currentTime?: Date, locale: string = 'en-IN'): { date: string; time: string } => {
  return businessDateManager.getFormattedBusinessDateTime(currentTime, locale);
};

export const isBusinessDayActive = (currentTime?: Date): boolean => {
  return businessDateManager.isBusinessDayActive(currentTime);
};

// Test function for debugging time formatting issues
export const testTimeFormatting = (): void => {
  console.log('🧪 Testing time formatting...');
  businessDateManager.testTimeFormatting();
  
  // Also test the main function
  const result = getFormattedBusinessDateTime();
  console.log(`📅 Current business date/time: ${result.date} ${result.time}`);
};
