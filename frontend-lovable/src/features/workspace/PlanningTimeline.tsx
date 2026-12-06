import {useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode} from 'react';
import {CalendarClock, ChevronLeft, ChevronRight, Diamond} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {formatDate} from './model';
import {
 dayFromGanttDate, planningMilestones, shiftMonth, shiftPlanningDay, shiftPlanningRange,
 timelineAction, timelineOverview, timelinePlacement, timelineWindow, validDay,
 type ScheduleDates, type ScheduleDragMode, type TimelineScale,
} from './planning-model.mjs';
import type {NativeAction} from './native-actions';
import type {ProjectRecord} from './ProjectPanels.types';

export interface TimelineGroup {
 project:Pick<ProjectRecord,'id'|'name'|'reference'|'facts'|'properties'>;
 actions:NativeAction[];
 deadline?:string;
}

export interface TimelinePoint {
 id:string;
 date:string;
 label:string;
 kind:'event'|'proposal';
 onOpen?:()=>void;
}

interface Props {
 groups:TimelineGroup[];
 month:string;
 onMonth:(value:string)=>void;
 onAction:(action:NativeAction)=>void;
 onScheduleChange?:(action:NativeAction, dates:ScheduleDates)=>void|Promise<void>;
 onSource?:(sourceId:string)=>void;
 canWrite:boolean;
 canEditAction?:(action:NativeAction)=>boolean;
 controls?:ReactNode;
 loading?:boolean;
 unavailable?:boolean;
 saving?:boolean;
 showProjectHeaders?:boolean;
 focusedActionId?:string;
 focusDate?:string;
 points?:TimelinePoint[];
 scenarioDay?:string;
}

interface Drag {
 action:NativeAction;
 pointerId:number;
 startX:number;
 startScroll:number;
 viewport:HTMLElement|null;
 dayWidth:number;
 mode:ScheduleDragMode;
 moved:boolean;
}

const dateOf=(day:string)=>new Date(day+'T12:00:00Z');
const weekend=(day:string)=>[0,6].includes(dateOf(day).getUTCDay());
const weekday=new Intl.DateTimeFormat('fr-FR',{weekday:'short',timeZone:'UTC'});
const monthName=new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
const shortMonth=new Intl.DateTimeFormat('fr-FR',{month:'short',timeZone:'UTC'});
const formatDay=(day:string)=>formatDate(day,'',true);
const scales:[TimelineScale,string][]=[['week','Semaine'],['month','Mois'],['quarter','Trimestre']];

