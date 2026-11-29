import type {NativeAction} from './native-actions';

interface TrialDates {id:string;projectId:string;start:string;due:string;baseStart:string;baseDue:string}
type TrialStorage=Pick<Storage,'getItem'|'setItem'>;
interface TrialSession {authenticated?:boolean;public_demo?:boolean;actor?:{tenant_id?:string}}
interface TrialProject {commission_id?:string;specialization?:string}

export function isPlanningTrial(session:TrialSession|null|undefined,profile:string):boolean;
export function canTrialPlanProject(project:TrialProject|null|undefined):boolean;
export function loadTrialDates(storage:TrialStorage):TrialDates[];
export function applyTrialDates(action:NativeAction,dates:TrialDates[]):NativeAction;
export function saveTrialDates(storage:TrialStorage,canonical:NativeAction,displayed:NativeAction,patch:Record<string,string|number>):void;
export function clearTrialDates(storage:TrialStorage,projectIds:string[]):void;
