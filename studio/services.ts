import type { BoxType, ServiceSystem } from '../sdk/model.js'
import { t } from '../web/locale.js'

export function systemLabel(s: ServiceSystem) {
  const labels: Record<ServiceSystem, string> = {
    cold_water: t('Cold water', 'Água fria'),
    hot_water: t('Hot water', 'Água quente'),
    hot_water_return: t('Hot water return', 'Retorno de água quente'),
    black_water: t('Black water', 'Águas negras'),
    grey_water: t('Grey water', 'Águas cinzentas'),
    rain_water: t('Rain water', 'Águas pluviais'),
    gas: t('Gas', 'Gás'),
    electric: t('Electricity', 'Eletricidade'),
    refrigerant: t('Refrigerant', 'Fluido refrigerante'),
    condensate: t('Condensate', 'Condensados'),
    supply_air: t('Supply air', 'Insuflação'),
    return_air: t('Return air', 'Retorno de ar'),
    exhaust_air: t('Exhaust air', 'Extração'),
  }
  return labels[s]
}
export function boxLabel(b: BoxType) {
  const labels: Record<BoxType, string> = {
    chamber: t('Inspection chamber', 'Caixa de visita'),
    junction: t('Junction', 'Caixa de derivação'),
    panel: t('Distribution panel', 'Quadro elétrico'),
    meter: t('Meter', 'Contador'),
    equipment: t('Equipment', 'Equipamento'),
  }
  return labels[b]
}
