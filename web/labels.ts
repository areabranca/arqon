import type { System } from '../sdk/facade.js'
import type { ServiceSystem } from '../sdk/model.js'
import { t } from './locale.js'

export function systemLabel(s: ServiceSystem) {
  return translatedSystemLabel(s, t)
}
export function translatedSystemLabel(s: ServiceSystem, t: (en: string, pt: string) => string) {
  const labels: Record<ServiceSystem, string> = {
    cold_water: t('Cold water', 'Água fria'),
    hot_water: t('Hot water', 'Água quente'),
    hot_water_return: t('Hot water return', 'Retorno de água quente'),
    black_water: t('Black water', 'Águas negras'),
    grey_water: t('Grey water', 'Águas cinzentas'),
    rain_water: t('Rain water', 'Águas pluviais'),
    gas: t('Gas', 'Gás'),
    electric: t('Electricity', 'Eletricidade'),
    knx: 'KNX',
    refrigerant: t('Refrigerant', 'Fluido refrigerante'),
    condensate: t('Condensate', 'Condensados'),
    supply_air: t('Supply air', 'Insuflação'),
    return_air: t('Return air', 'Retorno de ar'),
    exhaust_air: t('Exhaust air', 'Extração'),
    ethernet: 'Ethernet',
    fibre: t('Optical fibre', 'Fibra óptica'),
    audio: t('Sound', 'Som'),
    intrusion_alarm: t('Intrusion alarm', 'Alarme de intrusão'),
    fire_alarm: t('Fire alarm', 'Alarme de incêndio'),
    flood_alarm: t('Flood alarm', 'Alarme de inundação'),
    solar_electric: t('Solar electricity', 'Solar fotovoltaico'),
    solar_heating: t('Solar heating', 'Solar térmico'),
    heating_flow: t('Heating flow', 'Ida de aquecimento'),
    heating_return: t('Heating return', 'Retorno de aquecimento'),
    flue: t('Flue', 'Exaustão de fumos'),
  }
  return labels[s]
}

const materials: Record<string, [string, string]> = {
  Brick: ['Brick', 'Tijolo'],
  Block: ['Block', 'Bloco'],
  Render: ['Render', 'Reboco'],
  Lime: ['Lime', 'Cal'],
  Plaster: ['Plaster', 'Estuque'],
  Cork: ['Cork', 'Cortiça'],
  Insulation: ['Insulation', 'Isolamento'],
  Concrete: ['Concrete', 'Betão'],
  MineralWool: ['Mineral wool', 'Lã mineral'],
  AirGap: ['Air cavity', 'Caixa de ar'],
  RenderCoat: ['Exterior render', 'Reboco exterior'],
  FacadeEPS: ['Expanded polystyrene (EPS)', 'Poliestireno expandido (EPS)'],
  ClayBlock: ['Clay block', 'Bloco cerâmico'],
  InteriorPlaster: ['Interior plaster', 'Estuque interior'],
  CementBoard: ['Cement board', 'Placa cimentícia'],
  SteelStudZone: ['Steel stud frame', 'Estrutura de perfis de aço'],
  ServiceZone: ['Service cavity', 'Caixa técnica'],
  GypsumBoard: ['Plasterboard', 'Placa de gesso cartonado'],
  ReinforcedCore: ['Reinforced concrete core', 'Núcleo de betão armado'],
  TimberStudZone: ['Timber frame', 'Estrutura de madeira'],
  Sheathing: ['Sheathing board', 'Placa de revestimento'],
  CrossLaminated: ['Cross-laminated timber (CLT)', 'Madeira lamelada cruzada (CLT)'],
  CastCore: ['Cast concrete core', 'Núcleo de betão moldado'],
  EPDM: ['EPDM membrane', 'Membrana de EPDM'],
  CorkBoard: ['Cork board', 'Placa de cortiça'],
}
export function materialLabel(id: string, translate = t) {
  const name = id.replace(/^ArqX*/, '')
  if (Object.hasOwn(materials, name)) return translate(...materials[name]!)
  return id.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
}
const systems: Record<System, [string, string]> = {
  masonry: ['Masonry', 'Alvenaria'],
  lsf: ['Light steel framing (LSF)', 'Estrutura leve de aço (LSF)'],
  icf: ['Insulating concrete formwork (ICF)', 'Cofragem isolante (ICF)'],
  concrete: ['Reinforced concrete', 'Betão armado'],
  timber: ['Timber frame', 'Estrutura de madeira'],
  clt: materials.CrossLaminated!,
}
export const systemName = (id: System) => t(...systems[id])
