import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Printer, Wifi, WifiOff, CheckCircle, XCircle } from 'lucide-react';
import qzTrayService from '@/services/qzTrayService';
import PrintService from '@/services/printService';

interface PrintStatus {
  thermalAvailable: boolean;
  qzTrayAvailable: boolean;
  qzTrayConnected: boolean;
  qzPrinterName: string | null;
  queueLength: number;
}

const QZTrayTest: React.FC = () => {
  const [status, setStatus] = useState<PrintStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [testResult, setTestResult] = useState<string>('');

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    setLoading(true);
    try {
      const printStatus = await PrintService.getPrintStatus();
      setStatus(printStatus);
    } catch (error) {
      console.error('Error checking status:', error);
    } finally {
      setLoading(false);
    }
  };

  const testQZTrayConnection = async () => {
    setLoading(true);
    setTestResult('');
    
    try {
      // Check if QZ Tray is available in window object
      const windowQz = (window as any).qz;
      console.log('Window QZ object:', windowQz);
      
      if (windowQz && windowQz.websocket) {
        console.log('QZ Tray websocket found:', windowQz.websocket);
        console.log('QZ Tray websocket methods:', Object.getOwnPropertyNames(windowQz.websocket));
      }
      
      const available = await qzTrayService.isQZTrayAvailable();
      if (available) {
        setTestResult('✅ QZ Tray is available and connected!');
      } else {
        setTestResult('❌ QZ Tray is not available. Please install and start QZ Tray.');
      }
    } catch (error) {
      console.error('QZ Tray test error:', error);
      setTestResult(`❌ Error testing QZ Tray: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const testPrint = async () => {
    setLoading(true);
    setTestResult('');
    
    try {
      // Create a test KOT
      const testKOT = {
        kotNumber: 'TEST001',
        tableId: 'TEST',
        items: [
          { name: 'Test Item 1', quantity: 2, price: 100, specialInstructions: 'Test note' },
          { name: 'Test Item 2', quantity: 1, price: 150 }
        ],
        totalAmount: 350,
        createdAt: new Date(),
        status: 'active'
      };

      const success = await qzTrayService.printKOT(testKOT);
      if (success) {
        setTestResult('✅ Test print sent successfully! Check your thermal printer.');
      } else {
        setTestResult('❌ Test print failed. Check console for details.');
      }
    } catch (error) {
      setTestResult(`❌ Error during test print: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (connected: boolean) => {
    return connected ? <CheckCircle className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-red-500" />;
  };

  const getStatusBadge = (connected: boolean) => {
    return connected ? (
      <Badge variant="default" className="bg-green-500">
        <Wifi className="h-3 w-3 mr-1" />
        Connected
      </Badge>
    ) : (
      <Badge variant="destructive">
        <WifiOff className="h-3 w-3 mr-1" />
        Disconnected
      </Badge>
    );
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Printer className="h-5 w-5" />
            QZ Tray Thermal Printer Test
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Status Display */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="font-semibold">QZ Tray Status</h3>
              <div className="flex items-center gap-2">
                {getStatusIcon(status?.qzTrayAvailable || false)}
                <span>QZ Tray Available</span>
              </div>
              <div className="flex items-center gap-2">
                {getStatusIcon(status?.qzTrayConnected || false)}
                <span>QZ Tray Connected</span>
              </div>
              {status?.qzPrinterName && (
                <div className="text-sm text-gray-600">
                  Printer: {status.qzPrinterName}
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              <h3 className="font-semibold">Other Print Methods</h3>
              <div className="flex items-center gap-2">
                {getStatusIcon(status?.thermalAvailable || false)}
                <span>Mobile Thermal</span>
              </div>
              <div className="text-sm text-gray-600">
                Queue Length: {status?.queueLength || 0}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <Button 
              onClick={checkStatus} 
              disabled={loading}
              variant="outline"
            >
              {loading ? 'Checking...' : 'Refresh Status'}
            </Button>
            
            <Button 
              onClick={testQZTrayConnection} 
              disabled={loading}
              variant="outline"
            >
              Test QZ Tray Connection
            </Button>
            
            <Button 
              onClick={testPrint} 
              disabled={loading || !status?.qzTrayAvailable}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Printer className="h-4 w-4 mr-2" />
              Test Print
            </Button>
          </div>

          {/* Test Result */}
          {testResult && (
            <div className={`p-3 rounded-md ${
              testResult.includes('✅') ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
            }`}>
              <p className="text-sm">{testResult}</p>
            </div>
          )}

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
            <h4 className="font-semibold text-blue-800 mb-2">Setup Instructions:</h4>
            <ol className="text-sm text-blue-700 space-y-1 list-decimal list-inside">
              <li>Install Everycom EC58 driver from manufacturer website</li>
              <li>Download and install QZ Tray from <a href="https://qz.io/download/" target="_blank" rel="noopener noreferrer" className="underline">qz.io/download</a></li>
              <li>Connect your thermal printer via USB</li>
              <li>Start QZ Tray (should appear in system tray)</li>
              <li>Test the connection using the buttons above</li>
            </ol>
          </div>

          {/* Troubleshooting */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
            <h4 className="font-semibold text-yellow-800 mb-2">Troubleshooting:</h4>
            <ul className="text-sm text-yellow-700 space-y-1 list-disc list-inside">
              <li>Ensure QZ Tray is running in system tray</li>
              <li>Check printer is connected and powered on</li>
              <li>Verify printer appears in Windows Devices and Printers</li>
              <li>Load thermal paper correctly</li>
              <li>Check console logs for detailed error messages</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default QZTrayTest; 