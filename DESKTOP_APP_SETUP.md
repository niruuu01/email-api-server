# Zaika Restaurant Management - Desktop Application

## 🖥️ Desktop Application Setup Complete

The project has been successfully converted to a desktop application using Electron. The previous desktop application setup has been removed and replaced with a clean, optimized configuration.

## 📁 Project Logo

The desktop application now uses the existing project logo from `img/app.png` and `img/icon.ico`, which has been properly configured for all desktop platforms (Windows, macOS, Linux).

## 🚀 Quick Start

### Development Mode
```bash
# Start the desktop application in development mode
npm run electron:dev

# Or use the batch file (Windows)
start-desktop-app.bat
```

### Build Desktop Application
```bash
# Build portable executable
npm run desktop:build

# Build installer
npm run desktop:installer

# Build both portable and installer
npm run desktop:build-all

# Or use the batch file (Windows)
build-desktop-app.bat
```

## 📋 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run electron:dev` | Build and start desktop app in development mode |
| `npm run desktop:dev` | Alias for electron:dev |
| `npm run desktop:build` | Build portable executable |
| `npm run desktop:installer` | Build Windows installer |
| `npm run desktop:build-all` | Build both portable and installer |
| `npm run dist:portable` | Build portable executable (direct) |
| `npm run dist:installer` | Build installer (direct) |
| `npm run dist:all` | Build for all platforms (Windows, macOS, Linux) |

## 🎯 Features

### ✅ What's Included
- **Clean Configuration**: Removed old desktop app files and setup
- **Proper Logo Integration**: Uses existing project logo (`img/app.png`)
- **Multi-Platform Support**: Windows, macOS, and Linux builds
- **Multiple Build Options**: Portable executable and installer
- **Development Mode**: Hot reload and development tools
- **Print Integration**: Thermal printer support via Electron
- **Email Integration**: OTP and notification emails
- **File System Access**: Backup and restore functionality

### 🗑️ What Was Removed
- Old `dist-electron` folder with previous builds
- Redundant batch files and launchers
- Duplicate electron configuration files
- Unused electron-forge setup

## 📦 Build Outputs

After building, you'll find the executables in the `dist-electron` folder:

### Windows
- **Portable**: `Zaika-Restaurant-Management-1.0.0-Portable.exe`
- **Installer**: `Zaika-Restaurant-Management-1.0.0-x64.exe`

### macOS
- **DMG**: `Zaika-Restaurant-Management-1.0.0-x64.dmg`

### Linux
- **AppImage**: `Zaika-Restaurant-Management-1.0.0-x64.AppImage`
- **DEB Package**: `Zaika-Restaurant-Management-1.0.0-x64.deb`

## 🔧 Configuration Files

- **Main Config**: `package.json` (build section)
- **Electron Main**: `electron-main.cjs`
- **Preload Script**: `preload.js`
- **Icons**: `build/icons/app.png` and `build/icons/icon.ico`

## 🎨 Logo Integration

The desktop application uses your existing project logo:
- **Source**: `img/app.png` and `img/icon.ico`
- **Build Location**: `build/icons/`
- **Platform Support**: All platforms (Windows, macOS, Linux)

## 📱 Customer Details Enhancement

The desktop application now includes the enhanced customer details printing feature:
- Customer name, phone number, and address on bills
- Smart truncation for thermal printer compatibility
- Consistent formatting across all printing methods

## 🖨️ Printing Features

- **Thermal Printer Support**: QZ Tray integration
- **Mobile Thermal**: Bluetooth thermal printing
- **Browser Print**: HTML print dialog fallback
- **Electron Print**: System print dialog integration

## 📧 Email Integration

- **OTP Emails**: Staff cancellation requests
- **Test Emails**: Configuration verification
- **HTML Templates**: Professional email formatting

## 🚀 Next Steps

1. **Test the Application**: Run `npm run electron:dev` to test
2. **Build Executable**: Run `npm run desktop:build-all` to create installers
3. **Deploy**: Distribute the portable executable or installer
4. **Configure**: Set up thermal printers and email settings

## 🆘 Troubleshooting

### Common Issues
- **Build Fails**: Ensure all dependencies are installed (`npm install`)
- **Logo Not Showing**: Check that `build/icons/app.png` exists
- **Print Issues**: Verify thermal printer drivers are installed
- **Email Issues**: Check email configuration in settings

### Support
For issues or questions, refer to the main project documentation or contact the development team.

---

**🎉 Your Zaika Restaurant Management System is now ready as a professional desktop application!**
