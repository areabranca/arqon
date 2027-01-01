import type { Discipline } from '../sdk/services.js'
import type { BoxType, Mount, PointType, ShutterType } from '../sdk/model.js'
import { t } from '../web/locale.js'
const translate = t

export { systemLabel } from '../web/labels.js'
export function boxLabel(b: BoxType, t = translate) {
  const labels: Record<BoxType, string> = {
    chamber: t('Inspection chamber', 'Caixa de visita'),
    junction: t('Junction', 'Caixa de derivação'),
    panel: t('Panel', 'Quadro ou central'),
    meter: t('Meter', 'Contador'),
    equipment: t('Equipment', 'Equipamento'),
  }
  return labels[b]
}
export function pointLabel(p: PointType, t = translate) {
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
    data_socket: t('Data socket', 'Tomada de dados'),
    fibre_socket: t('Fibre socket', 'Tomada de fibra'),
    access_point: t('Wi-Fi access point', 'Ponto de acesso Wi-Fi'),
    camera: t('Camera', 'Câmara'),
    speaker: t('Speaker', 'Coluna de som'),
    motion_detector: t('Motion detector', 'Detetor de movimento'),
    opening_contact: t('Opening contact', 'Contacto de abertura'),
    keypad: t('Keypad', 'Teclado'),
    siren: t('Siren', 'Sirene'),
    smoke_detector: t('Smoke detector', 'Detetor de fumo'),
    heat_detector: t('Heat detector', 'Detetor térmico'),
    call_point: t('Call point', 'Botão de alarme'),
    flood_detector: t('Flood detector', 'Detetor de inundação'),
    shutoff_valve: t('Shut-off valve', 'Válvula de corte'),
    solar_panel: t('Solar panel', 'Painel fotovoltaico'),
    solar_collector: t('Solar collector', 'Coletor solar'),
    inverter: t('Inverter', 'Inversor'),
    water_heater: t('Water heater', 'Esquentador'),
    hot_water_tank: t('Hot water tank', 'Depósito de água quente'),
    heat_pump: t('Heat pump', 'Bomba de calor'),
    boiler: t('Boiler', 'Caldeira'),
    biomass_boiler: t('Biomass boiler', 'Caldeira de biomassa'),
    stove: t('Stove', 'Salamandra'),
    radiator: t('Radiator', 'Radiador'),
    ac_indoor: t('Indoor AC unit', 'Unidade interior de AC'),
    ac_outdoor: t('Outdoor AC unit', 'Unidade exterior de AC'),
    fan_coil: t('Fan coil', 'Ventiloconvetor'),
    manifold: t('Heating manifold', 'Coletor de aquecimento'),
    thermostat: t('Thermostat', 'Termóstato'),
    oven: t('Oven', 'Forno'),
    hob: t('Hob', 'Placa'),
    refrigerator: t('Refrigerator', 'Frigorífico'),
    hood: t('Extractor hood', 'Exaustor'),
    dryer: t('Tumble dryer', 'Máquina de secar roupa'),
    ev_charger: t('Vehicle charger', 'Carregador de veículo elétrico'),
    urinal: t('Urinal', 'Urinol'),
    shutter_motor: t('Shutter motor', 'Motor de estore'),
  }
  return labels[p]
}
export function disciplineLabel(d: Discipline) {
  const labels: Record<Discipline, string> = {
    HVAC: t('Heating, cooling and air', 'Climatização'),
    Plumbing: t('Water and drainage', 'Água e esgoto'),
    Gas: t('Gas', 'Gás'),
    Electrical: t('Electricity', 'Eletricidade'),
    Communications: t('Data and sound', 'Dados e som'),
    Security: t('Alarms', 'Alarmes'),
  }
  return labels[d]
}
export function shutterLabel(s: ShutterType, t = translate) {
  const labels: Record<ShutterType, string> = {
    roller: t('Roller shutter', 'Estore de enrolar'),
    venetian: t('Venetian blind', 'Estore de lâminas'),
    screen: t('Screen', 'Tela exterior'),
    blind: t('Indoor blind', 'Estore interior'),
  }
  return labels[s]
}
export function mountLabel(m: Mount) {
  const labels: Record<Mount, string> = {
    wall: t('In the wall', 'Embutida na parede'),
    inside: t('Inside', 'Pelo interior'),
    outside: t('Outside', 'Pelo exterior'),
  }
  return labels[m]
}
