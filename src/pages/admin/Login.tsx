import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { User, Lock, UserCheck, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { Logo } from "@/components/ui/logo";
import { staffModeManager } from "@/utils/staffModeManager";

const AdminLogin = () => {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(0); // 0 for username, 1 for pin
  const navigate = useNavigate();
  const { toast } = useToast();

  const usernameRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);

  const handleAdminLogin = async () => {
    if (username.trim() === "" || pin.length !== 4) {
      toast({
        title: "Invalid input",
        description: "Please enter a valid username and 4-digit PIN",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    // Get stored admin credentials or use defaults
    const storedUsername = localStorage.getItem('admin_username') || 'admin';
    const storedPassword = localStorage.getItem('admin_password') || '0000';

    // Check credentials
    if (username === storedUsername && pin === storedPassword) {
      setTimeout(() => {
        setIsLoading(false);
        toast({
          title: "Login successful",
          description: "Welcome to Admin Dashboard!",
        });
        navigate("/admin/dashboard");
      }, 1000);
    } else {
      setIsLoading(false);
      toast({
        title: "Invalid credentials",
        description: "Please check your admin credentials",
        variant: "destructive",
      });
    }
  };

  // Keyboard navigation handler
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedField(0);
      usernameRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedField(1);
      pinRef.current?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleAdminLogin();
    }
  };

  // Focus management
  useEffect(() => {
    if (focusedField === 0) {
      usernameRef.current?.focus();
    } else if (focusedField === 1) {
      pinRef.current?.focus();
    }
  }, [focusedField]);

  // Auto-focus username field on component mount
  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  return (
    <div className="bg-gradient-primary flex items-center justify-center p-4 h-screen overflow-auto">
      <div className="w-full max-w-md animate-fade-in">
        {/* Logo and Header */}
        <div className="text-center mb-4">
          <div className="flex justify-center mb-2 animate-pulse-soft">
            <Logo size="md" variant="default" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-1">Zaika</h1>
          <p className="text-white/90 text-base">Restaurant Management</p>
        </div>

        <Card className="bg-gradient-to-br from-white via-white to-gray-50/80 backdrop-blur-sm shadow-2xl border-0 ring-1 ring-white/20">
          <CardHeader className="text-center pb-4 pt-4 bg-gradient-to-r from-indigo-50 to-indigo-100 rounded-t-lg">
            <div className="mx-auto w-12 h-12 bg-gradient-to-br from-indigo-800 to-indigo-900 rounded-full flex items-center justify-center mb-2 shadow-lg">
              <UserCheck className="h-6 w-6 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold bg-gradient-to-r from-indigo-700 to-indigo-900 bg-clip-text text-transparent">
              Admin Login
            </CardTitle>
            <CardDescription className="text-gray-600 text-sm mt-1">
              Sign in to manage your restaurant
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6 pt-4" onKeyDown={handleKeyDown}>
            <div className="space-y-4">
              {/* Username Input */}
              <div className="space-y-2">
                <Label htmlFor="username" className="text-gray-800 font-semibold flex items-center gap-2 text-sm">
                  <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
                    <User className="h-3 w-3 text-white" />
                  </div>
                  Username
                </Label>
                <Input
                  ref={usernameRef}
                  id="username"
                  type="text"
                  placeholder="Enter username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onFocus={() => setFocusedField(0)}
                  onKeyDown={handleKeyDown}
                  className="h-10 text-base border-2 border-gray-200 focus:border-indigo-500 focus:ring-indigo-500/20 rounded-lg bg-gray-50/50 transition-all duration-200 hover:bg-white"
                />
              </div>

              {/* PIN Input */}
              <div className="space-y-2">
                <Label htmlFor="pin" className="text-gray-800 font-semibold flex items-center gap-2 text-sm">
                  <div className="w-6 h-6 bg-gradient-to-br from-green-500 to-green-600 rounded-lg flex items-center justify-center">
                    <Lock className="h-3 w-3 text-white" />
                  </div>
                  Admin PIN
                </Label>
                <Input
                  ref={pinRef}
                  id="pin"
                  type="password"
                  placeholder="Enter your 4 digit admin PIN"
                  value={pin}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "");
                    if (value.length <= 4) {
                      setPin(value);
                    }
                  }}
                  onFocus={() => setFocusedField(1)}
                  onKeyDown={handleKeyDown}
                  className="h-10 text-base text-center tracking-widest border-2 border-gray-200 focus:border-indigo-500 focus:ring-indigo-500/20 rounded-lg bg-gray-50/50 transition-all duration-200 hover:bg-white"
                  maxLength={4}
                />
              </div>

              {/* Admin Login Button */}
              <Button
                variant="delivery"
                size="lg"
                className="w-full h-10 mt-4 bg-gradient-to-r from-indigo-800 to-indigo-900 hover:from-indigo-900 hover:to-indigo-800 text-white font-semibold text-base shadow-lg hover:shadow-xl transform hover:scale-[1.02] transition-all duration-200 rounded-lg"
                onClick={handleAdminLogin}
                disabled={isLoading || username.trim() === "" || pin.length !== 4}
              >
                {isLoading && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />}
                <UserCheck className="h-4 w-4 mr-2" />
                Login as Admin
              </Button>
            </div>

            <div className="mt-4 text-center bg-gradient-to-r from-gray-50 to-gray-100 rounded-lg p-3 border border-gray-200">
              <p className="text-xs text-gray-600 font-medium">
                🚀 Quick Staff Access
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Need to take orders or manage tables quickly?
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  staffModeManager.enterStaffMode();
                  navigate('/admin/tables');
                }}
                className="mt-2 w-full bg-green-50 border-green-200 text-green-700 hover:bg-green-100 hover:border-green-300"
              >
                <Users className="h-3 w-3 mr-2" />
                Go as Staff
              </Button>
              <p className="text-xs text-gray-400 mt-2">
                ⌨️ Use ↑↓ arrows to navigate • Press Enter to login as Admin
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminLogin;
