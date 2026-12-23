import { describe, expect, it } from 'vitest';
import {
  buildXlsx,
  columnLetter,
  crc32,
  escapeXml,
  safeSheetName,
  sheetXml,
} from '../src/js/xlsx.js';

describe('xlsx', () => {
  it('stulpelių raidės kaip Excel', () => {
    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(25)).toBe('Z');
    expect(columnLetter(26)).toBe('AA');
  });

  it('CRC32 sutampa su žinoma reikšme', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('pakeičia XML specialius simbolius', () => {
    expect(escapeXml('<a & "b">')).toBe('&lt;a &amp; &quot;b&quot;&gt;');
  });

  it('formulė įrašoma kaip tekstas, ne vykdoma', () => {
    const xml = sheetXml({ rows: [['=HYPERLINK("x")', 4.5]] });
    expect(xml).toContain(
      't="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;)</t>',
    );
    expect(xml).toContain('<c r="B1" s="0"><v>4.5</v></c>');
  });

  it('lapo pavadinime nėra draudžiamų ženklų', () => {
    expect(safeSheetName('8/B [a]')).toBe('8 B  a');
    expect(safeSheetName('')).toBe('Sheet1');
  });

  it('failas prasideda ZIP antrašte', () => {
    const bytes = buildXlsx({ sheetName: '8B', rows: [['a']] });
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it('keli lapai: kiekvienas savo faile, vienodi pavadinimai atskiriami', () => {
    const sheet = { sheetName: 'Dienynui', rows: [['a']] };
    const content = new TextDecoder().decode(buildXlsx(sheet, sheet));
    expect(content).toContain('xl/worksheets/sheet2.xml');
    expect(content).toContain('name="Dienynui (2)" sheetId="2" r:id="rId2"');
    expect(content).toContain('Id="rId3"');
  });
});
