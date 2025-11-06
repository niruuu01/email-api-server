import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zaikaa.wkt',
  appName: 'Zaika',
  webDir: 'dist',
// bundledWebRuntime: false, // removed – not a valid CapacitorConfig property
  server: {
    androidScheme: 'https',
    cleartext: true
  }
};

export default config;