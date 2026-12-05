export function demoAgendaDate(
 items:{source_kind:string;status:string;project_id:string|null;start:string}[],
 options:{today:string;projectIds:ReadonlySet<string>;includeUnassigned:boolean},
):string|undefined;
