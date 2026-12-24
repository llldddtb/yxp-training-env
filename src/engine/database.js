// 此文件只读取由tools/export_database.mjs生成的快照，不建立第二套人工资料库。
import fs from 'node:fs';
export const snapshot=JSON.parse(fs.readFileSync(new URL('./database_snapshot.json',import.meta.url),'utf8'));
export const stages=snapshot.stages;
export const stagesByName=new Map();
for(const s of stages) {
  if(!stagesByName.has(s.name)) stagesByName.set(s.name,[]);
  stagesByName.get(s.name).push(s);
}
export function loadEngineData() {
  return {swogi:structuredClone(snapshot.engine.swogi),names_json:structuredClone(snapshot.engine.names)};
}
