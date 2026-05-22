import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App as CapacitorApp } from '@capacitor/app';
import { getLoginUrl } from '@base44/sdk/dist/utils/auth-utils';
import { appParams } from '@/lib/app-params';

const DEFAULT_NATIVE_AUTH_SCHEME = 'com.vault.impactVault';
const DEFAULT_NATIVE_AUTH_HOST = 'auth';

const getAuthScheme = () => import.meta.env.VITE_NATIVE_AUTH_SCHEME || DEFAULT_NATIVE_AUTH_SCHEME;
const getAuthHost = () => import.meta.env.VITE_NATIVE_AUTH_HOST || DEFAULT_NATIVE_AUTH_HOST;

const toStorageKey = (paramName) => `base44_${paramName}`;
const isAuthCallbackUrl = (url) => url?.startsWith(`${getAuthScheme()}://`);

export const isNativeRuntime = () => Capacitor.isNativePlatform();

export const getNativeAuthRedirectUrl = () => `${getAuthScheme()}://${getAuthHost()}`;

const parseAuthParams = (incomingUrl) => {
  const parsedUrl = new URL(incomingUrl);
  const params = new URLSearchParams(parsedUrl.search);

  if (parsedUrl.hash && parsedUrl.hash.includes('=')) {
    const hash = parsedUrl.hash.startsWith('#') ? parsedUrl.hash.slice(1) : parsedUrl.hash;
    const hashParams = new URLSearchParams(hash);
    hashParams.forEach((value, key) => {
      if (!params.has(key)) {
        params.set(key, value);
      }
    });
  }

  return params;
};

export const persistAuthParamsFromUrl = (incomingUrl) => {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }

  const params = parseAuthParams(incomingUrl);
  const token = params.get('access_token');
  const tokenCleared = params.get('clear_access_token') === 'true';

  if (tokenCleared) {
    window.localStorage.removeItem('base44_access_token');
    window.localStorage.removeItem('token');
    return true;
  }

  if (token) {
    window.localStorage.setItem('base44_access_token', token);
    window.localStorage.setItem('token', token);
  }

  const knownParams = ['app_id', 'app_base_url', 'functions_version', 'from_url'];
  knownParams.forEach((key) => {
    const value = params.get(key);
    if (value) {
      window.localStorage.setItem(toStorageKey(key), value);
    }
  });

  return Boolean(token) || tokenCleared;
};

const handleNativeAuthCallback = async (incomingUrl, onAuthCallback) => {
  if (!isAuthCallbackUrl(incomingUrl)) {
    return false;
  }

  const changed = persistAuthParamsFromUrl(incomingUrl);

  try {
    await Browser.close();
  } catch {
    // Browser.close throws when no browser is open.
  }

  if (changed) {
    onAuthCallback?.(incomingUrl);
  }

  return changed;
};

export const addNativeAuthListener = async (onAuthCallback) => {
  const launchUrl = await CapacitorApp.getLaunchUrl();
  if (launchUrl?.url) {
    await handleNativeAuthCallback(launchUrl.url, onAuthCallback);
  }

  const listener = await CapacitorApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url) {
      return;
    }

    await handleNativeAuthCallback(url, onAuthCallback);
  });

  return () => listener.remove();
};

export const openNativeLogin = async (nextUrl, onAuthCallback) => {
  const { appBaseUrl, appId } = appParams;

  if (!appBaseUrl || !appId) {
    throw new Error('Missing appBaseUrl or appId for native login flow.');
  }

  const targetUrl = nextUrl || window.location.href;
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(toStorageKey('from_url'), targetUrl);
  }

  // Use native deep link as callback so browser redirects back to app
  const callbackUrl = getNativeAuthRedirectUrl();

  const loginUrl = getLoginUrl(callbackUrl, {
    serverUrl: appBaseUrl,
    appId
  });

  await Browser.open({
    url: loginUrl,
    presentationStyle: 'fullscreen'
  });
};

export const handleAuthCallbackPage = async (onAuthCallback) => {
  // Close the browser when the callback page loads
  try {
    await Browser.close();
  } catch {
    // Browser may already be closed
  }

  // Refresh auth state (token should now be in localStorage)
  onAuthCallback?.();
};
