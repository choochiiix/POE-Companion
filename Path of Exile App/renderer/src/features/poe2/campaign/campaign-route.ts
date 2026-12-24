import { campaignActs,campaignRewards,rewardStatus,type CampaignAct,type CampaignReward } from './campaign-planner.ts';
import type { Poe2CampaignRewardState } from '../../../../../calculation-engine/poe2/model.ts';
export type RouteFilter='all'|'unchecked'|'unresolved';
export type CampaignRoute={version:1;checked:string[];act?:CampaignAct;filter:RouteFilter};
export const routeStoragePrefix='poe-companion.campaign-checklist.v1.poe2:';
export const campaignRewardKey=(row:CampaignReward)=>row.kind==='fixed'?row.id:`choice:${row.attribute}:${row.resistance}`;
const validKeys=new Set(campaignRewards.map(campaignRewardKey));
const validActs=new Set(campaignActs.map(act=>act.id));
export const emptyRoute=():CampaignRoute=>({version:1,checked:[],filter:'all'});
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
export function parseRoute(raw:string|null):CampaignRoute{
 if(raw===null)return emptyRoute();
 if(raw.length>12000)throw new TypeError('Campaign checklist data is too large.');
 const value:unknown=JSON.parse(raw);
 if(!object(value)||value.version!==1||!Array.isArray(value.checked)||value.checked.length>campaignRewards.length||value.checked.some(key=>typeof key!=='string'||!validKeys.has(key))||new Set(value.checked).size!==value.checked.length||value.act!==undefined&&!validActs.has(value.act as CampaignAct)||value.filter!=='all'&&value.filter!=='unchecked'&&value.filter!=='unresolved')throw new TypeError('Invalid campaign checklist.');
 return {version:1,checked:[...value.checked],filter:value.filter,...(value.act!==undefined?{act:value.act as CampaignAct}:{})};
}
export function markReward(route:CampaignRoute,row:CampaignReward,done:boolean):CampaignRoute{
 const key=campaignRewardKey(row);if(!validKeys.has(key))throw new TypeError('Unknown campaign reward.');
 const next=route.checked.filter(id=>id!==key);if(done)next.push(key);return {...route,checked:next};
}
export function routeProgress(route:CampaignRoute,rows:readonly CampaignReward[]=campaignRewards){return{total:rows.length,checked:rows.filter(row=>route.checked.includes(campaignRewardKey(row))).length};}
export function visibleRewards(route:CampaignRoute,rewards:Poe2CampaignRewardState,act:CampaignAct){return campaignRewards.filter(row=>row.act===act&&(route.filter==='all'||route.filter==='unchecked'&&!route.checked.includes(campaignRewardKey(row))||route.filter==='unresolved'&&rewardStatus(rewards,row)==='unknown'));}
export function nextReward(route:CampaignRoute,rewards:Poe2CampaignRewardState){
 if(route.filter==='unresolved')return campaignRewards.find(row=>rewardStatus(rewards,row)==='unknown');
 const unchecked=campaignRewards.find(row=>!route.checked.includes(campaignRewardKey(row)));
 return unchecked??campaignRewards.find(row=>rewardStatus(rewards,row)==='unknown');
}
