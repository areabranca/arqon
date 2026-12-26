import type { Discipline } from '../sdk/services.js'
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
export function boxLabel(b: BoxType) {
  const labels: Record<BoxType, string> = {
    chamber: t('Inspection chamber', 'Caixa de visita'),
    junction: t('Junction', 'Caixa de derivação'),
    panel: t('Panel', 'Quadro ou central'),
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
