import courtyard from './courtyard.arq'

export const living = courtyard.getRoom('Ground.Living')
export const area = courtyard.project.measure('floorArea').value
export const link = courtyard.getWall('Ground.Link')
