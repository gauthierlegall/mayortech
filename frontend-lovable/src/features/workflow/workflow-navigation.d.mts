export type WorkflowSection = 'validation' | 'suivi' | 'concepteur';
export type WorkflowPath = '/workflows' | '/workflows/suivi' | '/concepteur';

export const workflowSections: readonly {id:WorkflowSection; path:WorkflowPath; label:string}[];
export function workflowNavigationHref(path:WorkflowPath, search?:string):string;
export function workflowSection(pathname:string, search?:string):WorkflowSection|null;
