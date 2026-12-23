// Paprastas Excel (.xlsx) failo kūrimas be papildomų paketų.
// .xlsx – tai ZIP archyvas su keliais XML failais. Čia ZIP darome be suspaudimo („store“),
// todėl užtenka CRC32 kontrolinės sumos ir kelių antraščių.

// ---------- Stiliai ----------

// Langelių stilių numeriai (atitinka <cellXfs> eilę styles.xml žemiau).
export const STYLE = {
  plain: 0,
  title: 1, // didelis žalias pavadinimas
  note: 2, // pilkas paaiškinimas
  header: 3, // balta ant žalios, stulpelių pavadinimai
  text: 4, // tekstas su rėmeliu
  number: 5, // skaičius su rėmeliu
  percent: 6, // procentai (0,45 rodoma kaip 45 %)
  done: 7, // „Įvykdyta“ – šviesiai žalias fonas
  bold: 8, // paryškintas tekstas (suvestinė)
  wrap: 9, // ilgas tekstas su rėmeliu, laužomas į kelias eilutes
};

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="5">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><color rgb="FF1F7A4D"/><name val="Calibri"/></font>
<font><sz val="10"/><color rgb="FF5F6B66"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F7A4D"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEAF4EE"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD5DCD8"/></left><right style="thin"><color rgb="FFD5DCD8"/></right><top style="thin"><color rgb="FFD5DCD8"/></top><bottom style="thin"><color rgb="FFD5DCD8"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="9" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---------- Lapo XML ----------

/** Pakeičia XML specialius simbolius, kad tekstas nesugadintų failo. */
export function escapeXml(text) {
  return (
    String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      // XML neleidžia nematomų valdymo simbolių (išskyrus tabuliaciją ir eilutės pabaigą).
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  );
}

/** Stulpelio raidė pagal numerį nuo 0: 0 → A, 1 → B, 26 → AA. */
export function columnLetter(index) {
  let letters = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/**
 * Vienas langelis. Skaičiai lieka skaičiais (Excel gali juos sumuoti),
 * tekstas įrašomas tiesiai (inlineStr), todėl formulės niekada nevykdomos.
 */
function cellXml(cell, ref) {
  if (cell === null || cell === undefined) return '';
  const { value, style = STYLE.plain } = typeof cell === 'object' ? cell : { value: cell };
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

/**
 * Sukuria lapo XML.
 * rows – eilučių masyvas; kiekvienas langelis yra reikšmė arba { value, style }.
 * widths – stulpelių plotis simboliais. freezeRow – kiek viršutinių eilučių lieka matomos slenkant.
 * filterRow – eilutė (nuo 1), kurioje stulpelių pavadinimai su filtrais.
 */
export function sheetXml({ rows, widths = [], freezeRow = 0, filterRow = 0 }) {
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const pane = freezeRow
    ? `<pane ySplit="${freezeRow}" topLeftCell="A${freezeRow + 1}" activePane="bottomLeft" state="frozen"/>`
    : '';
  const body = rows
    .map((row, r) => {
      const cells = row.map((cell, c) => cellXml(cell, `${columnLetter(c)}${r + 1}`)).join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const lastColumn = columnLetter(Math.max(1, ...rows.map((row) => row.length)) - 1);
  const filter = filterRow ? `<autoFilter ref="A${filterRow}:${lastColumn}${filterRow}"/>` : '';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>` +
    `${cols}<sheetData>${body}</sheetData>${filter}</worksheet>`
  );
}

/** Lapo pavadinimas Excel'yje: iki 31 simbolio, be []:*?/\ ženklų. */
export function safeSheetName(name) {
  const clean = String(name)
    .replace(/[[\]:*?/\\]/g, ' ')
    .trim()
    .slice(0, 31);
  return clean || 'Sheet1';
}

/** Lapų pavadinimai be pasikartojimų: Excel neatidaro failo, kuriame du lapai vienodu vardu. */
function uniqueSheetNames(sheets) {
  const used = new Set();
  return sheets.map(({ sheetName }) => {
    const base = safeSheetName(sheetName);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 27)} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** Visi .xlsx failai: bendri ir po vieną kiekvienam lapui. Lapo numeris prasideda nuo 1. */
function workbookFiles(sheets) {
  const names = uniqueSheetNames(sheets);
  const each = (build) => sheets.map((_, i) => build(i + 1, names[i])).join('');
  const sheetFiles = sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)]);
  return {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      each(
        (n) =>
          `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      ) +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>',
    'xl/workbook.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${each((n, name) => `<sheet name="${escapeXml(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      each(
        (n) =>
          `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`,
      ) +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>',
    'xl/styles.xml': STYLES_XML,
    ...Object.fromEntries(sheetFiles),
  };
}

// ---------- ZIP (be suspaudimo) ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** CRC32 kontrolinė suma – ZIP ja tikrina, ar failas nesugadintas. */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Sudeda failus į ZIP archyvą. files – { 'kelias/failas.xml': 'turinys' }. Grąžina baitus. */
export function zipFiles(files) {
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const crc = crc32(data);

    // Vietinė antraštė (30 baitų) + pavadinimas + duomenys.
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // reikalinga ZIP versija 2.0
    local.setUint16(8, 0, true); // 0 = be suspaudimo
    local.setUint16(12, 0x21, true); // data: 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    // Įrašas centriniame kataloge (46 baitai) + pavadinimas.
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(14, 0x21, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);

    offset += 30 + name.length + data.length;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const count = Object.keys(files).length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const result = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let position = 0;
  for (const part of all) {
    result.set(part, position);
    position += part.length;
  }
  return result;
}

/** Sukuria .xlsx failo baitus. Kiekvienas lapas – { sheetName, rows, widths, ... } (žr. sheetXml). */
export function buildXlsx(...sheets) {
  return zipFiles(workbookFiles(sheets));
}
