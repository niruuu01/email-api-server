/// <reference types="vite/client" />

// Electron API types
declare global {
  interface Window {
    electronAPI?: {
      printHTML: (htmlContent: string) => Promise<boolean>;
      invoke(channel: string, ...args: any[]): Promise<any>;
      on(channel: string, func: (...args: any[]) => void): void;
      once(channel: string, func: (...args: any[]) => void): void;
      removeAllListeners(channel: string): void;
    };
  }
}

export {};
