import { listedSlabs } from './details.js'
import type { Model } from './model.js'
import { readStudy } from './studies.js'

const declaredStudy = (source: string) => /^[ \t]*\/\/[ \t]*@study\b/m.test(source)

/** Structured brief for a renderer or image model. Geometry stays in the compiled model. */
export function renderBrief(source: string, model: Model) {
  const study = declaredStudy(source) ? readStudy(source) : null
  const rooms = model.floors.flatMap((floor) =>
    floor.rooms.map((room) => ({
      id: floor.name + '.' + room.name,
      floor: floor.name,
      kind: room.kind,
      area: room.area,
      finish: room.finish ?? null,
      ceiling: room.ceiling ?? null,
    })),
  )
  const materials = model.materials.map((m) => ({
    id: m.id,
    color: m.color,
    texture: m.texture,
    roughness: m.roughness,
    metalness: m.metalness,
  }))
  const brief = {
    building: model.building,
    units: 'metres',
    axes: 'X east, Y north, Z up',
    study: study
      ? {
          north: study.north,
          latitude: study.latitude,
          longitude: study.longitude,
          zone: study.zone,
          date: study.date,
          minute: study.minute,
        }
      : null,
    materials,
    rooms,
    floors: model.floors.map((floor) => ({
      name: floor.name,
      elevation: floor.elevation,
      height: floor.height,
      slab: floor.slab,
      roofThickness: floor.roofThickness ?? null,
      slabs: listedSlabs(floor).map(({ id, thickness, geometry }) => ({
        id: floor.name + '.' + id,
        thickness,
        netArea: geometry.netArea,
      })),
      ceilings: (floor.ceilings ?? []).map((c) => ({
        id: floor.name + '.' + c.id,
        room: floor.name + '.' + c.room,
        height: c.height,
        thickness: c.thickness,
        materialId: c.materialId ?? null,
      })),
    })),
  }
  const finishes = rooms
    .filter((r) => r.kind === 'room')
    .map((r) => r.id + (r.finish ? ' finish ' + r.finish : '') + (r.ceiling ? ' ceiling ' + r.ceiling : ''))
    .join('; ')
  const palette = materials.map((m) => m.id + ' ' + m.color + ' ' + m.texture).join('; ')
  const sun = study
    ? 'North is ' +
      study.north +
      ' degrees clockwise from model +Y. Site ' +
      study.latitude +
      ', ' +
      study.longitude +
      ', ' +
      study.zone +
      '. Local time ' +
      study.date +
      ' ' +
      String(Math.floor(study.minute / 60)).padStart(2, '0') +
      ':' +
      String(study.minute % 60).padStart(2, '0') +
      '.'
    : 'No @study is declared. Use the compiled geometry and materials only.'
  return {
    ...brief,
    prompt:
      'Render the approved Arqon building ' +
      model.building +
      '. Keep every named room, opening and finish. Do not add or remove walls, windows or doors. ' +
      sun +
      (finishes ? ' Rooms: ' + finishes + '.' : '') +
      (palette ? ' Materials: ' + palette + '.' : ''),
  }
}
