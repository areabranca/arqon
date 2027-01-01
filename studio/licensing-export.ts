import { zipSync, strToU8 } from 'fflate'
import { pdmLabels } from '../sdk/feira.js'
import type { Dossier } from '../sdk/licensing.js'
import type { BillItem } from '../sdk/bill.js'

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const esc = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const sheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const types = 'application/vnd.openxmlformats-officedocument.'
function rels(entries: string[][]) {
  return (
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    entries
      .map(
        ([kind, path], i) =>
          '<Relationship Id="rId' +
          (i + 1) +
          '" Type="' +
          office +
          '/' +
          kind +
          '" Target="' +
          path +
          '"/>',
      )
      .join('') +
    '</Relationships>'
  )
}
function officeFile(main: string, parts: Record<string, [string, string]>) {
  const content = Object.entries(parts)
    .filter(([, p]) => p[0])
    .map(
      ([path, [type]]) =>
        '<Override PartName="/' + path + '" ContentType="' + types + type + '+xml"/>',
    )
    .join('')
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      xml +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        content +
        '</Types>',
    ),
    '_rels/.rels': strToU8(xml + rels([['officeDocument', main]])),
  }
  for (const [path, [, data]] of Object.entries(parts)) files[path] = strToU8(xml + data)
  return zipSync(files)
}
const context = (d: Dossier) => [
  d.building + '  /  ' + d.municipal + '  /  ' + d.operation,
  'Ato ' + (d.settings.action || 'por datar') + '  ·  ' + d.advice,
  'Rascunho  ·  ' + d.draftRevision,
]
function memo(d: Dossier) {
  const paragraph = (v: string, size = 22, bold = false, color = '203942', heading = false) =>
    '<w:p><w:pPr>' +
    (heading ? '<w:keepNext/>' : '') +
    '<w:spacing w:before="' +
    (heading ? 190 : 0) +
    '" w:after="110" w:line="300" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>' +
    (bold ? '<w:b/>' : '') +
    '<w:color w:val="' +
    color +
    '"/><w:sz w:val="' +
    size +
    '"/></w:rPr><w:t xml:space="preserve">' +
    esc(v) +
    '</w:t></w:r></w:p>'
  const head = (v: string) => paragraph(v, 25, true, '106D62', true)
  const body = [
    paragraph(
      'ARQON     /     ARQUITETURA                                      RASCUNHO PARA REVISÃO',
      18,
      true,
      '106D62',
    ),
    paragraph('Memória descritiva e justificativa', 37, true),
    ...context(d).map((s) => paragraph(s, 18, false, '45636C')),
    ...d.memo.flatMap(({ title, text }, i) => [
      head(String(i + 1).padStart(2, '0') + '    ' + title),
      ...text.split('\n').map((s) => paragraph(s)),
    ]),
    head('Revisão do projeto'),
    paragraph(
      'Conferir a proposta com as peças desenhadas e o quadro sinóptico anexo. Os valores geométricos dependem das regras de medição municipais. Completar os campos entre parênteses retos e justificar cada parâmetro antes da assinatura.',
    ),
    ...d.issues.map((s) => paragraph('•  ' + s, 20, false, '854518')),
    head('Referências de trabalho · ' + d.reviewed),
    ...d.sources.map(([label, url]) => paragraph(label + '  ·  ' + url, 17, false, '45636C')),
  ].join('')
  return officeFile('word/document.xml', {
    'word/document.xml': [
      'wordprocessingml.document.main',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        body +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1190" w:bottom="1080" w:left="1190" w:header="540" w:footer="540" w:gutter="0"/></w:sectPr></w:body></w:document>',
    ],
  })
}
type Cell = number | string | null | { formula: string; value: number | null }
type Row = Cell[]
const styles =
  '<styleSheet xmlns="' +
  sheet +
  '"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00####"/></numFmts><fonts count="5">' +
  ['203942', 'FFFFFF', '126858', 'A22B23', '874505']
    .map(
      (c, i) =>
        '<font>' +
        (i ? '<b/>' : '') +
        '<sz val="' +
        (i === 2 ? 14 : 11) +
        '"/><color rgb="FF' +
        c +
        '"/><name val="Calibri"/></font>',
    )
    .join('') +
  '</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  ['125E56', 'EBF5F2']
    .map(
      (c) =>
        '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
        c +
        '"/><bgColor indexed="64"/></patternFill></fill>',
    )
    .join('') +
  '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">' +
  [
    [0, 0, 0],
    [1, 2, 0],
    [2, 0, 0],
    [0, 3, 0],
    [0, 3, 164],
    [3, 0, 0],
    [4, 0, 0],
  ]
    .map(
      ([font, fill, num]) =>
        '<xf xfId="0" borderId="0" fontId="' +
        font +
        '" fillId="' +
        fill +
        '" numFmtId="' +
        num +
        '" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"' +
        (num ? ' horizontal="right" indent="1"' : '') +
        '/></xf>',
    )
    .join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
