const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

let mainWindow;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const indexPath = path.join(__dirname, 'dist', 'index.html');
  mainWindow.loadFile(indexPath).catch((err) => {
    console.error('Failed to load index.html:', err);
  });

  // Ensure window title reflects current branding consistently
  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
    if (mainWindow) {
      mainWindow.setTitle('Zaika - Restaurant Management Software');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC: Print HTML silently to default/system-selected printer
ipcMain.handle('print-html', async (event, html) => {
  try {
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await printWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    );

    return await new Promise((resolve) => {
      // Silent print: no dialog, printBackground to preserve styles
      printWindow.webContents.print(
        {
          silent: true,
          printBackground: true,
          // deviceName left undefined to use OS default printer
        },
        (success) => {
          try {
            printWindow.close();
          } catch (_) {}
          resolve(!!success);
        }
      );
    });
  } catch (error) {
    console.error('print-html IPC failed:', error);
    dialog.showErrorBox('Print Error', String(error?.message || error));
    return false;
  }
});

// IPC: Send emails via nodemailer
ipcMain.handle('send-otp-email', async (event, payload) => {
  try {
    const { config, emailData } = payload || {};
    const nodemailer = require('nodemailer');

    const transporter = nodemailer.createTransport({
      host: config?.host,
      port: config?.port,
      secure: !!config?.secure,
      auth: config?.auth,
    });

    const info = await transporter.sendMail({
      from: config?.from || config?.auth?.user,
      to: Array.isArray(config?.adminEmails) ? config.adminEmails.join(',') : emailData?.to,
      subject: emailData?.subject || 'Zaika - OTP Verification',
      text: emailData?.body || `Your OTP is: ${emailData?.otp}`,
      html: emailData?.html || undefined,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('send-otp-email IPC failed:', error);
    return { success: false, error: String(error?.message || error) };
  }
});

ipcMain.handle('send-test-email', async (event, payload) => {
  try {
    const { config, to, subject, body } = payload || {};
    const nodemailer = require('nodemailer');

    const transporter = nodemailer.createTransport({
      host: config?.host,
      port: config?.port,
      secure: !!config?.secure,
      auth: config?.auth,
    });

    const info = await transporter.sendMail({
      from: config?.from || config?.auth?.user,
      to: to || (Array.isArray(config?.adminEmails) ? config.adminEmails.join(',') : undefined),
      subject: subject || 'Zaika - Email Configuration Test',
      text: body || 'Test email to confirm email configuration is working',
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('send-test-email IPC failed:', error);
    return { success: false, error: String(error?.message || error) };
  }
});

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Quit on all platforms for desktop app usage
  app.quit();
});