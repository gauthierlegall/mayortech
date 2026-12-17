import {workspaceRequest} from '../../../../web/api.js';
import type {EnrollmentDecision, EnrollmentItemCorrection, EnrollmentState} from './municipal-enrollment-model';

const endpoint = '/municipal-enrollment';
function send(path:string, payload:object, method:'POST' | 'PATCH' = 'POST'):Promise<EnrollmentState> {
  return workspaceRequest(`${endpoint}${path}`, {method, body:JSON.stringify(payload)});
}

export const municipalEnrollmentApi = {
  get:():Promise<EnrollmentState> => workspaceRequest(endpoint),
  message:(revision:number, text:string, communeCode?:string) => send('/messages', {
    revision, text, ...(communeCode ? {commune_code:communeCode} : {}),
  }),
  upload:(revision:number, filename:string, content_base64:string) => send('/documents', {revision, filename, content_base64}),
  research:(revision:number) => send('/research', {revision}),
  draft:(revision:number) => send('/draft', {revision}),
  review:(revision:number, id:string, decision:EnrollmentDecision, fields?:Partial<EnrollmentItemCorrection>) =>
    send(`/items/${encodeURIComponent(id)}`, {revision, decision, ...fields}, 'PATCH'),
  publish:(revision:number) => send('/publish', {revision}),
  reopen:(revision:number) => send('/reopen', {revision}),
};

export function documentBase64(file:File):Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const encoded = String(reader.result ?? '').split(',')[1];
      if (encoded) resolve(encoded);
      else reject(new Error('Ce document est vide.'));
    };
    reader.onerror = () => reject(new Error('Le document ne peut pas être lu sur cet appareil.'));
    reader.readAsDataURL(file);
  });
}
