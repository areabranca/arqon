export interface Room { name:string; x:number; y:number; width:number; depth:number; area:number }
export interface Model { version:2; walls:Wall[]; building:string; floor:string; height:number; rooms:Room[] }
export type Result = {success:true; model:Model; diagnostics:[]} |
  {success:false; diagnostics:{line:number; code:string; message:string}[]}
export function compile(source:string):Result
export interface Opening {
  id:string; kind:'door'|'window'; offset:number; width:number; height:number; sill:number
}
export interface Wall {
  id:string; sides:string[]; alongX:boolean; axis:number; start:number; end:number
  solidStart:number; solidEnd:number; thickness:number; openings:Opening[]
  solids:{start:number;end:number;bottom:number;top:number}[]
}
