export type WorkflowPresentation = 'unavailable' | 'consultation' | 'simulation';

export function workflowPresentation(
  session?: {auth_required?: boolean; demo?: boolean; public_demo?: boolean} | null,
  access?: {signature_simulation?: boolean} | null,
): WorkflowPresentation;

export function canDraftPublicWorkflow(
  session: {authenticated?:boolean; auth_required?:boolean; demo?:boolean; public_demo?:boolean; actor?:{tenant_id?:string}} | null | undefined,
  profile:string,
): boolean;
