import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    configured: false,
    loading: false,
    session: null,
    user: null,
    authError: '',
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('Wanger MedTrack application shell', () => {
  it('renders the Persian product navigation and preview warning', () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain('Wanger');
    expect(markup).toContain('داروها');
    expect(markup).toContain('سوابق مصرف');
    expect(markup).toContain('حالت پیش‌نمایش');
    expect(markup).toContain('ثبت سوابق مصرف تا تکمیل فاز بعدی همچنان پیش‌نمایش است');
  });

  it('keeps AI assistance visibly disabled until safety work is complete', () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain('دستیار هوشمند');
    expect(markup).toContain('آزمایشی');
  });

  it('uses the responsive workspace shell and semantic navigation landmarks', () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain('class="app-shell"');
    expect(markup).toContain('aria-label="ناوبری اصلی"');
    expect(markup).toContain('class="sidebar"');
    expect(markup).toContain('class="workspace"');
  });

  it('renders an explicit medical boundary', () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain('نه جایگزین مراقبت پزشکی');
  });
});
