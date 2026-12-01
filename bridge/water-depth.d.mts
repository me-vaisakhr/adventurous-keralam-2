export let irrigation: boolean;
export function enableIrrigation(value: boolean): void;
export function setFloodedFields(rows: unknown,rise?:number,levelDrop?:number): void;
export function waterAt(x:number,z:number): number;
export function floodAt(x: number, z: number): number;
export function depthAt(x: number, z: number): number;

export function bund(x:number,z:number):number;
