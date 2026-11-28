import { describe, it, expect } from 'vitest';
import manifest from './manifest';

describe('Next.js PWA Manifest Configuration', () => {
  it('generates valid standalone PWA manifest metadata', () => {
    const data = manifest();
    expect(data.name).toBe('Learnova Global Learning Ecosystem');
    expect(data.short_name).toBe('Learnova');
    expect(data.display).toBe('standalone');
    expect(data.start_url).toBe('/dashboard');
    expect(data.theme_color).toBe('#080c14');
    expect(data.background_color).toBe('#080c14');
  });

  it('declares 192x192 and 512x512 SVG icons', () => {
    const data = manifest();
    expect(data.icons).toBeDefined();
    expect(data.icons?.length).toBe(2);

    const icon192 = data.icons?.find((i) => i.sizes === '192x192');
    expect(icon192).toBeDefined();
    expect(icon192?.src).toBe('/icon-192.svg');
    expect(icon192?.type).toBe('image/svg+xml');

    const icon512 = data.icons?.find((i) => i.sizes === '512x512');
    expect(icon512).toBeDefined();
    expect(icon512?.src).toBe('/icon-512.svg');
    expect(icon512?.type).toBe('image/svg+xml');
  });
});