function TimelineBar({action,first,last,columns,editable,saving,onAction,onScheduleChange}:{
 action:NativeAction;
 first:string;
 last:string;
 columns:number;
 editable:boolean;
 saving:boolean;
 onAction:()=>void;
 onScheduleChange?:(action:NativeAction, dates:ScheduleDates)=>void|Promise<void>;
}){
 const gesture=useRef<Drag|null>(null);
 const ignoreClick=useRef(false);
 const pending=useRef(false);
 const [preview,setPreview]=useState<ScheduleDates|null>(null);
 const start=preview?.startDate||action.start!;
 const end=preview?.dueDate||action.due;
 const original=timelinePlacement(action.start!,action.due,first,columns);
 const shown=timelinePlacement(start,end,first,columns);
 if(!original)return null;
 const placement=shown||original;
 const editableNow=editable&&!saving;
 const description=`${action.title} · du ${formatDay(start)} au ${formatDay(end)}`;

 function startDrag(event:PointerEvent<HTMLButtonElement>){
  if(!editableNow||pending.current||gesture.current||event.button!==0)return;
  const track=event.currentTarget.closest('.gantt-track');
  const width=(track?.getBoundingClientRect().width||0)/columns;
  if(width<1)return;
  const edge=(event.target as Element).closest<HTMLElement>('[data-gantt-edge]')?.dataset.ganttEdge;
  const viewport=event.currentTarget.closest<HTMLElement>('.gantt-scroll');
  gesture.current={action,pointerId:event.pointerId,startX:event.clientX,startScroll:viewport?.scrollLeft||0,viewport,dayWidth:width,mode:edge==='start'||edge==='end'?edge:'move',moved:false};
  ignoreClick.current=false;
  event.currentTarget.setPointerCapture(event.pointerId);
 }

 function datesAt(event:PointerEvent<HTMLButtonElement>,drag:Drag){
  const pixels=event.clientX-drag.startX+(drag.viewport?.scrollLeft||0)-drag.startScroll;
  drag.moved ||= Math.abs(pixels)>=4;
  const offset=Math.sign(pixels)*Math.round(Math.abs(pixels)/drag.dayWidth);
  return offset?shiftPlanningRange(drag.action,drag.mode,offset):null;
 }

 function moveDrag(event:PointerEvent<HTMLButtonElement>){
  const drag=gesture.current;
  if(!drag||event.pointerId!==drag.pointerId)return;
  setPreview(datesAt(event,drag));
 }

 function clearDrag(){
  gesture.current=null;
  if(!pending.current)setPreview(null);
 }

 async function finishDrag(event:PointerEvent<HTMLButtonElement>){
  const drag=gesture.current;
  if(!drag||event.pointerId!==drag.pointerId)return;
  const dates=datesAt(event,drag);
  ignoreClick.current=drag.moved;
  gesture.current=null;
  if(!dates||!editableNow||!onScheduleChange){setPreview(null);return;}
  pending.current=true;
  setPreview(dates);
  try{await onScheduleChange(drag.action,dates);}
  catch{/* The planning screen displays the save error. */}
  finally{pending.current=false;setPreview(null);}
 }

 return <button type="button" className={`gantt-bar ${action.status==='Terminé'?'completed':action.status==='En attente'?'waiting':''}`}
  style={{gridColumn:`${placement.column} / span ${placement.span}`,gridRow:1}}
  title={description} aria-label={`${editable?'Modifier':'Consulter'} ${description}`}
  data-gantt-editable={editableNow||undefined} data-gantt-start={start} data-gantt-end={end}
  data-gantt-preview={preview?'true':undefined} data-gantt-outside={!shown||undefined}
  onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={event=>void finishDrag(event)}
  onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}
  onKeyDown={event=>{if(event.key==='Escape'&&gesture.current){event.preventDefault();clearDrag();}}}
  onClick={event=>{if(event.detail!==0&&ignoreClick.current){ignoreClick.current=false;return;}onAction();}}>
  {editable&&start>=first&&<span className="gantt-handle" data-gantt-edge="start" aria-hidden="true"/>}
  <span className="gantt-bar-text">
   {start<first&&<span className="gantt-continuation" aria-hidden="true">‹</span>}
   {placement.span>2&&<span className="gantt-bar-caption">{preview?`${formatDate(start,'')} – ${formatDate(end,'')}`:action.title}</span>}
   {end>last&&<span className="gantt-continuation" aria-hidden="true">›</span>}
  </span>
  {editable&&end<=last&&<span className="gantt-handle" data-gantt-edge="end" aria-hidden="true"/>}
 </button>;
}

interface Marker {
 id:string;
 date:string;
 label:string;
 kind:'event'|'proposal'|'confirmed';
 onOpen?:()=>void;
}

function TimelineMarkers({markers,first,columns}:{markers:Marker[];first:string;columns:number}){
 const days=new Map<string,Marker[]>();
 for(const marker of markers){
  const items=days.get(marker.date)||[];
  items.push(marker);days.set(marker.date,items);
 }
 return Array.from(days,([day,items])=>{
  const position=timelinePlacement(day,day,first,columns);
  if(!position)return null;
  return <div key={day} className="gantt-marker-stack" style={{gridColumn:position.column,gridRow:1}}>
   {items.map(({id,label,kind,onOpen})=>{
    const Icon=kind==='event'?CalendarClock:Diamond;
    const props={className:`gantt-milestone gantt-point gantt-point--${kind}`,title:label,'aria-label':label};
    return onOpen?<button key={id} type="button" {...props} onClick={onOpen}><Icon size={17} aria-hidden="true"/></button>:<span key={id} {...props} role="img"><Icon size={17} aria-hidden="true"/></span>;
   })}
  </div>;
 });
}

