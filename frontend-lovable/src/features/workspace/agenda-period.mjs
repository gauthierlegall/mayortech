import {validDay} from './planning-model.mjs';

export function demoAgendaDate(items,{today,projectIds,includeUnassigned}){
 const dates=items
  .filter(item=>item.source_kind==='demo_calendar'&&item.status!=='cancelled'&&
   (item.project_id?projectIds.has(item.project_id):includeUnassigned))
  .map(item=>String(item.start??'').slice(0,10))
  .filter(validDay)
  .sort();
 if(dates.some(day=>day.slice(0,7)===today.slice(0,7)))return undefined;
 return dates.find(day=>day>=today)??dates.at(-1);
}
