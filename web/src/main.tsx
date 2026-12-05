import { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { App } from './App';

// Polyfill Promise.withResolvers for older desktop browsers if needed
const promiseWithStatic = Promise as PromiseConstructor & {
  withResolvers?: <T>() => {
    promise: Promise<T>;
    resolve: (value: T | PromiseLike<T>) => void;
    reject: (reason?: unknown) => void;
  };
};

if (typeof promiseWithStatic.withResolvers !== 'function') {
  promiseWithStatic.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

// Capture beforeinstallprompt globally before React mounts
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__lexArhivDeferredPrompt = e as never;
});

registerSW({
  immediate: true
});

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Neočekivana pogreška aplikacije.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('LexArhiv error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#0B1220] p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#131E31] border border-[#2D3E59] p-6 space-y-3 shadow-lg">
            <h1 className="text-base font-bold text-[#F1ECE1]">
              Došlo je do pogreške pri pokretanju LexArhiva
            </h1>
            <p className="text-xs text-[#A7B2C4]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#E5B85C] text-[#0F1E36] hover:bg-[#d5a74d] cursor-pointer"
            >
              Ponovno učitaj aplikaciju
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
