import { describe, expect, it } from 'vitest';
import { readyFiles } from './readers';
import type { Attachment } from './attachments';

const file = (kind: Attachment['kind'], name: string, mime: string) => {
  const blob = new Blob(['sample'], { type: mime });
  return { id: name, name, mime, size: blob.size, kind, blob } satisfies Attachment;
};

describe('shared attachment preparation', () => {
  it('keeps image/video/audio attachments available for multimodal routing', async () => {
    const input = [file('image', 'screen.png', 'image/png'), file('video', 'clip.mp4', 'video/mp4'), file('audio', 'voice.mp3', 'audio/mpeg')];
    const prepared = await readyFiles(input, {});
    expect(prepared.files.map((f) => f.kind)).toEqual(['image', 'video', 'audio']);
    expect(prepared.files.map((f) => f.name)).toEqual(input.map((f) => f.name));
  });
});
