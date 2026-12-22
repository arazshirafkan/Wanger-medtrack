import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('Wanger MedTrack application shell', () => {
  it('renders the product identity and primary capabilities', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('Wanger');
    expect(markup).toContain('Medication schedule');
    expect(markup).toContain('Dose tracking');
    expect(markup).toContain('Health records');
    expect(markup).toContain('Helpful insights');
  });

  it('clearly states that the product does not provide medical advice', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('not a source of medical advice');
    expect(markup).toContain('never tells you how to change or make up a dose');
  });

  it('renders accessible landmarks and a labeled capabilities section', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('<main');
    expect(markup).toContain('<header');
    expect(markup).toContain('aria-label="Platform capabilities"');
    expect(markup).toContain('<footer');
  });
});