export function PlanningTimeline({groups,month,onMonth,onAction,onScheduleChange,onSource,canWrite,canEditAction,controls,loading=false,unavailable=false,saving=false,showProjectHeaders=true,focusedActionId,focusDate,points=[],scenarioDay}:Props){
 const [scale,setScale]=useState<TimelineScale>('month');
 const [chosenDay,setChosenDay]=useState(focusDate||'');
 useEffect(()=>{if(focusDate)setChosenDay(focusDate);},[focusDate]);
 const scrollRef=useRef<HTMLDivElement>(null);
 const today=scenarioDay??dayFromGanttDate(new Date());
 const currentDayLabel=scenarioDay?'Début du scénario':'Aujourd’hui';
 const relatedDays=groups.flatMap(group=>[
  ...group.actions.flatMap(action=>{const entry=timelineAction(action);return entry?[entry.start,entry.end]:[];}),
  ...planningMilestones(group.project,group.deadline).map(item=>item.date),
 ]).filter(day=>day.startsWith(month)).sort();
 const focusDay=groups.flatMap(group=>group.actions).find(action=>action.id===focusedActionId)?.start;
 const weekDay=chosenDay.startsWith(month)?chosenDay:focusDay?.startsWith(month)?focusDay:today.startsWith(month)?today:relatedDays[0]||month+'-01';
 const range=timelineWindow(month,scale,weekDay);
 const first=range.start,last=range.days[range.days.length-1];
 const style={gridTemplateColumns:`repeat(${range.days.length}, minmax(0, 1fr))`};
 const label=scale==='week'?`${formatDate(first,'')} – ${formatDay(last)}`:scale==='quarter'?`${monthName.format(dateOf(first))} – ${monthName.format(dateOf(last))}`:monthName.format(dateOf(first));
 const scheduledGroups=groups.map(group=>({...group,actions:group.actions.filter(action=>timelineAction(action))}));
 const overview=timelineOverview(groups,month,range);
 const visiblePoints=points.filter(point=>validDay(point.date));
 const hasDates=overview.hasDates||visiblePoints.length>0;
 const dragAvailable=Boolean(onScheduleChange&&canWrite);
 const canDragVisible=dragAvailable&&scheduledGroups.some(group=>group.actions.some(action=>Boolean(action.start&&timelinePlacement(action.start,action.due,first,range.days.length)&&(canEditAction?.(action)??true))));

 useEffect(()=>{
  const scroll=scrollRef.current;
  if(!scroll||loading)return;
  const focusedRow=Array.from(scroll.querySelectorAll<HTMLElement>('[data-timeline-row]')).find(row=>row.dataset.timelineRow===focusedActionId);
  const focusButton=focusedRow?.querySelector<HTMLButtonElement>('.gantt-action-name');
  const firstBar=focusedRow?.querySelector('.gantt-bar')||Array.from(scroll.querySelectorAll<HTMLElement>('.gantt-bar')).find(bar=>String(bar.dataset.ganttEnd)>=today)||scroll.querySelector('.gantt-bar');
  const target=firstBar||scroll.querySelector('.gantt-heading .gantt-today');
  const labelWidth=scroll.querySelector('.gantt-label')?.getBoundingClientRect().width||0;
  if(target&&scroll.scrollWidth>scroll.clientWidth){
   const leading=target.getBoundingClientRect().left-scroll.getBoundingClientRect().left+scroll.scrollLeft;
   scroll.scrollLeft=Math.max(0,leading-labelWidth-44);
  }
  focusButton?.focus({preventScroll:true});
 },[first,focusedActionId,hasDates,loading,today]);

 function step(direction:number){
  if(scale==='week'){
   const next=shiftPlanningDay(weekDay,direction*7);
   if(next){setChosenDay(next);onMonth(next.slice(0,7));}
  }else onMonth(shiftMonth(month,direction*(scale==='quarter'?3:1)));
 }

 const cells=()=>range.days.map((day,index)=><span key={day}
  className={`gantt-cell${weekend(day)?' weekend':''}${day===today?' gantt-today':''}`}
  style={{gridColumn:index+1}} aria-hidden="true"/>);
 const scaleLabel=scale==='week'?'Semaine':scale==='quarter'?'Trimestre':'Mois';

 return <>
  <div className="planning-month-toolbar">
   <div className="month-navigation">
    <Button variant="ghost" size="icon" aria-label={`${scaleLabel} précédent${scale==='week'?'e':''}`} onClick={()=>step(-1)}><ChevronLeft/></Button>
    <h3 aria-live="polite">{label}</h3>
    <Button variant="ghost" size="icon" aria-label={`${scaleLabel} suivant${scale==='week'?'e':''}`} onClick={()=>step(1)}><ChevronRight/></Button>
    <Button variant="ghost" size="sm" onClick={()=>{setChosenDay(today);onMonth(today.slice(0,7));}}>{currentDayLabel}</Button>
   </div>
   <div className="planning-view-switch" role="group" aria-label="Échelle du Gantt">
    {scales.map(([value,title])=><Button key={value} size="sm" variant={scale===value?'secondary':'ghost'} aria-pressed={scale===value} onClick={()=>setScale(value)}>{title}</Button>)}
   </div>
   {controls}
  </div>
  {hasDates&&<div className="gantt-legend">
   <span><i className="project-dot"/>Période d’action</span>
   <span><Diamond size={12}/>Jalon confirmé</span>
   {visiblePoints.some(point=>point.kind==='proposal')&&<span><i className="gantt-legend-proposal"/>Date proposée</span>}
   {visiblePoints.some(point=>point.kind==='event')&&<span><CalendarClock size={13}/>Rendez-vous d’agenda</span>}
  </div>}
  {canDragVisible&&<p className="planning-drag-help">Glissez une barre pour décaler l’action. Tirez une extrémité pour ajuster sa durée. Sélectionnez l’action pour saisir ses dates.</p>}
  {hasDates&&<div ref={scrollRef} className="gantt-scroll" role="region" aria-label={`Planning de ${label}`} aria-busy={loading||saving} tabIndex={0}>
   <div className="gantt-board" data-scale={scale} style={{'--gantt-columns':range.days.length} as CSSProperties}>
    <div className="gantt-line gantt-heading">
     <div className="gantt-label">{showProjectHeaders?'CHANTIER / ACTION':'ACTION'}</div>
     <div className="gantt-track" style={style}>
      {range.days.map(day=>{
       const date=dateOf(day),firstOfMonth=date.getUTCDate()===1;
       const showLabel=scale!=='quarter'||firstOfMonth||date.getUTCDay()===1||day===today;
       return <span key={day} className={`gantt-day${weekend(day)?' weekend':''}${day===today?' gantt-today':''}`} title={day===today?currentDayLabel+' · '+formatDay(day):formatDay(day)}>
        {showLabel&&<>{day!==today&&<small>{firstOfMonth?shortMonth.format(date):weekday.format(date).slice(0,2)}</small>}{date.getUTCDate()}</>}
        {day===today&&<span className="gantt-today-label">{scenarioDay?'Scénario':currentDayLabel}</span>}
       </span>;
      })}
     </div>
    </div>
    {scheduledGroups.map(({project,actions,deadline})=>{
     const markers:Marker[]=planningMilestones(project,deadline).map(item=>({
      id:item.id,date:item.date,kind:'confirmed',label:`${item.label} · ${formatDay(item.date)}`,
      onOpen:item.sourceId&&onSource?()=>onSource(item.sourceId!):undefined,
     }));
     if(!showProjectHeaders)markers.push(...visiblePoints);
     if(!actions.length&&!markers.length)return null;
     return <div className="gantt-project" key={project.id} data-timeline-project={project.id}>
      {(showProjectHeaders||markers.length>0)&&<div className="gantt-line project-line">
       <div className="gantt-label">{showProjectHeaders?<><a href={`#/chantiers/${encodeURIComponent(project.id)}?view=gantt`}>{project.name}</a><small>{project.reference}</small></>:<strong>Jalons et visites</strong>}</div>
       <div className="gantt-track" style={style}>{cells()}<TimelineMarkers markers={markers} first={first} columns={range.days.length}/></div>
      </div>}
      {actions.map(action=>{
       const entry=timelineAction(action)!;
       const placement=timelinePlacement(entry.start,entry.end,first,range.days.length);
       const editable=dragAvailable&&(canEditAction?.(action)??true);
       return <div className="gantt-line" key={action.id} data-timeline-row={action.id} data-timeline-focused={action.id===focusedActionId||undefined}>
        <div className="gantt-label gantt-action-label">
         <Button variant="ghost" className="gantt-action-name" onClick={()=>onAction(action)}>{action.title}</Button>
         <small>{[action.owner,action.status].filter(Boolean).join(' · ')||'À attribuer'}</small>
         <small>{entry.kind==='deadline'?`Échéance le ${formatDate(action.due,'')} · Début non renseigné`:`${formatDate(entry.start,'')} – ${formatDate(entry.end,'')}`}</small>
        </div>
        <div className="gantt-track" style={style}>{cells()}{placement&&(entry.kind==='deadline'?
         <button type="button" className="gantt-milestone action-deadline" style={{gridColumn:placement.column,gridRow:1}} onClick={()=>onAction(action)} aria-label={`Échéance de ${action.title} le ${formatDate(action.due,'')}`}><Diamond size={17}/></button>:
         <TimelineBar action={action} first={first} last={last} columns={range.days.length} editable={editable} saving={saving||loading} onAction={()=>onAction(action)} onScheduleChange={onScheduleChange}/>)}</div>
       </div>;
      })}
     </div>;
    })}
   </div>
  </div>}
  {!hasDates&&!loading&&(unavailable?<p className="planning-status">Le chargement des dates est incomplet. Actualisez le planning pour vérifier leur disponibilité.</p>:<div className="planning-empty"><div><h3>Aucune date à afficher</h3><p>{groups.length?'Les actions datées et les échéances renseignées apparaîtront ici.':'Aucun dossier pour cette sélection.'}</p>{canWrite&&groups.length>0&&<a href="#/actions">Créer une action</a>}</div></div>)}
  {!loading&&overview.hasDates&&overview.visibleCount===0&&overview.nearestMonth&&!visiblePoints.some(point=>point.date>=first&&point.date<=last)&&<p className="planning-status">Des dates existent en dehors de la période affichée. <Button variant="link" size="sm" onClick={()=>{setScale('month');onMonth(overview.nearestMonth!);}}>Voir la période la plus proche</Button></p>}
 </>;
}
