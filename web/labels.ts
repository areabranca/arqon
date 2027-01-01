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
