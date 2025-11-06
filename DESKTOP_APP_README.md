# Zaika Restaurant Management - Desktop Application

## Overview
This is a complete desktop restaurant management system built with Electron and React. It provides a comprehensive solution for managing restaurant operations including order taking, inventory management, staff management, and analytics.

## Features
- **Order Management**: Take orders, manage tables, print KOTs and bills
- **Inventory Management**: Track stock levels, manage menu items
- **Staff Management**: Manage staff schedules and permissions
- **Analytics**: Sales reports and business insights
- **Printing**: Thermal printer support for receipts and KOTs
- **Email Integration**: OTP verification and notifications

## Installation

### Option 1: Portable Version (Recommended)
1. Download the portable executable from the `dist-electron` folder
2. Run `Zaika-Restaurant-Management-1.0.0-Portable.exe`
3. No installation required - just run and use!

### Option 2: Windows Installer
1. Download the installer from the `dist-electron` folder
2. Run `Zaika-Restaurant-Management-1.0.0-x64.exe`
3. Follow the installation wizard
4. The application will be installed in your Programs folder

## Building from Source

### Prerequisites
- Node.js (v16 or higher)
- npm (v8 or higher)

### Build Steps
1. Clone or download the project
2. Open command prompt in the project directory
3. Install dependencies:
   ```bash
   npm install
   ```
4. Build the desktop application:
   ```bash
   npm run build-desktop-app
   ```
   Or run the batch file:
   ```bash
   build-desktop-app.bat
   ```

### Development
To run in development mode:
```bash
npm run desktop:dev
```
Or use the launcher:
```bash
desktop-launcher.bat
```

## System Requirements
- **Operating System**: Windows 10/11 (64-bit)
- **RAM**: 4GB minimum, 8GB recommended
- **Storage**: 500MB free space
- **Display**: 1400x900 minimum resolution
- **Printer**: Thermal printer (80mm) for receipts (optional)

## Usage
1. Launch the application
2. The system will start with the main dashboard
3. Navigate through different sections using the sidebar
4. Use keyboard shortcuts for quick actions:
   - `Ctrl+S`: Search/Save
   - `Ctrl+K`: Print KOT
   - `Ctrl+G`: Toggle GST
   - `Ctrl+D`: Apply Discount
   - `Ctrl+B`: Settle Bill
   - `Ctrl+P`: Print Bill

## Configuration
- **Printer Setup**: Configure thermal printer in Settings
- **Email Setup**: Configure SMTP settings for notifications
- **Menu Management**: Add/edit menu items and categories
- **Staff Management**: Add staff members and set permissions

## Troubleshooting
- If the application doesn't start, ensure you have the latest version of Node.js
- For printing issues, check printer connection and settings
- For email issues, verify SMTP configuration in Settings

## Support
For technical support or feature requests, please contact the development team.

## License
Copyright © 2024 Zaika Restaurant. All rights reserved.
