import { describe, expect, it } from 'vitest';
import { MEDIA_BASE, videoUrl } from './media';

describe('videoUrl', () => {
  it('peker på release-vedlegget', () => {
    expect(videoUrl('ad/socials.mp4')).toBe(`${MEDIA_BASE}socials.mp4`);
    expect(videoUrl('ad/socials.webm')).toBe(`${MEDIA_BASE}socials.webm`);
    expect(MEDIA_BASE).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/$/);
  });
  it('fulle adresser og egen kilde', () => {
    expect(videoUrl('https://cdn.example/x.mp4')).toBe('https://cdn.example/x.mp4');
    expect(videoUrl('ad/socials.mp4', '/media/')).toBe('/media/socials.mp4');
  });
});
