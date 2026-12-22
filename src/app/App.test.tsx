import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';
import { AuthProvider } from '../auth/AuthProvider';

describe('Wanger MedTrack application shell', () => {
  it('renders the Persian product navigation and preview warning', () => {
    const markup = renderToStaticMarkup(<AuthProvider><App /></AuthProvider>);
    expect(markup).toContain('Wanger');
    expect(markup).toContain('داروها');
    expect(markup).toContain('سوابق مصرف');
    expect(markup).toContain('حالت پیش‌نمایش');
    expect(markup).toContain('اطلاعات واقعی سلامت را تا اتصال پایگاه داده وارد نکن');
  });

  it('keeps AI assistance visibly disabled until safety work is complete', () => {
    const markup = renderToStaticMarkup(<AuthProvider><App /></AuthProvider>);
    expect(markup).toContain('دستیار هوشمند');
    expect(markup).toContain('آزمایشی');
  });

  it('renders an explicit medical boundary', () => {
    const markup = renderToStaticMarkup(<AuthProvider><App /></AuthProvider>);
    expect(markup).toContain('نه جایگزین مراقبت پزشکی');
  });
});
