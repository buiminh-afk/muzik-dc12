'use client';

import React, { createContext, useContext, useEffect, useCallback, useSyncExternalStore } from 'react';

export type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  accent: string;
  setAccent: (color: string) => void;
  resetAccent: () => void;
}

const STORAGE_KEY = 'yt_together_theme';
const ACCENT_KEY = 'yt_together_accent';
const DEFAULT_ACCENT = '#e87a35';
const THEME_EVENT = 'muzik-theme-change';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
}

function subscribe(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === ACCENT_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getSnapshot(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

function getServerSnapshot(): ThemeMode {
  return 'dark';
}

function getAccentSnapshot(): string {
  const saved = localStorage.getItem(ACCENT_KEY);
  return saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved : '';
}

function applyAccent(color: string) {
  const root = document.documentElement;
  if (!color) {
    ['--accent', '--accent-rgb', '--accent-hover', '--accent-soft', '--accent-fg'].forEach(key => root.style.removeProperty(key));
    return;
  }
  const channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const linear = channels.map(c => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  root.style.setProperty('--accent', color);
  root.style.setProperty('--accent-rgb', channels.join(' '));
  root.style.setProperty('--accent-hover', `color-mix(in srgb, ${color} 85%, ${luminance > 0.4 ? 'black' : 'white'})`);
  root.style.setProperty('--accent-soft', `rgb(${channels.join(' ')} / 0.14)`);
  root.style.setProperty('--accent-fg', luminance > 0.179 ? '#120d0a' : '#ffffff');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const accent = useSyncExternalStore(subscribe, getAccentSnapshot, () => '');

  useEffect(() => { applyAccent(accent); }, [accent]);

  const setAccent = useCallback((color: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    localStorage.setItem(ACCENT_KEY, color);
    applyAccent(color);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);
  const resetAccent = useCallback(() => {
    localStorage.removeItem(ACCENT_KEY);
    applyAccent('');
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, next);
      window.dispatchEvent(new Event(THEME_EVENT));
    }
    applyThemeToDocument(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getSnapshot();
    const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, accent: accent || DEFAULT_ACCENT, setAccent, resetAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
