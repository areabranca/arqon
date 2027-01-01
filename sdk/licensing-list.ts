import { type licensingDates } from './licensing-dates.js'

export const procedures = {
  licence: 'Licença de edificação · arquitetura',
  notice: 'Comunicação prévia de edificação',
  pip1: 'Informação prévia · tipo 1',
  pip2: 'Informação prévia de edificação · tipo 2',
  terrain: 'Licença de remodelação de terrenos',
} as const
export type Procedure = keyof typeof procedures
export type Regime = ReturnType<typeof licensingDates>
export const advice: Record<Regime, string> = {
  missing: 'Confirmar as datas do procedimento e do ato.',
  invalid: 'O ato é anterior ao início do procedimento.',
  future: 'O ato é posterior à revisão. Verificar alterações legislativas.',
  stage: 'Confirmar a fase do procedimento em 01/10/2026.',
  prior: 'Rever a legislação anterior e a transição do procedimento.',
  boundary: 'Confirmar o regime para o início no dia da transição.',
  original: 'Portaria 320/2026/1 · redação inicial.',
  amended: 'Portaria 320/2026/1 · redação da Portaria 588/2026/1.',
}
export type Requirement = 'Obrigatório' | 'Condicional' | 'Facultativo' | 'Interno'
export type DocumentItem = {
  code: string
  title: string
  basis: string
  owner: string
  requirement: Requirement
  condition: string
}
export function documents(
  procedure: Procedure,
  regime: Regime,
  municipality: string,
  local: string,
) {
  const rows: DocumentItem[] = []
  const add = (
    code: string,
    title: string,
    basis: string,
    owner = 'Arquitetura',
    condition = '',
    requirement: Requirement = condition ? 'Condicional' : 'Obrigatório',
  ) => rows.push({ code, title, basis, owner, condition, requirement })
  add(
    'LOC',
    'Rever regulamento, planos, condicionantes e canal de entrega',
    municipality || 'Município em falta',
    'Coordenação',
    local,
    'Interno',
  )
  if (regime !== 'original' && regime !== 'amended') {
    add(
      'DATA',
      'Determinar a instrução aplicável',
      'DL 108/2026, art. 12.º',
      'Coordenação',
      advice[regime],
      'Interno',
    )
    return rows
  }
  const changed = regime === 'amended',
    pip = procedure === 'pip2',
    cp = procedure === 'notice',
    terrain = procedure === 'terrain'
  const applicant = 'Requerente',
    coord = 'Coordenação'
  add('REQ', 'Requerimento ou comunicação', 'Anexo I', applicant)
  add(
    'CRP',
    'Registo predial ou prova de omissão e caderneta',
    procedure === 'pip1' ? 'V, 1' : 'V, 5',
    applicant,
  )
  add('LOCPL', 'Planta de localização e delimitação', procedure === 'pip1' ? 'V, 2' : 'V, 6')
  if (procedure === 'pip1') {
    add('MS', 'Memória sucinta da pretensão', 'V, 3')
    add(
      'DES',
      'Desenhos explicativos',
      'V, 4',
      'Arquitetura',
      'Ver escala da versão aplicável',
      'Facultativo',
    )
    return rows
  }
  add('SIN', 'Síntese urbanística', terrain ? 'Anexo I-D' : 'Anexo I-C')
  add(
    'LT',
    'Levantamento topográfico georreferenciado',
    'V, 7',
    'Topografia',
    'Alteração de topografia ou implantação',
  )
  add('TRLT', 'Termo do levantamento', 'V, 7', 'Topografia', 'Com o levantamento exigível')
  add('PI', 'Implantação com áreas, materiais e intervenção na via pública', 'V, 8')
  add(
    'DWG',
    changed
      ? 'Implantação cotada e georreferenciada em DWG'
      : 'Implantação georreferenciada em DWG',
    'VI, 1',
  )
  add('MDJ', 'Memória descritiva e justificativa', 'V, 9')
  add('QS', 'Quadro sinóptico e folha de índices e parâmetros', 'V, 9 h) e VI, 1')
  add(
    'PAR',
    'Pareceres e autorizações alheios à localização',
    'V, 10',
    coord,
    'Consoante as consultas aplicáveis',
  )
  add('TRA', 'Termos dos autores', 'V, 11 e VII', 'Autores')
  add('TRC', 'Termo de compatibilização', 'V, 12 e VII', coord)
  add(
    'HAB',
    'Declarações de habilitação profissional',
    'V, 13',
    'Autores e coordenação',
    'Impossibilidade técnica de emissão de código',
  )
  add(
    'SRC',
    'Comprovativos dos seguros de responsabilidade civil',
    'V, 14',
    'Autores e coordenação',
  )
  add('FOTO', 'Registo fotográfico do imóvel e adjacências existentes', 'V, 15')
  add(
    'PIP',
    'Referência ao procedimento e declarações nos termos',
    'V, 16–17',
    coord,
    'Informação prévia favorável anterior',
  )
  const point = terrain ? '32' : cp ? '27' : pip ? '24' : '25'
  const basis = 'V, ' + point
  if (!pip)
    add(
      'LEG',
      'Legitimidade e poderes de representação',
      basis,
      applicant,
      'Se o registo não bastar',
    )
  add(
    'CEO',
    cp || pip ? 'Calendarização com início e conclusão' : 'Calendarização com prazo de conclusão',
    basis,
  )
  add(
    'EO',
    changed
      ? 'Estimativa do custo total da obra'
      : 'Estimativa por quantidades e tipologias de trabalhos',
    basis,
  )
  if (!pip) add('INE', 'Ficha de elementos estatísticos', basis)
  if (terrain) {
    add('ESP', 'Projetos de especialidades necessários', 'V, 32 b)', 'Especialidades')
    if (changed) add('EXE', 'Projeto de execução dos trabalhos', 'V, 32 f)', 'Equipa projetista')
    return rows
  }
  for (const [code, title] of [
    ['PL', 'Plantas de todos os pisos'],
    ['AL', 'Alçados e materiais'],
    ['CT', 'Cortes com terreno, vizinhos, soleira e estacionamento'],
    ['PORM', 'Pormenores construtivos da envolvente'],
    ['PLA', 'Plano de acessibilidades escrito e desenhado'],
  ] as const)
    add(code, title, basis)
  add(
    'PH',
    'Discriminação e desenho das frações e partes comuns',
    basis,
    'Arquitetura',
    'Propriedade horizontal pretendida',
  )
  for (const [code, title] of [
    ['PCED', 'Planta de cedências'],
    ['CAD', 'Cadastro atual'],
    ['TF', 'Planta e quadro de transformação fundiária'],
  ] as const)
    add(code, title, basis, 'Arquitetura', 'Cedência de áreas ao município')
  add(
    'SIS',
    'Avaliação da vulnerabilidade sísmica',
    basis,
    'Estruturas',
    'Quando legalmente exigível',
  )
  add(
    'ENC',
    'Estimativa de encargos ou simulação municipal',
    basis,
    coord,
    'Conferir taxas, compensações aplicáveis e eventual simulação',
    'Obrigatório',
  )
  add(
    'PROD',
    'Declaração sobre produtos de construção',
    basis,
    'Projetista',
    'Verificar condições específicas do produto',
  )
  if (!cp) {
    add('ER', 'Estudo de ruído com cenário atual e proposto', basis, 'Acústica')
    if (!changed) add('TRER', 'Termo do técnico do estudo de ruído', basis, 'Acústica')
  }
  if (pip) return rows
  const timing = cp
    ? 'Na comunicação, segundo a natureza da obra'
    : 'Segundo a obra, com o pedido ou na fase de especialidades'
  const ref = cp ? 'V, 27 i)' : 'V, 26 a)'
  add('IE', 'Identificação das especialidades', 'Anexo I-E', coord, timing)
  for (const [i, title] of [
    'Estabilidade, escavação e contenção periférica',
    'Reforço sísmico',
    'Eletricidade',
    'Gás',
    'Água e esgotos',
    'Águas pluviais',
    'Arranjos exteriores com logradouro privativo',
    'Telecomunicações',
    'Térmica',
    'Eletromecânica e transporte',
    'Segurança contra incêndios ou ficha',
    'Condicionamento acústico',
    'AVAC',
    'Gestão técnica centralizada',
  ].entries())
    add('ESP' + (i + 1), title, ref, 'Especialidades', timing)
  if (cp) {
    add(
      'EXT',
      'Consultas externas ou identificação de pronúncia prévia',
      'V, 27 h)',
      coord,
      'Se exigíveis',
    )
    add('IMPIC', 'Título habilitante adequado', 'V, 27 j)', 'Empreiteiro')
    add('DO', 'Termo do diretor de obra', 'V, 27 k)', 'Direção de obra')
    add('DFO', 'Termo do diretor de fiscalização', 'V, 27 k)', 'Fiscalização', 'Quando exista')
    add(
      'HABD',
      'Declarações de habilitação dos diretores',
      'V, 27 l)',
      'Direções',
      'Sem código por impossibilidade técnica, fiscalização quando exista',
    )
    add(
      'RCD',
      'Seguro de responsabilidade civil das direções',
      'V, 27 m)',
      'Direções',
      'Direção de obra e fiscalização quando exista',
      'Obrigatório',
    )
    add('AT', 'Seguro de acidentes de trabalho', 'V, 27 n)', 'Empreiteiro')
    add('CDO', 'Comprovativo de contratação do diretor de obra', 'V, 27 p)', applicant)
  }
  return rows
}
