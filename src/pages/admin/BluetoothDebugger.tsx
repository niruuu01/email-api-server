import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Bluetooth, ScanSearch, CheckCircle2, PlugZap } from 'lucide-react';
import { getNativeBluetoothPrinter, isNativeBluetoothAvailable } from '@/services/nativeBluetoothPrinter';
import { getPreferredPrinter, setPreferredPrinter } from '@/utils/printerPreferences';

type BondedDevice = { name: string; address: string };

const BluetoothDebugger: React.FC = () => {
  const { toast } = useToast();
  const [bonded, setBonded] = useState<BondedDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [preferredAddr, setPreferredAddr] = useState<string>('');
  const [available, setAvailable] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);

  useEffect(() => {
    setAvailable(isNativeBluetoothAvailable());
    const pref = getPreferredPrinter();
    if (pref?.address) setPreferredAddr(pref.address);
  }, []);

  const refreshBonded = async () => {
    setLoading(true);
    try {
      const svc = getNativeBluetoothPrinter();
      const devices = await svc.listBonded();
      setBonded(devices);
      toast({ title: 'Bonded devices loaded', description: `${devices.length} device(s) found.` });
    } catch (e) {
      toast({ title: 'Failed to list bonded devices', description: 'Ensure Bluetooth is on and the printer is paired.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const testPrint = async () => {
    setTesting(true);
    try {
      const svc = getNativeBluetoothPrinter();
      await svc.ensureEnabled();
      const connected = await svc.connectPreferredOrFirst();
      if (!connected) {
        toast({ title: 'Connection failed', description: 'Preferred/first printer not connected.', variant: 'destructive' });
        setTesting(false);
        return;
      }
      const ok = await svc.printContent('Test print from Bluetooth Debugger\n', 'bill');
      if (ok) {
        toast({ title: 'Test sent', description: 'ESC/POS test print sent successfully.' });
      } else {
        toast({ title: 'Test failed', description: 'Printer did not accept data.', variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Test error', description: 'Error while sending test to printer.', variant: 'destructive' });
    } finally {
      setTesting(false);
    }
  };

  const connectTo = async (address: string) => {
    setConnecting(address);
    try {
      const svc = getNativeBluetoothPrinter();
      await svc.ensureEnabled();
      const ok = await svc.connect(address);
      if (ok) {
        setPreferredPrinter({ address });
        setPreferredAddr(address);
        toast({ title: 'Connected', description: `Connected to ${address}. Set as preferred.` });
      } else {
        toast({ title: 'Connect failed', description: 'Could not connect to printer.', variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Connect error', description: 'Error while connecting. Check pairing and permissions.', variant: 'destructive' });
    } finally {
      setConnecting(null);
    }
  };

  const savePreferred = () => {
    if (!preferredAddr) {
      toast({ title: 'No address', description: 'Enter a printer address to save.', variant: 'destructive' });
      return;
    }
    setPreferredPrinter({ address: preferredAddr });
    toast({ title: 'Preferred saved', description: `Preferred printer set to ${preferredAddr}` });
  };

  return (
    <div className="p-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bluetooth className="h-5 w-5" />
            Bluetooth Debugger
            <Badge variant={available ? 'default' : 'secondary'} className="ml-2">
              {available ? 'Android Native' : 'Web Preview'}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Use this screen to list paired printers and set the preferred device so the app prints via native Bluetooth instead of opening the browser.
          </p>

          <div className="flex items-center gap-2">
            <Button onClick={refreshBonded} disabled={loading}>
              <ScanSearch className="h-4 w-4 mr-2" />
              {loading ? 'Loading...' : 'Refresh Paired Devices'}
            </Button>
            <Badge variant="secondary">Pair the printer in Android Settings first</Badge>
          </div>

          <div className="space-y-2">
            {bonded.length === 0 ? (
              <div className="text-sm text-muted-foreground">No paired devices found yet.</div>
            ) : (
              bonded.map((d) => (
                <div key={d.address} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2 border rounded-md">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{d.name || 'Printer'}</div>
                    <div className="text-xs text-muted-foreground">{d.address}</div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreferredAddr(d.address)}
                      className="w-full sm:w-auto"
                    >
                      Set Preferred
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => connectTo(d.address)}
                      disabled={!!connecting}
                      className="w-full sm:w-auto"
                    >
                      {connecting === d.address ? 'Connecting...' : 'Connect'}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">Preferred Printer Address</div>
            <div className="flex items-center gap-2">
              <Input value={preferredAddr} onChange={(e) => setPreferredAddr(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" />
              <Button variant="outline" onClick={savePreferred}><CheckCircle2 className="h-4 w-4 mr-2" />Save</Button>
            </div>
            <div className="text-xs text-muted-foreground">When set, the app will try this address first for printing.</div>
          </div>

          <div className="pt-2 border-t">
            <div className="flex items-center gap-2 text-sm">
              <PlugZap className="h-4 w-4" />
              Tip: If printing still opens the browser, it means native Bluetooth couldn’t connect. Ensure the printer shows as “Paired” in Android settings and try connecting here.
            </div>
            <div className="mt-3">
              <Button onClick={testPrint} disabled={testing || !available}>
                {testing ? 'Sending Test...' : 'Send Test Print'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default BluetoothDebugger;