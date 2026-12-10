import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/shared/AppErrorBoundary.tsx';
import { installGlobalErrorReporter } from './lib/errorReporter.ts';
import './index.css';

installGlobalErrorReporter();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
