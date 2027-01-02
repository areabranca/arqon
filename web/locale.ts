export type Locale = 'en' | 'pt'

const storage = 'arqon.locale'

export function locale(): Locale {
  try {
    const saved = localStorage.getItem(storage)
    if (saved === 'pt' || saved === 'en') return saved
  } catch {}
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export function applyLocale() {
  document.documentElement.lang = locale() === 'pt' ? 'pt-PT' : 'en'
}

export function setLocale(next: Locale) {
  try {
    localStorage.setItem(storage, next)
  } catch {}
  location.reload()
}

export function t(en: string, portuguese: string) {
  return locale() === 'pt' ? portuguese : en
}

const checks: Record<string, string> = {
  'Entrance turn': 'Entrada · rotação de 360°',
  'Kitchen turn': 'Cozinha · rotação de 360°',
  'Counter gap': 'Distância entre bancadas ou à parede',
  'Stair scope': 'Âmbito da escada',
  'Flight width': 'Largura útil dos lanços',
  'Landing width': 'Largura mínima dos patamares',
  'Top landing': 'Profundidade do patamar superior',
  'Bottom landing': 'Profundidade do patamar inferior',
  'Room geometry': 'Geometria do compartimento',
  'Clear width': 'Largura útil da porta',
  'Clear height': 'Altura útil da porta',
  'Clear corridor': 'Largura livre do corredor',
  'Professional review': 'Revisão profissional',
  'Door scope': 'Âmbito da porta',
  Municipality: 'Município',
  Scope: 'Âmbito',
  'Evidence target': 'Alvo da evidência',
  Corridor: 'Corredor',
  Circulation: 'Circulação',
  Doors: 'Portas',
  Applicability: 'Aplicabilidade',
}

export function findingCheck(check: string) {
  return locale() === 'pt' ? (checks[check] ?? check) : check
}

export function findingReason(reason: string) {
  if (locale() !== 'pt') return reason
  const exact: Record<string, string> = {
    'This pilot covers new Portuguese dwellings only.':
      'Este piloto cobre apenas habitações novas em Portugal.',
    'Declare the country and project scope.': 'Declare o país e o âmbito do projeto.',
    'Identify the opening and supply its clear passage evidence.':
      'Identifique o vão e documente a passagem livre.',
    'No door openings found.': 'Não foram encontrados vãos de porta.',
    'Identify circulation segments or have the designer confirm their absence.':
      'Identifique os troços de circulação ou peça ao projetista que confirme a sua ausência.',
    'Identify stair use and alternative access.':
      'Identifique o uso da escada e o acesso alternativo.',
    'Identify the entrance and document its clear space.':
      'Identifique a entrada e documente o espaço livre.',
    'Identify the kitchen and document its clear space.':
      'Identifique a cozinha e documente o espaço livre.',
    'Review use, exceptions and applicability.': 'Reveja o uso, as exceções e a aplicabilidade.',
    'Target absent or of the wrong kind. Check the source ID.':
      'Alvo ausente ou de tipo incorreto. Confirme o ID na fonte.',
    'Supply a detail reference and consistent measurements within the model bounds.':
      'Indique uma referência de pormenor e medições consistentes dentro dos limites do modelo.',
    'Meets the declared dimension.': 'Cumpre a dimensão declarada.',
    'Confirm the use or alternative ramp or mechanical lift with the designer.':
      'Confirme o uso ou a rampa ou meio mecânico alternativo com o projetista.',
    'Confirm access to habitable rooms and any alternative ramp or mechanical lift.':
      'Confirme o acesso a compartimentos habitáveis e qualquer rampa ou meio mecânico alternativo.',
    'Verify the clear space manually for this geometry.':
      'Verifique manualmente o espaço livre desta geometria.',
    'Identify the overlap axis and minimum plinth height.':
      'Identifique o eixo de sobreposição e a altura mínima do rodapé.',
    'Supply a detail reference and a valid deduction from the nominal dimension.':
      'Indique uma referência de pormenor e uma dedução válida da dimensão nominal.',
    'Confirm whether this short segment gives lateral access to room doors.':
      'Confirme se este troço curto dá acesso lateral a portas de compartimento.',
    'Meets this dimension under the declared assumptions.':
      'Cumpre esta dimensão nas hipóteses declaradas.',
    'Only rectangular, constant-width segments are supported.':
      'Só são suportados troços retangulares de largura constante.',
    'Record the municipality and check local requirements.':
      'Registe o município e verifique os requisitos locais.',
    'Confirm applicable law, exceptions, full route coverage, turning space, jamb depth, door operation and all remaining licensing requirements.':
      'Confirme a legislação aplicável, exceções, cobertura integral do percurso, espaço de rotação, profundidade da ombreira, funcionamento das portas e restantes requisitos de licenciamento.',
  }
  if (exact[reason]) return exact[reason]!
  let match = /^Short by (\d+) mm\.$/.exec(reason)
  if (match) return 'Faltam ' + match[1] + ' mm.'
  match = /^Short by (\d+) mm\. Recheck adjacent geometry and deductions\.$/.exec(reason)
  if (match) return 'Faltam ' + match[1] + ' mm. Volte a verificar a geometria adjacente e as deduções.'
  match = /^Meets the declared dimension\. Counter overlap counted · (\d+) mm\.$/.exec(reason)
  if (match) return 'Cumpre a dimensão declarada. Sobreposição da bancada contada · ' + match[1] + ' mm.'
  match = /^Short by (\d+) mm\. Counter overlap counted · (\d+) mm\.$/.exec(reason)
  if (match)
    return 'Faltam ' + match[1] + ' mm. Sobreposição da bancada contada · ' + match[2] + ' mm.'
  match = /^Short segment exception · (\d+) mm with no lateral room doors\.$/.exec(reason)
  if (match) return 'Exceção de troço curto · ' + match[1] + ' mm sem portas laterais de compartimento.'
  match = /^(.+) · municipal rules and planning constraints have not been evaluated\.$/.exec(reason)
  if (match) return match[1] + ' · os regulamentos municipais e as condicionantes urbanísticas não foram avaliados.'
  return reason
}

export function planningText(text: string) {
  if (locale() !== 'pt') return text
  const exact: Record<string, string> = {
    'Project assumptions only. Above-datum room and wall projections, square joins, flat datum. Footprint coefficient 1, undeclared open land 0. Municipal checks, if present, are reported separately.':
      'Apenas hipóteses de projeto. Projeções de compartimentos e paredes acima da cota, juntas quadradas, cota plana. Coeficiente de implantação 1, terreno livre não declarado 0. As verificações municipais, se existirem, são apresentadas em separado.',
    'Concave site. Inset arcs are conservatively approximated. Clearances use finite segments.':
      'Terreno côncavo. Os arcos interiores são aproximados de forma conservadora. As folgas usam segmentos finitos.',
    'Building crosses the parcel boundary. Site indices withheld.':
      'O edifício atravessa o limite da parcela. Índices do terreno omitidos.',
    'Declared surfaces exceed the available land. Check for overlap.':
      'As superfícies declaradas excedem o terreno disponível. Verifique sobreposições.',
    'Setbacks leave no buildable area.': 'Os recuos não deixam área edificável.',
    'Declared gross envelopes include voids and require professional review.': 'Os contornos brutos declarados incluem vazios e exigem revisão profissional.',
    'Below-datum floors excluded.': 'Pisos abaixo da cota excluídos.',
    'Declare uncovered pools and terraces separately in surfaces.':
      'Declare piscinas e terraços descobertos em separado nas superfícies.',
  }
  return exact[text] ?? text
}

export function diagnosticHintText(hint: string) {
  if (locale() !== 'pt') return hint
  const exact: Record<string, string> = {
    'Use // @arqon 1 on a separate line. Check the original edition before editing.':
      'Use // @arqon 1 numa linha própria. Confirme a edição original antes de editar.',
    'Keep a single language declaration.': 'Mantenha uma única declaração de linguagem.',
    'Reduce the UTF-8 source to 262,144 bytes or less.':
      'Reduza a fonte UTF-8 para 262 144 bytes ou menos.',
    'Check statement order and matching braces.':
      'Verifique a ordem das declarações e o emparelhamento das chavetas.',
    'Start names with an ASCII letter. Use letters, digits and underscores.':
      'Comece os nomes com uma letra ASCII. Use letras, dígitos e underscores.',
    'Use a length such as 3 m, 30 cm or 150 mm.':
      'Use um comprimento como 3 m, 30 cm ou 150 mm.',
    'Use whole millimetres and stay within 100 km.':
      'Use milímetros inteiros e mantenha-se dentro de 100 km.',
    'Move or resize one of the overlapping spaces.':
      'Mova ou redimensione um dos espaços sobrepostos.',
    'Declare the referenced space earlier on the same floor.':
      'Declare o espaço referido mais cedo no mesmo piso.',
    'Add like dimensions. Multiply a length by a scalar.':
      'Some dimensões iguais. Multiplique um comprimento por um escalar.',
    'Check that the denominator is nonzero.': 'Confirme que o denominador não é zero.',
    'Use the immediately preceding floor name after above.':
      'Use o nome do piso imediatamente anterior depois de above.',
    'Allow room for the slab below the next finished floor.':
      'Deixe espaço para a laje abaixo do piso acabado seguinte.',
    'Declare the material before the building floors.':
      'Declare o material antes dos pisos do edifício.',
    'Check the system name. Ducts carry air or cables, pipes carry cables and the other systems.':
      'Verifique o nome do sistema. As condutas levam ar ou cabos, os tubos levam cabos e os restantes sistemas.',
    'Use a drop such as fall 40 mm south, along the pipe direction.':
      'Use um desnível como fall 40 mm south, na direção do tubo.',
    'Name a pipe, box or point on this floor, or Floor.Element on the floor directly below.':
      'Indique um tubo, caixa ou ponto deste piso, ou Piso.Elemento do piso imediatamente inferior.',
    'Move the pipe end onto the connected element. Check x, y and elevation.':
      'Leve a extremidade do tubo até ao elemento ligado. Verifique x, y e a cota.',
    'Connect matching systems. Only grey water may join black water.':
      'Ligue sistemas iguais. Só as águas cinzentas podem ligar às negras.',
    'Use chamber, junction, panel, meter or equipment.':
      'Use chamber, junction, panel, meter ou equipment.',
    'Check the point type and its systems. For example, a light uses electric or knx and a basin uses water and drainage.':
      'Verifique o tipo de ponto e os seus sistemas. Por exemplo, uma luz usa electric ou knx e um lavatório usa água e esgoto.',
    'Name a box of type panel that carries the system of this point, such as circuit Lights from Panel.':
      'Indique uma caixa do tipo panel com o sistema deste ponto, como circuit Luzes from Quadro.',
    'Switches, sensors and detectors can control lights, sockets, actuators, valves, sirens and heating or cooling equipment.':
      'Interruptores, sensores e detetores podem comandar luzes, tomadas, atuadores, válvulas, sirenes e equipamentos de climatização.',
    'Give a positive size. Use along x or along y when the screen is square.':
      'Indique um tamanho positivo. Use along x ou along y quando o ripado for quadrado.',
    'Fit a whole number of slats and gaps into the run. Keep slat, gap and depth valid.':
      'Encaixe um número inteiro de ripas e folgas no comprimento. Mantenha slat, gap e a profundidade válidos.',
    'Split the screen, or use fewer than 257 slats.':
      'Divida o ripado, ou use menos de 257 ripas.',
    'Name a window or door on this floor. Each one takes a single sill.':
      'Indique uma janela ou porta deste piso. Cada uma leva uma só soleira.',
    'Use a positive thickness. Only doors and openings at floor level accept raise.':
      'Use uma espessura positiva. Só portas e vãos ao nível do pavimento aceitam raise.',
    'Leave masonry below the opening for the thickness, and beside it for the ears.':
      'Deixe alvenaria por baixo do vão para a espessura, e ao lado para as orelhas.',
    'Leave out overhang and inside when the opening is between two rooms.':
      'Retire overhang e inside quando o vão está entre dois compartimentos.',
    'Name a window or door on this floor. Each one takes a single shutter.':
      'Indique uma janela ou porta deste piso. Cada uma leva um só estore.',
    'Use roller, venetian, screen or blind, and mount wall, inside or outside. Closed goes from 0 to 100.':
      'Use roller, venetian, screen ou blind, e mount wall, inside ou outside. Closed vai de 0 a 100.',
    'Lower the opening or use a smaller box. A box in the wall must stay below the top of the wall.':
      'Baixe o vão ou use uma caixa menor. Uma caixa na parede tem de ficar abaixo do topo da parede.',
    'Shutters need one indoor side. Use mount wall with a box no deeper than the wall between two rooms.':
      'O estore precisa de um lado interior. Entre dois compartimentos, use mount wall com uma caixa que não exceda a parede.',
    'Give each system or circuit one installation rule. Name circuits that points already use.':
      'Dê a cada sistema ou circuito uma só regra installation. Indique circuitos que os pontos já usem.',
    'Use route ceiling or route floor, a positive diameter and 1 to 64 wires after a cable. Ratings use mm2, A and mA.':
      'Use route ceiling ou route floor, um diâmetro positivo e 1 a 64 wires depois de cable. As características usam mm2, A e mA.',
    'Use tile (300 mm, 600 mm) for the piece size and waste 10 for ten percent.':
      'Use tile (300 mm, 600 mm) para o tamanho da peça e waste 10 para dez por cento.',
    'Name an indoor room and its sides, such as side [north, east]. Polygon rooms use edge1, edge2.':
      'Indique um compartimento interior e os lados, como side [north, east]. Em polígonos use edge1, edge2.',
    'Keep base plus height within the storey height.':
      'Mantenha base mais height dentro da altura do piso.',
    'Separate the finishes using offset and width or base and height.':
      'Separe os revestimentos com offset e width ou com base e height.',
    'Measure from the left of the finished interior elevation. Use a positive width or omit it to reach the right edge.':
      'Meça a partir da esquerda no alçado interior acabado. Use uma largura positiva ou omita width para ir até ao limite direito.',
    'Price tubes and cables in EUR/m, or leave them without a price.':
      'Indique o preço de tubos e cabos em EUR/m, ou deixe-os sem preço.',
    'Use EUR/m2 or EUR/m3 for surfaces and layers. EUR/m is for tubes and cables.':
      'Use EUR/m2 ou EUR/m3 em superfícies e camadas. EUR/m é para tubos e cabos.',
    'Name an indoor room on this floor and keep the ceiling inside its outline.':
      'Indique um compartimento interior deste piso e mantenha o teto dentro do seu contorno.',
    'Lower the ceiling or make it thinner. Its top must stay within the storey height.':
      'Baixe o teto ou reduza a espessura. O topo tem de ficar dentro da altura do piso.',
    'Give each suspended ceiling its own area. Use at and size, or boundary.':
      'Dê a cada teto falso a sua própria área. Use at e size, ou boundary.',
    'Name an indoor room and keep the heated zone inside it. A polygon room needs at and size.':
      'Indique um compartimento interior e mantenha a zona aquecida dentro dele. Um compartimento em polígono precisa de at e size.',
    'Check spacing, margin and zone size. The pipes must lie below the finished floor, such as elevation -60 mm.':
      'Verifique o espaçamento, a margem e a zona. Os tubos têm de ficar abaixo do pavimento acabado, por exemplo elevation -60 mm.',
    'Give each loop its own zone and keep it clear of stairwells.':
      'Dê a cada circuito a sua própria zona e afaste-o das caixas de escada.',
    'Declare a point of type manifold with heating_flow and heating_return on this floor.':
      'Declare neste piso um ponto do tipo manifold com heating_flow e heating_return.',
    'Check the grammar and references near this line.':
      'Verifique a gramática e as referências perto desta linha.',
    'Check the declaration JSON, required fields and evidence references.':
      'Verifique o JSON da declaração, os campos obrigatórios e as referências de evidência.',
    'Check parcel, zoning and survey dependencies.':
      'Verifique as dependências de parcela, zonamento e levantamento.',
  }
  return exact[hint] ?? hint
}

export function mountLocaleSwitch(host: HTMLElement) {
  applyLocale()
  const group = document.createElement('div')
  group.className = 'locale'
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', t('Language', 'Idioma'))
  for (const value of ['en', 'pt'] as const) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = value.toUpperCase()
    button.setAttribute('aria-pressed', String(locale() === value))
    button.onclick = () => setLocale(value)
    group.append(button)
  }
  host.append(group)
}

