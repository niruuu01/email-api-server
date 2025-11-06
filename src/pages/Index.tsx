
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/logo";

const Index = () => {
  const navigate = useNavigate();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    // Show splash screen for 3 seconds, then redirect to admin login
    const timer = setTimeout(() => {
      setShowSplash(false);
      navigate("/admin/login");
    }, 3000);

    return () => clearTimeout(timer);
  }, [navigate]);

  if (showSplash) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden">
        {/* Background Gradient */}
        <div className="absolute inset-0 bg-gradient-primary"></div>

        {/* Background Decorative Elements */}
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-300 rounded-full opacity-20 -mb-16 -ml-16"></div>
        <div className="absolute bottom-20 right-10 w-20 h-20 bg-indigo-300 rounded-full opacity-15"></div>
        <div className="absolute top-20 left-10 w-16 h-16 bg-indigo-300 rounded-full opacity-10"></div>

        {/* Main Content */}
        <div className="relative z-10 flex flex-col items-center text-center px-8">
          {/* Logo Container with Glass Effect */}
          <div className="mb-12 p-6 rounded-3xl bg-white/20 backdrop-blur-sm border border-white/30 shadow-2xl">
            <Logo size="xl" variant="default" />
          </div>

          {/* App Title */}
          <h1 className="text-4xl font-bold text-white mb-4 tracking-wide">
            Zaika
          </h1>

          {/* Subtitle */}
          <p className="text-xl text-white/90 mb-2 font-medium">
            Mumbai Style Chinese & Indian
          </p>

          {/* Features */}
          <div className="flex items-center space-x-2 mb-12 text-white/80">
            <span className="text-green-300">★</span>
            <span className="text-sm">Authentic</span>
            <span className="text-white/60">•</span>
            <span className="text-sm">Fresh</span>
            <span className="text-white/60">•</span>
            <span className="text-sm">Delicious</span>
            <span className="text-green-300">★</span>
          </div>

          {/* Loading Indicator */}
          <div className="flex flex-col items-center">
            <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin mb-4"></div>
            <p className="text-white/80 text-sm">Loading delicious experience...</p>
          </div>

          {/* NEXORA Credit - Professional Styling */}
          <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 w-full max-w-sm px-4">
            <div className="bg-gradient-to-r from-white/15 to-white/10 backdrop-blur-md rounded-2xl px-8 py-4 border border-white/25 shadow-2xl">
              <div className="text-center space-y-1">
                <p className="text-white/95 text-sm font-medium tracking-wide">
                  Developed by{" "}
                  <a 
                    href="https://www.nexora.lt/" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-yellow-300 font-bold hover:text-white transition-all duration-300 underline decoration-2 underline-offset-3 hover:decoration-white hover:underline-offset-4 hover:scale-105 inline-block"
                  >
                    NEXORA
                  </a>
                </p>
                <p className="text-white/75 text-xs font-medium tracking-wider uppercase">
                  Technology Solution Provider
                </p>
                <div className="flex items-center justify-center mt-2 space-x-1">
                  <div className="w-1 h-1 bg-yellow-300 rounded-full"></div>
                  <div className="w-1 h-1 bg-white/60 rounded-full"></div>
                  <div className="w-1 h-1 bg-yellow-300 rounded-full"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-primary">
      <div className="text-center text-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-4"></div>
        <p>Redirecting to Zaika Delivery Portal...</p>
      </div>
    </div>
  );
};

export default Index;
