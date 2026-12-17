// Keep the existing device preference, mapped to the Lovable semantic tokens.
// @ts-ignore The audited shared module is intentionally framework-neutral JS.
import {getAppearance, palettes, setAppearance} from '../../../../web/appearance.js';

export interface Appearance {color:string; density:'compact'|'comfortable'}
export interface Palette {id:string; name:string; accent:string; hover:string; soft:string}
export const workspacePalettes=palettes as readonly Palette[];
export const getWorkspaceAppearance=()=>getAppearance() as Appearance;

export function applyWorkspaceAppearance(value:Appearance=getWorkspaceAppearance()){
 const palette=workspacePalettes.find(item=>item.id===value.color)??workspacePalettes[0]!;
 document.documentElement.dataset.palette=palette.id;
 document.documentElement.dataset.density=value.density;
 document.documentElement.style.setProperty('--accent', palette.soft);
 document.documentElement.style.setProperty('--accent-foreground', palette.accent);
 document.documentElement.style.setProperty('--accent-ink', palette.accent);
 document.documentElement.style.setProperty('--accent-soft', palette.soft);
 document.documentElement.style.setProperty('--accent-hover', palette.hover);
 if (value.density === 'comfortable') {
  document.documentElement.style.setProperty('--row-py', '0.625rem');
  document.documentElement.style.setProperty('--card-p', '1.25rem');
  document.documentElement.style.setProperty('--section-gap', '1.25rem');
 } else {
  document.documentElement.style.setProperty('--row-py', '0.375rem');
  document.documentElement.style.setProperty('--card-p', '0.75rem');
  document.documentElement.style.setProperty('--section-gap', '0.75rem');
 }
 return value;
}

export function saveWorkspaceAppearance(change:Partial<Appearance>){
 const value=setAppearance(change) as Appearance;
 applyWorkspaceAppearance(value);
 window.dispatchEvent(new CustomEvent('travaux:appearance',{detail:value}));
 return value;
}
