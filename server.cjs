const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'dist')));

// Simple health check for reachability testing from mobile APK
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Email sending endpoint
app.post('/api/send-otp-email', async (req, res) => {
  try {
    const { config, emailData } = req.body;
    
    if (!config || !emailData) {
      return res.status(400).json({ error: 'Missing configuration or email data' });
    }

    // Create transporter
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.auth.user,
        pass: config.auth.pass
      },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      }
    });

    // Email content
    const mailOptions = {
      from: config.auth.user,
      to: emailData.to.join(', '),
      subject: emailData.subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: linear-gradient(135deg, #ff6b35, #f7931e); color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0;">
            <h1 style="margin: 0; font-size: 24px;">Zaika</h1>
            <p style="margin: 5px 0 0 0; opacity: 0.9;">Restaurant Management System</p>
          </div>
          
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; border: 1px solid #e9ecef;">
            <h2 style="color: #333; margin-top: 0;">🔐 OTP Verification Required</h2>
            
            <p style="color: #666; font-size: 16px;">A staff member is requesting to cancel an order and needs OTP verification.</p>
            
            <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ff6b35;">
              <h3 style="color: #333; margin-top: 0;">Order Details:</h3>
              <ul style="color: #666; margin: 10px 0;">
                <li><strong>Table:</strong> ${emailData.tableId}</li>
                <li><strong>KOT Number:</strong> ${emailData.kotNumber}</li>
                <li><strong>Customer:</strong> ${emailData.customerName || 'N/A'}</li>
              </ul>
            </div>
            
            <div style="background: #e8f5e8; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
              <h3 style="color: #2d5a2d; margin-top: 0;">OTP Code</h3>
              <div style="font-size: 32px; font-weight: bold; color: #ff6b35; letter-spacing: 5px; margin: 10px 0;">
                ${emailData.otp}
              </div>
              <p style="color: #666; margin: 10px 0 0 0;">Please provide this OTP to the staff member</p>
            </div>
            
            <div style="background: #fff3cd; padding: 15px; border-radius: 8px; border: 1px solid #ffeaa7;">
              <p style="color: #856404; margin: 0; font-size: 14px;">
                ⚠️ <strong>Important:</strong> This OTP is valid for 24 hours and can only be used once.
              </p>
            </div>
            
            <p style="color: #666; font-size: 14px; margin-top: 30px;">
              Best regards,<br>
              <strong>Zaika Restaurant Management System</strong>
            </p>
          </div>
        </div>
      `
    };

    // Send email
    await transporter.sendMail(mailOptions);
    
    console.log('✅ OTP email sent successfully to:', emailData.to);
    res.json({ success: true });
    
  } catch (error) {
    console.error('❌ Error sending OTP email:', error);
    res.status(500).json({ error: error.message });
  }
});

// Test email endpoint
app.post('/api/send-test-email', async (req, res) => {
  try {
    const { config, to, subject, body } = req.body;
    
    if (!config || !to) {
      return res.status(400).json({ error: 'Missing configuration or email address' });
    }

    // Create transporter
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.auth.user,
        pass: config.auth.pass
      },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      }
    });

    // Email content
    const mailOptions = {
      from: config.auth.user,
      to: to,
      subject: subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: linear-gradient(135deg, #ff6b35, #f7931e); color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0;">
            <h1 style="margin: 0; font-size: 24px;">Zaika</h1>
            <p style="margin: 5px 0 0 0; opacity: 0.9;">Restaurant Management System</p>
          </div>
          
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; border: 1px solid #e9ecef;">
            <h2 style="color: #333; margin-top: 0;">✅ Email Configuration Test</h2>
            
            <p style="color: #666; font-size: 16px;">This is a test email to confirm that your email configuration is working correctly.</p>
            
            <div style="background: #e8f5e8; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <h3 style="color: #2d5a2d; margin-top: 0;">Configuration Status</h3>
              <ul style="color: #666; margin: 10px 0;">
                <li>✅ Gmail SMTP settings configured successfully</li>
                <li>✅ OTP emails will be sent to admin emails when staff requests order cancellations</li>
                <li>✅ Email notifications are ready for your restaurant operations</li>
              </ul>
            </div>
            
            <div style="background: #d1ecf1; padding: 15px; border-radius: 8px; border: 1px solid #bee5eb;">
              <p style="color: #0c5460; margin: 0; font-size: 14px;">
                🎉 <strong>Success!</strong> If you received this email, your configuration is working perfectly!
              </p>
            </div>
            
            <p style="color: #666; font-size: 14px; margin-top: 30px;">
              Best regards,<br>
              <strong>Zaika Restaurant Management System</strong>
            </p>
          </div>
        </div>
      `
    };

    // Send email
    await transporter.sendMail(mailOptions);
    
    console.log('✅ Test email sent successfully to:', to);
    res.json({ success: true });
    
  } catch (error) {
    console.error('❌ Error sending test email:', error);
    res.status(500).json({ error: error.message });
  }
});

// Serve the React app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// Bind to all interfaces so mobile devices on the LAN can connect
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📧 Email service ready for OTP and test emails`);
});