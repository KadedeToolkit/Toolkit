
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Extend window interface for hideLoadingScreen function
declare global {
  interface Window {
    hideLoadingScreen?: () => void;
  }
}

console.log('Text to Image Generator React app starting...');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

try {
  const root = ReactDOM.createRoot(rootElement);
  
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  
  console.log('Text to Image Generator React app rendered successfully');
  
  // Call hideLoadingScreen if available (for compatibility)
  if (window.hideLoadingScreen) {
    window.hideLoadingScreen();
  }
  
} catch (error) {
  console.error('Error during React initialization:', error);
  throw error;
}
