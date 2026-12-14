// Paprastas Word (.docx) failo kūrimas be papildomų paketų.
// .docx, kaip ir .xlsx, yra ZIP archyvas su keliais XML failais, todėl naudojame tą patį
// ZIP kūrimą ir XML simbolių keitimą iš xlsx.js.
import { escapeXml, zipFiles } from './xlsx.js';

// Spalvos be „#“, kaip jų nori Word (tos pačios kaip svetainės žalia ir šviesiai žalia).
const GREEN = '1F7A4D';
const LIGHT_GREEN = 'EAF4EE';
const GREY = '5F6B66';
const BORDER = 'D5DCD8';

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

/**
 * Teksto gabalas (run). size – dydis taškais, color – spalva be „#“.
 * Word dydį skaičiuoja pustaškiais, todėl dauginame iš 2.
 */
function runXml(text, { bold = false, size = 11, color = '' } = {}) {
  const props = [
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>',
    bold ? '<w:b/>' : '',
    color ? `<w:color w:val="${color}"/>` : '',
    `<w:sz w:val="${size * 2}"/>`,
  ].join('');
  return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

/** Pastraipa su vienu teksto gabalu. after – tarpas po pastraipa (1/20 taško). */
function paragraphXml(text, style = {}, after = 120) {
  return `<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr>${runXml(text, style)}</w:p>`;
}

/** Vienas lentelės langelis. fill – fono spalva, center – centruoti tekstą. */
function cellXml(value, { fill = '', center = false, ...textStyle } = {}) {
  const shading = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
  const align = center ? '<w:jc w:val="center"/>' : '';
  return (
    `<w:tc><w:tcPr>${shading}</w:tcPr>` +
    `<w:p><w:pPr><w:spacing w:after="0"/>${align}</w:pPr>${runXml(String(value), textStyle)}</w:p>` +
    '</w:tc>'
  );
}

/** Ar langelyje skaičius (pvz. 12, „4,5“, „45%“)? Tokius centruojame. */
function isNumberLike(value) {
  return typeof value === 'number' || /^\d[\d.,]*\s?%?$/.test(String(value));
}

/**
 * Lentelė per visą puslapio plotį: stulpelių pavadinimai balti ant žalios, kitos eilutės su
 * plonais rėmeliais. Skaičiai centruojami. highlight(row) – ar eilutę paryškinti šviesiai žaliai.
 */
function tableXml(headers, rows, highlight) {
  const border = `w:val="single" w:sz="4" w:space="0" w:color="${BORDER}"`;
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} ${border}/>`)
    .join('');
  const head = headers
    .map((name) => cellXml(name, { fill: GREEN, color: 'FFFFFF', bold: true }))
    .join('');
  const body = rows
    .map((row) => {
      const fill = highlight(row) ? LIGHT_GREEN : '';
      const cells = row
        .map((value) => cellXml(value, { fill, center: isNumberLike(value) }))
        .join('');
      return `<w:tr>${cells}</w:tr>`;
    })
    .join('');
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>' +
    `<w:tblBorders>${borders}</w:tblBorders>` +
    '<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>' +
    '</w:tblPr>' +
    // Stulpelių pavadinimų eilutė kartojasi kiekvieno puslapio viršuje.
    `<w:tr><w:trPr><w:tblHeader/></w:trPr>${head}</w:tr>${body}</w:tbl>`
  );
}

/**
 * Sukuria .docx failo baitus: pavadinimas, kelios pilkos pastabos, lentelė ir suvestinė apačioje.
 * report – { title, notes: [], headers: [], rows: [[...]], summary, highlight?(row) }.
 */
export function buildDocx({
  title,
  notes = [],
  headers,
  rows,
  summary = '',
  highlight = () => false,
}) {
  const body = [
    paragraphXml(title, { bold: true, size: 16, color: GREEN }, 80),
    ...notes.map((note, i) =>
      paragraphXml(note, { size: 10, color: GREY }, i === notes.length - 1 ? 240 : 0),
    ),
    tableXml(headers, rows, highlight),
    summary
      ? `<w:p><w:pPr><w:spacing w:before="240"/></w:pPr>${runXml(summary, { bold: true })}</w:p>`
      : '',
    // A4 puslapis su 2 cm paraštėmis (1 cm = 567 vienetai).
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>' +
      '</w:sectPr>',
  ].join('');

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;

  return zipFiles({
    '[Content_Types].xml': CONTENT_TYPES,
    '_rels/.rels': ROOT_RELS,
    'word/document.xml': document,
  });
}
