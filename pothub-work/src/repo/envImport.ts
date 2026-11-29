export type EnvImportEntry={name:string;value:string};
export type EnvImportResult={entries:EnvImportEntry[];invalidLines:number[]};
/** Parse common .env syntax conservatively. Values are kept as entered, except matching outer quotes are removed. */
export function parseEnvText(source:string):EnvImportResult{
 const entries:EnvImportEntry[]=[];const invalidLines:number[]=[];
 for(const [index,line] of source.split(/\r?\n/).entries()){
  const text=line.trim();if(!text||text.startsWith('#'))continue;
  const match=text.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if(!match){invalidLines.push(index+1);continue;}
  let value=match[2].trim();if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
  entries.push({name:match[1].toUpperCase(),value});
 }
 return {entries,invalidLines};
}
