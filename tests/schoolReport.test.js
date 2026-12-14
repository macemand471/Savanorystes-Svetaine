import { describe, expect, it } from 'vitest';
import { buildDocx, columnWidths } from '../src/js/docx.js';
import { schoolReportData, schoolReportDocx, schoolReportXlsx } from '../src/js/schoolReport.js';

const classes = [
  { id: '5a', teacher: 'Rasa K.', students: 20, done: 18 },
  { id: '6a', teacher: 'Tomas L.', students: 20, done: 2 },
];

const labels = {
  title: 'Mokyklos ataskaita',
  school: 'Pavyzdinė gimnazija',
  yearLabel: 'Mokslo metai',
  year: '2026–2027',
  dateLabel: 'Data',
  date: '2026-12-14',
  headers: ['Klasė', 'Klasės vadovas', 'Mokinių', 'Įvykdė normą', 'Būsena'],
  status: { good: 'Gerai sekasi', progress: 'Vyksta', behind: 'Atsilieka' },
  totalLabel: 'Iš viso',
  studentsLabel: 'mokinių',
  doneLabel: 'įvykdė normą',
};

/** ZIP be suspaudimo, todėl XML tekstą galima rasti tiesiai baituose. */
const text = (bytes) => new TextDecoder().decode(bytes);

describe('mokyklos ataskaita', () => {
  it('eilutės, būsenos ir suvestinė', () => {
    const data = schoolReportData(classes, labels);
    expect(data.title).toBe('Mokyklos ataskaita · Pavyzdinė gimnazija');
    expect(data.rows[0]).toEqual(['5a', 'Rasa K.', 20, 18, 'Gerai sekasi']);
    expect(data.rows[1][4]).toBe('Atsilieka');
    expect(data.summary).toBe('Iš viso: 40 mokinių, 20 įvykdė normą (50%)');
  });

  it('Excel failas – ZIP su lapu', () => {
    const bytes = schoolReportXlsx(classes, labels);
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]);
    expect(text(bytes)).toContain('xl/worksheets/sheet1.xml');
    expect(text(bytes)).toContain('Rasa K.');
  });

  it('Word failas – ZIP su dokumentu ir lentele', () => {
    const bytes = schoolReportDocx(classes, labels);
    const content = text(bytes);
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]);
    expect(content).toContain('word/document.xml');
    expect(content).toContain('<w:tbl>');
    expect(content).toContain('Tomas L.');
  });

  it('Word tekste specialūs simboliai pakeičiami', () => {
    const bytes = buildDocx({ title: 'A & <B>', headers: ['x'], rows: [['1']] });
    expect(text(bytes)).toContain('A &amp; &lt;B&gt;');
  });
});

describe('Word lentelės stulpeliai', () => {
  it('kiekvienas stulpelis turi plotį (kitaip Word juos suspaudžia)', () => {
    const content = new TextDecoder().decode(
      buildDocx({ title: 'T', headers: ['Klasė', 'Klasės vadovas'], rows: [['5a', 'Rasa K.']] }),
    );
    expect(content).toContain('<w:tblGrid><w:gridCol');
    expect(content).toContain('<w:tblLayout w:type="fixed"/>');
    expect(content).toContain('<w:tcW w:w=');
  });

  it('platesnis tekstas – platesnis stulpelis, kartu ne platesni už puslapį', () => {
    const widths = columnWidths(['Klasė', 'Klasės vadovas'], [['5a', 'Andrius Š.']]);
    expect(widths[1]).toBeGreaterThan(widths[0]);
    expect(widths[0] + widths[1]).toBeLessThanOrEqual(9638);
  });
});
