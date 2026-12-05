import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no scrollIntoView / requestAnimationFrame-driven layout.
Element.prototype.scrollIntoView = function () {};

afterEach(() => cleanup());

// Newer Node versions ship their own (file-backed, usually broken) localStorage that
// hides the one from jsdom. When it has no working clear(), use a plain in-memory one.
function memoryStorage(): Storage {
  let data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data = new Map();
    },
    getItem: (k: string) => (data.has(String(k)) ? (data.get(String(k)) as string) : null),
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    removeItem: (k: string) => {
      data.delete(String(k));
    },
    setItem: (k: string, v: string) => {
      data.set(String(k), String(v));
    },
  };
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  let ok = false;
  try {
    ok = typeof (globalThis as any)[name]?.clear === 'function';
  } catch {
    ok = false;
  }
  if (!ok) {
    Object.defineProperty(globalThis, name, { value: memoryStorage(), configurable: true, writable: true });
    if (typeof window !== 'undefined' && window !== (globalThis as any)) {
      Object.defineProperty(window, name, { value: (globalThis as any)[name], configurable: true, writable: true });
    }
  }
}
