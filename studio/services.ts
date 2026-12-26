import type { BoxType, PointType, ServiceSystem } from '../sdk/model.js'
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
    knx: 'KNX',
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
export function pointLabel(p: PointType) {
  const labels: Record<PointType, string> = {
    socket: t('Socket', 'Tomada'),
    switch: t('Switch', 'Interruptor'),
    light: t('Light', 'Ponto de luz'),
    sensor: t('Sensor', 'Sensor'),
    actuator: t('Actuator', 'Atuador'),
    toilet: t('Toilet', 'Sanita'),
    basin: t('Basin', 'Lavatório'),
    bidet: t('Bidet', 'Bidé'),
    shower: t('Shower', 'Base de duche'),
    bath: t('Bath', 'Banheira'),
    kitchen_sink: t('Kitchen sink', 'Lava-louça'),
    laundry_sink: t('Laundry sink', 'Tanque de lavandaria'),
    washing_machine: t('Washing machine', 'Máquina de lavar roupa'),
    dishwasher: t('Dishwasher', 'Máquina de lavar louça'),
    tap: t('Tap', 'Torneira'),
    irrigation: t('Irrigation', 'Ponto de rega'),
    floor_drain: t('Floor drain', 'Ralo de pavimento'),
  }
  return labels[p]
}