function setText(el: Element | null, text: string) {
  if (el) el.textContent = text
}

function setLabel(el: Element | null, text: string) {
  if (!(el instanceof HTMLElement)) return
  const node = [...el.childNodes].find(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
  )
  if (node) node.textContent = ' ' + text
  else el.append(document.createTextNode(' ' + text))
}

export function localizeReport(root: ParentNode = document) {
  const report = root.querySelector('#report')
  if (!report) return
  const headings = report.querySelectorAll('h2')
  setText(headings[0] ?? null, t('Material quantities', 'Quantidades de materiais'))
  setText(headings[1] ?? null, t('Architectural details', 'Pormenores arquitetónicos'))
  report.querySelector('#scope')?.setAttribute('aria-label', t('Report scope', 'Âmbito do relatório'))
  setText(report.querySelector('#csv'), t('Export CSV', 'Exportar CSV'))
  setText(report.querySelector('form button'), t('Close', 'Fechar'))
  const priced = report.querySelector('p')
  if (priced?.querySelector('#sum')) {
    const sum = priced.querySelector('#sum')!
    priced.replaceChildren(document.createTextNode(t('Priced materials', 'Materiais com preço') + ' '), sum)
  }
  const tables = report.querySelectorAll('thead tr')
  const materials = [
    t('Material', 'Material'),
    t('Use', 'Uso'),
    'm²',
    'm³',
    'kg',
    t('Rate', 'Preço'),
    t('Subtotal', 'Subtotal'),
  ]
  const details = [
    t('Floor', 'Piso'),
    'ID',
    t('Host', 'Anfitrião'),
    t('Kind', 'Tipo'),
    t('Swing', 'Abertura'),
    t('Frame mm', 'Aro mm'),
    t('Stock m', 'Perfil m'),
    t('Gross m²', 'Bruto m²'),
    t('Glass / leaf m²', 'Vidro / folha m²'),
    t('Roof m³', 'Cobertura m³'),
  ]
  tables[0]?.querySelectorAll('th').forEach((th, i) => {
    if (materials[i]) th.textContent = materials[i]!
  })
  tables[1]?.querySelectorAll('th').forEach((th, i) => {
    if (details[i]) th.textContent = details[i]!
  })
  const notes = [...report.querySelectorAll(':scope > p')].filter((p) => !p.querySelector('#sum') && p.id !== 'coverage')
  if (notes[0])
    notes[0].textContent = t(
      'Scope includes hidden levels when Whole building is selected. Wall layers exclude openings. Floors and ceilings use centreline areas less stair voids. Dashes indicate unavailable values. Only assigned materials with rates contribute to the subtotal. Example rates are illustrative. Labour, waste, VAT and unassigned elements are excluded.',
      'O âmbito inclui pisos ocultos quando Todo o edifício está selecionado. As camadas de parede excluem vãos. Pavimentos e tetos usam áreas ao eixo menos vazios de escada. Os traços indicam valores indisponíveis. Só materiais atribuídos com preço entram no subtotal. Os preços de exemplo são ilustrativos. Mão de obra, desperdício, IVA e elementos sem atribuição ficam de fora.',
    )
  if (notes[1])
    notes[1].textContent = t(
      'Choose an ID to locate it in the current view. Stock length includes the centre mullion. Dimensions are in metres. Details are unpriced.',
      'Escolha um ID para o localizar na vista atual. O comprimento de perfil inclui o montante central. As dimensões estão em metros. Os pormenores não têm preço.',
    )
  setText(report.querySelector('#detailsCsv'), t('Details CSV', 'CSV de pormenores'))
}

