import courtyard from './courtyard.arq'

export const living = courtyard.getRoom('Ground.Living')
export const area = courtyard.project.measure('floorArea').value
export const link = courtyard.getWall('Ground.Link')

import studios from './studios.arq'
export const east = studios.getRoom('Ground.East')
export const facade = studios.getWall('Ground.West_north')
// @ts-expect-error The definition itself has no placement.
studios.getRoom('Ground.Studio')
