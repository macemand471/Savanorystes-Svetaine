import { describe, expect, it } from 'vitest';
import { errorCorrection, qrFileName, qrMatrix } from '../src/js/qr.js';

describe('QR kodas', () => {
  it('klaidų taisymo baitai sutampa su standarto pavyzdžiu', () => {
    // ISO/IEC 18004 priedo pavyzdys „01234567“ (1-M versija): 16 duomenų baitų -> 10 taisymo baitų.
    const data = [16, 32, 12, 86, 97, 128, 236, 17, 236, 17, 236, 17, 236, 17, 236, 17];
    expect(errorCorrection(data, 10)).toEqual([165, 36, 212, 193, 237, 54, 199, 135, 44, 85]);
  });

  it('klasės nuoroda telpa į 29×29 kodą su kampų kvadratais', () => {
    const modules = qrMatrix('https://voluntis.lt/mokinys?kodas=K7B4QX');
    expect(modules).toHaveLength(29);
    // Viršutinio kairiojo kampo kvadratas: juodas rėmelis, baltas žiedas, juodas centras.
    expect(modules[0].slice(0, 7)).toEqual(Array(7).fill(true));
    expect(modules[1].slice(0, 7)).toEqual([true, false, false, false, false, false, true]);
    expect(modules[3][3]).toBe(true);
  });

  it('per ilgas tekstas – klaida', () => {
    expect(() => qrMatrix('x'.repeat(100))).toThrow();
  });

  it('PNG failo pavadinimas be lietuviškų raidžių ir tarpų', () => {
    expect(qrFileName('7 A klasė')).toBe('voluntis-7-a-klase-qr.png');
    expect(qrFileName('5b/č')).toBe('voluntis-5b-c-qr.png');
    expect(qrFileName('')).toBe('voluntis-klase-qr.png');
  });
});