export function localizePlayground(root: ParentNode = document) {
  applyLocale()
  document.title = document.title.includes('Vite')
    ? t('Arqon • Vite fixture', 'Arqon • Exemplo Vite')
    : t('Arqon • Spatial playground', 'Arqon • Área de trabalho espacial')
  const brand = root.querySelector('header .brand a')
  setText(brand, t('by Areabranca', 'por Areabranca'))
  setText(root.querySelector('header span'), t('Spatial playground', 'Área de trabalho espacial'))
  const fixture = root.querySelector('header > span')
  if (fixture && fixture.textContent === 'Vite fixture')
    fixture.textContent = t('Vite fixture', 'Exemplo Vite')
  setText(root.querySelector('#banner'), t('Stale preview', 'Pré-visualização desatualizada'))
  setText(root.querySelector('#takeoff'), t('Takeoff', 'Medições'))
  setText(root.querySelector('#save'), t('Save .arq', 'Guardar .arq'))
  setText(root.querySelector('#open'), t('Open', 'Abrir'))
  setText(root.querySelector('#reset'), t('Reset example', 'Repor exemplo'))
  root.querySelector('#example')?.setAttribute('aria-label', t('Example project', 'Projeto de exemplo'))
  root.querySelector('#fixture')?.setAttribute('aria-label', t('Example project', 'Projeto de exemplo'))
  root.querySelector('textarea')?.setAttribute('aria-label', t('Building source', 'Fonte do edifício'))
  const output = root.querySelector('output')
  if (output && /Loading/.test(output.textContent ?? ''))
    output.textContent = t('Loading compiler…', 'A carregar o compilador…')
  if (output && output.textContent === 'Loading model…')
    output.textContent = t('Loading model…', 'A carregar o modelo…')
  localizeViewer(root)
}

export function localizeViewer(root: ParentNode) {
  setText(root.querySelector('#plan'), t('Floor plan', 'Planta'))
  setLabel(root.querySelector('label:has(#cut)'), t('Cutaway', 'Corte'))
  setLabel(root.querySelector('label:has(#ceiling)'), t('Ceilings', 'Tetos'))
  setLabel(root.querySelector('label:has(#roof)'), t('Roof', 'Cobertura'))
  setText(root.querySelector('#fit'), t('Fit', 'Enquadrar'))
  root.querySelector('#level')?.setAttribute('aria-label', t('Floor', 'Piso'))
  setText(root.querySelector('#site'), t('Above ground', 'Acima do solo'))
  setText(root.querySelector('#explode'), t('Explode', 'Explodir'))
  setText(root.querySelector('#ghost'), t('Transparent', 'Transparente'))
  localizeReport(root)
}
