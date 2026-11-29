export function actionParticipantNames(payload){
 const items=Array.isArray(payload?.items)?payload.items:[];
 return [...new Set(items.filter(item=>typeof item?.id==='string'&&item.id&&typeof item?.display_name==='string')
  .map(item=>item.display_name.trim()).filter(Boolean))];
}
