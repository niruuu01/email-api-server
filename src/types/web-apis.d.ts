// Ambient type declarations for WebUSB and Web Bluetooth to satisfy TypeScript in browsers/electron
// These are intentionally broad to avoid compile-time errors where runtime availability is guarded.
declare global {
  interface Navigator {
    usb?: any;
    bluetooth?: any;
  }

  interface USBDevice {
    [key: string]: any;
  }

  interface USBEndpoint {
    [key: string]: any;
  }

  interface BluetoothRemoteGATTCharacteristic {
    [key: string]: any;
  }
}

export {};