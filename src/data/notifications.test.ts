import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPushPermissionState } from './notifications';

afterEach(() => {
  vi.unstubAllGlobals();
});

function installSupportedBrowser(permission: NotificationPermission, secure = true) {
  vi.stubGlobal('window', { isSecureContext: secure, Notification: { permission } });
  vi.stubGlobal('navigator', { serviceWorker: {} });
  vi.stubGlobal('Notification', { permission });
  // PushManager is feature-detected on the window object.
  (window as unknown as Record<string, unknown>).PushManager = {};
}

describe('browser Web Push permission state', () => {
  it('reports unsupported when browser APIs are missing', () => {
    vi.stubGlobal('window', undefined);
    expect(getPushPermissionState()).toBe('unsupported');
  });

  it('requires a secure context before attempting push setup', () => {
    installSupportedBrowser('default', false);
    expect(getPushPermissionState()).toBe('insecure');
  });

  it.each(['default', 'granted', 'denied'] as const)('reports the browser permission state: %s', (permission) => {
    installSupportedBrowser(permission);
    expect(getPushPermissionState()).toBe(permission);
  });
});
