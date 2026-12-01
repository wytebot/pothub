import { describe, expect, it } from 'vitest';
import { nativeKinds, unreadable } from './text';
import type { Attachment } from '../agent/attachments';

const media = (kind: Attachment['kind'], name: string, mime: string): Attachment => {
  const blob = new Blob(['x'], { type: mime });
  return { id: name, name, mime, size: blob.size, kind, blob };
};

describe('multimodal provider capability routing', () => {
  it('recognizes vision and document support on compatible providers', () => {
    expect(nativeKinds('gemini')).toContain('image');
    expect(nativeKinds('gemini')).toContain('video');
    expect(nativeKinds('openai')).toContain('image');
    expect(nativeKinds('anthropic')).toContain('image');
  });
  it('keeps unsupported media out of incompatible provider requests', () => {
    const img = media('image', 'screen.png', 'image/png');
    const audio = media('audio', 'voice.mp3', 'audio/mpeg');
    expect(unreadable('openai', [img, audio])).toEqual([audio]);
    expect(unreadable('gemini', [img, audio])).toEqual([]);
  });
});
