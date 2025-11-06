import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './utils/sampleCustomerData'
import { PrintService } from './services/printService'
import { storageIntegration } from './utils/storageIntegration'

// Initialize print queue protection to prevent automatic printing on printer reconnection
PrintService.initializeQueueProtection();

// Initialize storage integration system
storageIntegration.initialize().catch(error => {
  console.warn('⚠️ Storage integration failed to initialize:', error);
  console.log('📝 App will continue with localStorage only');
});

createRoot(document.getElementById("root")!).render(<App />);
