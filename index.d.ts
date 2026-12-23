export interface Room { name:string; x:number; y:number; width:number; depth:number; area:number }
export interface Model { version:1; building:string; floor:string; height:number; rooms:Room[] }
export type Result = {success:true; model:Model; diagnostics:[]} |
  {success:false; diagnostics:{line:number; code:string; message:string}[]}
export function compile(source:string):Result
