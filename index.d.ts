export interface Room { kind:"room"|"terrace"|"pool"; boundary:[number,number][]; perimeter:number; centroid:[number,number]; name:string; x:number; y:number; width:number; depth:number; area:number }
export interface Model { version:4; building:string; floors:Floor[] }
export interface Floor { name:string; height:number; elevation:number; slab:number; stair:Stair|null; walls:Wall[]; rooms:Room[] }
export interface Stair { id:string; room:string; x:number; y:number; width:number; depth:number; rise:number; steps:number }
export type Result = {success:true; model:Model; diagnostics:[]} |
  {success:false; diagnostics:{line:number; code:string; message:string}[]}
export function compile(source:string):Result
export interface Opening {
  id:string; kind:'door'|'window'; offset:number; width:number; height:number; sill:number
}
export interface Wall {
  from:[number,number]; to:[number,number]; height:number; joints:{wall:string;offset:number}[]
  id:string; sides:string[]; alongX:boolean; axis:number; start:number; end:number
  solidStart:number; solidEnd:number; thickness:number; openings:Opening[]
  solids:{start:number;end:number;bottom:number;top:number}[]
}
