export function actionHref(projectId:string,actionId:string){
 const query=new URLSearchParams({view:'table',action:actionId});
 return `#/chantiers/${encodeURIComponent(projectId)}?${query}`;
}
