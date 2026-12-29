import { describe, expect, it } from 'vitest';
import { extensionForImage } from './vehicle-images.storage.js';

const file = (content: Buffer, mimetype = 'image/png') => ({
    originalname: 'car.png',
    mimetype,
    size: content.length,
    buffer: content,
});

describe('vehicle photo content check', () => {
    it('uses the real content, not the announced type', () => {
        const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
        const webp = Buffer.from('RIFF0000WEBPVP8 ', 'latin1');
        expect(extensionForImage(file(png))).toBe('.png');
        expect(extensionForImage(file(Buffer.from([0xff, 0xd8, 0xff, 0xe0])))).toBe('.jpg');
        expect(extensionForImage(file(webp, 'image/jpeg'))).toBe('.webp');
    });

    it('refuses a page or a script renamed as an image', () => {
        expect(() => extensionForImage(file(Buffer.from('<html><script>alert(1)</script>')))).toThrow(
            /not a valid JPEG, PNG or WebP/,
        );
        expect(() => extensionForImage(file(Buffer.alloc(0)))).toThrow();
    });
});
