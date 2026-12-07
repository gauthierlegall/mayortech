export const DEMO_COMMUNE:string;
export const DEMO_MAIL_DOMAIN:string;
export function usesMunicipalExamples(session:unknown):boolean;
export function usesMandatPublicDemo(session:unknown):boolean;
export function municipalScenarioDay(session:unknown):string|undefined;
export function workspaceOrganizationName(session:unknown,currentName?:string,organization?:{tenant_id?:string;name?:string}):string;
export function workspaceDisplayName(session:unknown,demoName:string,members:readonly {id:string;name:string}[]):string;
export function workspaceAggregateProfileLabel(session:unknown,role:unknown,hasCommissions:boolean):string;