function table(
  d: Dossier,
  title: string,
  widths: number[],
  header: string[],
  body: Row[],
  notes: string[],
  filterRows = body.length,
) {
  const col = (i: number) => String.fromCharCode(65 + i)
  const last = col(widths.length - 1)
  const intro = [title, ...context(d), ...notes]
  const rows: Row[] = [...intro.map((s) => [s]), header, ...body]
  const merges = intro
    .map((_, i) => '<mergeCell ref="A' + (i + 1) + ':' + last + (i + 1) + '"/>')
    .join('')
  const line = intro.length + 1
  const content = rows
    .map((row, i) => {
      const merged = i < intro.length
      const lines = Math.max(
        ...row.map((v, j) =>
          Math.ceil(
            String(v ?? '').length /
              (0.85 * (merged ? widths.reduce((a, b) => a + b, 0) : widths[j]!)),
          ),
        ),
      )
      const cells = row
        .map((v, j) => {
          const address = col(j) + (i + 1)
          const numeric = typeof v === 'number' || (v !== null && typeof v === 'object')
          let style = i === 0 ? 2 : i + 1 === line ? 1 : numeric ? 4 : i % 2 ? 3 : 0
          if (header[j] === 'Revisão PDM' && i >= line) {
            if (v === pdmLabels.outside) style = 5
            if (v === pdmLabels.review || v === pdmLabels.missing) style = 6
          }
          const base = '<c r="' + address + '" s="' + style + '"'
          if (typeof v === 'number') return base + '><v>' + v + '</v></c>'
          if (v !== null && typeof v === 'object')
            return (
              base +
              (v.value === null ? ' t="str"' : '') +
              '><f>' +
              esc(v.formula) +
              '</f><v>' +
              (v.value ?? '') +
              '</v></c>'
            )
          // Source text is always an inline string, even when it starts with "=".
          return (
            base +
            ' t="inlineStr"><is><t xml:space="preserve">' +
            esc(v ?? 'Por confirmar') +
            '</t></is></c>'
          )
        })
        .join('')
      return (
        '<row r="' +
        (i + 1) +
        '" ht="' +
        Math.min(409, Math.max(merged ? 25 : 30, lines * 16 + 8)) +
        '" customHeight="1">' +
        cells +
        '</row>'
      )
    })
    .join('')
  const page =
    '<worksheet xmlns="' +
    sheet +
    '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="' +
    (line > 10 ? 1 : line) +
    '" topLeftCell="A' +
    (line > 10 ? 2 : line + 1) +
    '" state="frozen"/></sheetView></sheetViews><cols>' +
    widths
      .map(
        (w, i) =>
          '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>',
      )
      .join('') +
    '</cols><sheetData>' +
    content +
    '</sheetData><autoFilter ref="A' +
    line +
    ':' +
    last +
    (line + filterRows) +
    '"/><mergeCells count="' +
    intro.length +
    '">' +
    merges +
    '</mergeCells><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'
  return officeFile('xl/workbook.xml', {
    'xl/workbook.xml': [
      'spreadsheetml.sheet.main',
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        office +
        '"><sheets><sheet name="' +
        esc(title) +
        '" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">&apos;' +
        esc(title) +
        '&apos;!$' +
        line +
        ':$' +
        line +
        '</definedName></definedNames><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>',
    ],
    'xl/_rels/workbook.xml.rels': [
      '',
      rels([
        ['worksheet', 'worksheets/sheet1.xml'],
        ['styles', 'styles.xml'],
      ]),
    ],
    'xl/styles.xml': ['spreadsheetml.styles', styles],
    'xl/worksheets/sheet1.xml': ['spreadsheetml.worksheet', page],
  })
}
export function licensingFiles(d: Dossier, label: (item: BillItem) => string = String) {
  const { estimate, missing, subtotal, benchmark, gross } = d.cost
  const summary = table(
    d,
    'Quadro sinóptico',
    [38, 17, 12, 54, 12, 16, 23],
    ['Parâmetro', 'Valor', 'Unidade', 'Base de medição', 'Critério', 'Limite', 'Revisão PDM'],
    d.areaRows.map((r) => [
      r.label,
      r.value,
      r.unit,
      r.basis,
      r.rule?.limit == null ? '' : r.rule.comparison === 'max' ? 'Máx.' : 'Mín.',
      r.rule?.limit ?? '',
      r.rule ? pdmLabels[r.rule.status] : '',
    ]),
    [
      'Geometria de estudo. Conferir os conceitos municipais, a soleira, as exclusões e a correspondência com o levantamento.',
      d.settings.allocation || 'Confirmar o desdobramento das áreas por uso, edifício e parcela.',
      ...(d.municipalStudy
        ? [
            d.municipalStudy.pack.instrument + ' · ' + d.municipalStudy.pack.source,
            [
              d.municipalStudy.evidence.mode === 'simulation' ? 'Simulação' : 'Conferir evidência',
              d.municipalStudy.zone?.name,
              d.municipalStudy.evidence.mapReference,
            ]
              .filter(Boolean)
              .join(' · '),
          ]
        : []),
      ...d.issues,
    ],
  )
  const costs: Row[] = estimate.map((r) => [
    r.floor,
    label(r.item) + (r.inferred ? ' · inferido' : ''),
    [r.material, r.detail].filter(Boolean).join(' · '),
    r.withWaste,
    r.unit.replace('m2', 'm²').replace('m3', 'm³'),
    r.rateEUR,
    r.costEUR,
  ])
  const notes = [
    missing +
      ' artigos sem preço na origem. Preencher os preços em branco por unidade medida, com desperdício. Custos de origem fixos, conforme a unidade do material.',
    d.settings.costSource || 'Confirmar os preços, a data, o IVA, as omissões e os encargos.',
    ...d.issues.filter((s) => !/Artigos sem preço/.test(s)),
    'A estimativa por área é independente do subtotal medido. Não somar os dois métodos.',
  ]
  const first = 6 + notes.length
  // Prices added by the reviewer for unpriced lines are per displayed unit.
  // Keep the compiled totals of priced lines (layers can be priced by volume).
  for (const [i, r] of estimate.entries()) {
    if (r.costEUR !== null) continue
    const row = first + i
    costs[i]![5] = ''
    costs[i]![6] = {
      formula: 'IF(ISNUMBER(F' + row + '),ROUND(D' + row + '*F' + row + ',2),"")',
      value: null,
    }
  }
  const range = 'G' + first + ':G' + (first + estimate.length - 1)

  costs.push([
    '',
    'Subtotal com preço',
    'Mapa parcial',
    '',
    '',
    '',
    estimate.length
      ? {
          formula: 'IF(COUNT(' + range + '),ROUND(SUM(' + range + '),2),"")',
          value: missing === estimate.length ? null : subtotal,
        }
      : null,
  ])
  if (benchmark !== null) {
    const row = first + costs.length
    costs.push(
      [
        '',
        'Estimativa por área',
        'Área bruta geométrica',
        gross,
        'm²',
        d.settings.unitEUR!,
        {
          formula: 'ROUND(D' + row + '*F' + row + ',2)',
          value: Math.round(gross! * d.settings.unitEUR! * 100) / 100,
        },
      ],
      ['', 'Trabalhos adicionais', 'Declarados', '', '', '', d.settings.otherEUR ?? 0],
      [
        '',
        'Total estimado',
        'Método por área',
        '',
        '',
        '',
        { formula: 'ROUND(G' + row + '+G' + (row + 1) + ',2)', value: benchmark },
      ],
    )
  } else costs.push(['', 'Custo total da obra', 'Por apurar', '', '', '', null])
  const cost = table(
    d,
    'Estimativa de custos',
    [16, 38, 32, 14, 10, 17, 20],
    ['Piso', 'Artigo', 'Detalhe', 'Qtd.', 'Un.', 'Preço (€)', 'Custo (€)'],
    costs,
    notes,
    estimate.length,
  )
  const checklist = table(
    d,
    'Elementos instrutórios',
    [11, 38, 18, 22, 37, 22, 22, 16],
    [
      'Código',
      'Peça',
      'Aplicação',
      'Fundamento',
      'Condição',
      'Responsável',
      'Ficheiro / versão',
      'Estado',
    ],
    d.list.map((r) => [
      r.code,
      r.title,
      r.requirement,
      r.basis,
      r.condition,
      r.owner,
      '',
      'Por conferir',
    ]),
    [
      'Referências aos anexos das portarias. Confirmar a aplicabilidade, o autor, as evidências e as assinaturas. Lista de preparação, sujeita a revisão.',
      ...d.issues,
      ...d.sources.map(([name, url]) => name + ' · ' + url),
    ],
  )
  return {
    '01-Memoria.docx': memo(d),
    '02-Quadro.xlsx': summary,
    '03-Estimativa.xlsx': cost,
    '04-Instrucao.xlsx': checklist,
  }
}
