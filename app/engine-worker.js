"use strict";(()=>{var Ga=Object.defineProperty;var go=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(o){throw n=[o],o}};var Oa=(e,t)=>{for(var n in t)Ga(e,n,{get:t[n],enumerable:!0})};function ja(e){let t="";for(let o=0;o<e.length;o+=32768)t+=String.fromCharCode(...e.subarray(o,o+32768));return btoa(t)}function za(e){let t=atob(e),n=new Uint8Array(t.length);for(let o=0;o<t.length;o++)n[o]=t.charCodeAt(o);return n}var Wa,Ka,Dn,qt,R=go(()=>{"use strict";Wa=new TextEncoder,Ka=new TextDecoder;Dn=class e extends Uint8Array{toString(t="utf8"){return t==="base64"?ja(this):Ka.decode(this)}static from(t,n){if(typeof t=="string"){let o=n==="base64"?za(t):Wa.encode(t);return new e(o.buffer,o.byteOffset,o.byteLength)}return t instanceof ArrayBuffer?new e(t):ArrayBuffer.isView(t)?new e(t.buffer,t.byteOffset,t.byteLength):new e(t)}},qt=globalThis;typeof qt.Buffer>"u"&&(qt.Buffer=Dn);typeof qt.process>"u"&&(qt.process={env:{},platform:"browser",versions:{}})});var $o={};Oa($o,{basename:()=>Eo,createRequire:()=>Mo,default:()=>Il,dirname:()=>Xt,existsSync:()=>gt,fileURLToPath:()=>ht,join:()=>Ce,readFileSync:()=>Le,registerVfs:()=>jn,registerVfsText:()=>zn,resolve:()=>mt,statSync:()=>Qt});function Ie(e){let t=e.replace(/\\/g,"/"),n=t.startsWith("/"),o=[];for(let s of t.split("/"))!s||s==="."||(s===".."?o.length>0&&o.pop():o.push(s));return(n?"/":"")+o.join("/")}function jn(e){ft.clear(),pt.clear(),pt.add("/");for(let[t,n]of e){let o=Ie(t);ft.set(o,n);let s=o.indexOf("/",1);for(;s!==-1;)pt.add(o.slice(0,s)),s=o.indexOf("/",s+1)}}function zn(e,t){let n=Ie(e);ft.set(n,new TextEncoder().encode(t));let o=n.indexOf("/",1);for(;o!==-1;)pt.add(n.slice(0,o)),o=n.indexOf("/",o+1)}function gt(e){let t=Ie(e);return ft.has(t)||pt.has(t)}function Le(e,t){let n=Ie(e),o=ft.get(n);if(!o){let i=new Error(`ENOENT: no such file in VFS: ${n}`);throw i.code="ENOENT",i}return(typeof t=="string"?t:t?.encoding)?$l.decode(o):o}function Qt(e){let t=Ie(e);if(pt.has(t))return{isDirectory:()=>!0,isFile:()=>!1};if(ft.has(t))return{isDirectory:()=>!1,isFile:()=>!0};let n=new Error(`ENOENT: no such path in VFS: ${t}`);throw n.code="ENOENT",n}function Ce(...e){return Ie(e.filter(Boolean).join("/"))}function mt(...e){let t="/";for(let n of e){if(!n)continue;let o=n.replace(/\\/g,"/");t=o.startsWith("/")?o:`${t}/${o}`}return Ie(t)}function Xt(e){let t=Ie(e),n=t.lastIndexOf("/");return n<=0?"/":t.slice(0,n)}function Eo(e){let t=Ie(e),n=t.lastIndexOf("/");return n===-1?t:t.slice(n+1)}function ht(e){let t=typeof e=="string"?e:e.href;try{return Ie(new URL(t).pathname)}catch{return Ie(t.replace(/^file:\/\//,""))}}function Mo(e){return t=>{throw new Error("createRequire is not available in the browser worker")}}var $l,ft,pt,Il,Ae=go(()=>{"use strict";R();$l=new TextDecoder("utf-8"),ft=new Map,pt=new Set(["/"]);Il={existsSync:gt,readFileSync:Le,statSync:Qt,join:Ce,resolve:mt,dirname:Xt,basename:Eo,fileURLToPath:ht,createRequire:Mo}});R();R();R();R();var He={"pinnacle-boss":{enemyIsBoss:"Pinnacle",multiplierNearbyEnemies:1,multiplierNearbyRareOrUniqueEnemies:1,conditionEnemyIsolated:!0,conditionKilledRecently:!1,conditionSurrounded:!1},mapping:{enemyIsBoss:"None",multiplierNearbyEnemies:5,multiplierNearbyRareOrUniqueEnemies:1,conditionEnemyIsolated:!1,conditionKilledRecently:!0,conditionSurrounded:!0}};R();var vo=["questAct 1ClearfellBeira","questAct 1FreythornKing In The Mists","questAct 1Ogham ManorCandlemass","questAct 2Spires of DesharSisters of Garukhan Shrine","questAct 3Azak BogIgnagduk","questAct 3Jiquani's MachinariumBlackjaw","questAct 4Eye of HinekoraSilent Hall","questInterlude 2Khari CrossingMolten Shrine","questInterlude 3Kriar VillageLythara"],wo=["questAct 2Valley of the TitansMedallion","questAct 3Venom CryptsVenom Draught","questAct 4Eye of HinekoraTribal Medicine","questAct 4Halls Of The DeadTawhoa's Test","questAct 4Halls Of The DeadTasalio's Test","questAct 4Halls Of The DeadNgamahu's Test","questAct 4Abandoned PrisonGoddess of Justice","questInterlude 2QimahSeven Pillars"];function ge(e,t){return e<t?-1:e>t?1:0}function Ne(e,t){let n=new Set;for(let o of e)if(t(o)){let s=o.name.trim();s.length>0&&n.add(s)}return[...n].sort(ge)}function Yt(e,t){return e.passives.keystones.includes(t)}function qa(e,t){return t!==1&&t!==2?!0:e.skills.some(n=>n.weaponSet===t)}function ko(e,t,n){let o=[],s=[];for(let i of[...n].sort(ge)){let l=t.filter(u=>u.name===i);if(l.length===0)continue;if(l.some(u=>qa(e,u.weaponSet))){o.push(i);continue}let c=[...new Set(l.map(u=>u.weaponSet))].sort((u,g)=>u-g);for(let u of c)s.push({name:i,weaponSet:u})}return{active:o,unusedSwap:s}}function ut(e,t){return ko(e,e.uniques,t)}function et(e,t){return ko(e,e.passives.notables,t)}function So(e){let t=[],n=new Set,o=[...e].sort((s,i)=>ge(s.name,i.name)||s.weaponSet-i.weaponSet);for(let s of o){let i=`${s.name}\0${s.weaponSet}`;n.has(i)||(n.add(i),t.push(s))}return t.map(s=>`${s.name} in weapon set ${s.weaponSet}, no skill used from that set`).join("; ")}function Ke(e){return{class:3,status:"review",source:So(e)}}function mo(e,t){return e.skills.some(n=>n.name===t)}function Nn(e,t){let n=new Set;for(let o of e)for(let s of o.supports)t(s,o)&&n.add(s);return[...n].sort(ge)}var Ha=["Armour Breaker","Armour Piercing Rounds","Ferocious Roar","Resonating Shield"],Va=["Armour Break I","Armour Break II","Armour Break III","Mark for Death","Uul-Netol's Embrace"],Ya=["Wylund's Stake"],ho=["Corrosion","Styrn's Ferocity"],Ja=["Effigy of Cruelty","Sandstorm Visage"],Qa=["Malice"],Xa=["Lingering Illusion","Wing Blast"],Za=["Killing Palm","Power Siphon","Devour","Profane Ritual"],el=["Cull the Weak","Mist Raven"],tl=["Disengage"],nl=["Crushing Fear"];function rl(e,t,n){return{Power:ol(e,t,n),Frenzy:sl(e,t,n),Endurance:il(e,t)}}function ol(e,t,n){let o=n==="mapping",s=e.name,i=[];return(Xa.includes(s)||o&&Za.includes(s))&&i.push(s),s==="Siphoning Strike"&&t.skills.some(l=>l.ailments.Shock>0)&&i.push(s),e.skillTypes.includes("ComboStacking")&&e.supports.includes("Ailith's Chimes")&&i.push("Ailith's Chimes"),e.skillTypes.includes("Offering")&&e.supports.includes("Guatelitzi's Ablation")&&i.push("Guatelitzi's Ablation"),et(t,["Infusion of Power"]).active.length>0&&e.skillTypes.includes("GeneratesInfusion")&&i.push("Infusion of Power"),i}function sl(e,t,n){let o=e.name,s=[];return o==="Combat Frenzy"&&t.skills.some(i=>i.ailments.Freeze>0||i.ailments.Electrocute>0||i.ailments.Pin>0)&&s.push(o),o==="Sniper's Mark"&&t.skills.some(i=>i.critChance>0)&&s.push(o),(tl.includes(o)||n==="mapping"&&el.includes(o))&&s.push(o),s}function il(e,t){let n=[];e.name==="Magma Barrier"&&n.push(e.name);for(let o of e.supports)(o==="Perfected Endurance"||t.flags.CanArmourBreak&&(o==="Armour Break II"||o==="Armour Break III"))&&n.push(o);return n}function al(e){return e==="Charge Profusion"||e.startsWith("Charge Profusion ")}function yo(e){return e==="Charge Profusion"||e==="Charge Profusion I"}function ll(e,t,n,o){let s=rl(t,n,o),l=s.Power.length+s.Frenzy.length+s.Endurance.length>0||o==="mapping"&&nl.includes(t.name)?t.supports.filter(al):[],c=l.filter(yo);for(let u of["Power","Frenzy","Endurance"])e[u].push(...s[u]),s[u].length>0&&e[u].push(...c);e.Any.push(...l.filter(u=>!yo(u)))}var dl=["Voll's Protector","Redflare Conduit","Breath of the Mountains"],cl=["Valako's Roar"];function ul(e,t){let n={Any:[],Power:[],Frenzy:[],Endurance:[],unusedSwap:{Any:[],Power:[],Frenzy:[],Endurance:[]}};for(let u of e.skills)ll(n,u,e,t);let o=et(e,["Infusion of Power"]);o.unusedSwap.length>0&&e.skills.some(u=>u.skillTypes.includes("GeneratesInfusion"))&&n.unusedSwap.Power.push(...o.unusedSwap);let s=et(e,["Thaumaturgic Generator"]);n.Any.push(...s.active),n.unusedSwap.Any.push(...s.unusedSwap);let i=ut(e,dl);n.Power.push(...i.active),n.unusedSwap.Power.push(...i.unusedSwap);let l=ut(e,cl);n.Frenzy.push(...l.active),n.unusedSwap.Frenzy.push(...l.unusedSwap);let c=et(e,["Cranial Impact"]);return n.Endurance.push(...c.active),n.unusedSwap.Endurance.push(...c.unusedSwap),n}var pl={Power:"Frenzy",Frenzy:"Endurance",Endurance:"Power"};function Ln(e,t,n){return{key:e,class:1,evaluate(o,s){if(Yt(o,"Conduit"))return null;let i=Yt(o,"Resonance"),l=ul(o,s),c=i?pl[t]:t,u=l[c],g=[...new Set([...u,...l.Any])].sort(ge);if(g.length>0){let y=i&&u.length>0?" (Resonance)":"";return{status:"enabled",value:!0,source:`${t} Charges from ${g.join(", ")}${y}`}}if(o.flags[n])return{status:"enabled",value:!0,source:`${t} Charges (${n})`};let h=[...l.unusedSwap[c],...l.unusedSwap.Any];return h.length>0?Ke(h):null}}}var fl=4,gl=8,ml=4,hl=4;function Vt(e,t,n,o){let s=null,i=!1,l=!1;for(let g of e){let h=t(g);if(typeof h!="number"||!Number.isFinite(h)){l=!0;continue}if(h<=0)continue;i=!0;let y=g.name.trim();if(y.length===0||!xo(g))continue;let w=On(g.hitChance,h,g.hitRate,n);(!s||w>s.uptime||w===s.uptime&&ge(y,s.name)<0)&&(s={name:y,uptime:w})}if(!i)return l?{class:3,status:"review",source:`${o} not measured (missing skill chance)`}:null;let c=l?"; some skills not measured (missing skill chance)":"";if(!s){let g=Ne(e,y=>{let w=t(y);return typeof w=="number"&&Number.isFinite(w)&&w>0});return{class:3,status:"review",source:`${g.length>0?`${o} uptime 0 % (${g.join(", ")}, non-hitting)`:`${o} uptime 0 % (non-hitting)`}${c}`}}let u=`${o} uptime ${Math.round(s.uptime*100)} % from ${s.name}${c}`;return s.uptime>=.5?{class:1,status:"enabled",value:!0,source:u}:{class:3,status:"review",source:u}}function Un(e,t,n,o){return{key:e,class:1,evaluate(s){if(!s.flags[t])return null;let i=Vt(s.skills,l=>l.chances?.[n],hl,`${o} Exposure`);return i||{class:3,status:"review",source:`${o} Exposure uptime 0 % (${t}, no skill chance)`}}}}function yl(e,t){return On(e.hitChance,e.ailments[t],e.hitRate,e.ailmentDurations[t])}function On(e,t,n,o){return!Number.isFinite(t)||!Number.isFinite(e)||!Number.isFinite(n)||!Number.isFinite(o)||t<=0||e<=0||n<=0||o<=0?0:1-(1-Math.max(0,Math.min(1,e/100*(t/100))))**(n*o)}var bl=["Atalui's Bloodletting","Lifetap"],bo=["Defiance Banner","Dread Banner","War Banner"],vl=["Aura","Buff","CreatesMinion","Herald","Mark","Minion","SummonsTotem"];function xo(e){let t=e.skillTypes;return(t.includes("Attack")||t.includes("Damage"))&&!vl.some(n=>t.includes(n))}var wl=25,kl=4;function Sl(e){let t=ut(e,["Blackheart"]);if(t.active.length===0)return t.unusedSwap.length>0?Ke(t.unusedSwap):null;let n=null;for(let s of e.skills){let i=s.name.trim();if(i.length===0||!xo(s))continue;let l=On(s.hitChance,wl,s.hitRate,kl);l<=0||(!n||l>n.uptime||l===n.uptime&&ge(i,n.name)<0)&&(n={name:i,uptime:l})}if(!n)return{class:3,status:"review",source:"Intimidate from Blackheart, no hitting skill"};let o=`Intimidate uptime ${Math.round(n.uptime*100)} % from Blackheart (${n.name})`;return n.uptime>=.5?{class:1,status:"enabled",value:!0,source:o}:{class:3,status:"review",source:o}}function Ro(e,t,n){let o=null;for(let i of e){if(i.ailments[t]<=0)continue;let l=i.name.trim();if(l.length===0)continue;let c=yl(i,t);(!o||c>o.uptime||c===o.uptime&&ge(l,o.name)<0)&&(o={name:l,uptime:c})}if(!o)return null;let s=`${n} uptime ${Math.round(o.uptime*100)} % from ${o.name}`;return o.uptime>=.5?{class:1,status:"enabled",value:!0,source:s}:{class:3,status:"review",source:s}}function Ht(e,t,n){return{key:e,class:1,evaluate(o){return Ro(o.skills,t,n)}}}function Gn(e,t,n){return{key:e,class:1,evaluate(o,s){let i=Ne(o.skills,l=>l.ailments[t]>0);return i.length===0?null:s==="mapping"?{class:1,status:"enabled",value:!0,source:`${n} buildup from ${i.join(", ")}`}:{class:3,status:"review",source:`${n} buildup from ${i.join(", ")}`}}}}var Jt=[{key:"multiplierRage",class:1,evaluate(e){return e.flags.CanGainRage?{status:"enabled",value:e.maxima.MaximumRage,source:"Rage generation (CanGainRage)"}:null}},{key:"multiplierCombo",class:1,evaluate(e){if(!e.mainSkill.skillTypes.includes("ComboStacking")||e.maxima.ComboStacksMax<=0)return null;let t=e.mainSkill.name.trim();return{status:"enabled",value:e.maxima.ComboStacksMax,source:t.length>0?`Combo stacking (${t})`:"Combo stacking"}}},{key:"multiplierWitheredStackCount",class:1,evaluate(e){let t=et(e,["Wither Away"]);if(!e.flags.CanWither)return t.unusedSwap.length>0?Ke(t.unusedSwap):null;let n=[...new Set([...Ne(e.skills,o=>o.name.includes("Wither")),...Nn(e.skills,o=>o.includes("Wither"))])].sort(ge);return n.length>0?{status:"enabled",value:10,source:`Withered (10 stacks) from ${n.join(", ")}`}:t.active.length>0?{status:"enabled",value:1,source:"Withered (1 stack) from Wither Away"}:t.unusedSwap.length>0?Ke(t.unusedSwap):{class:3,status:"review",source:"Withered from an unlisted source (CanWither)"}}},{key:"conditionEnemyCriticalWeakness",class:1,evaluate(e){let t=ut(e,Ja),n=[...t.active,...Qa.filter(o=>mo(e,o))].sort(ge);return n.length>0?{status:"enabled",value:!0,source:`Critical Weakness from ${n.join(", ")}`}:t.unusedSwap.length>0?Ke(t.unusedSwap):e.flags.ApplyCriticalWeakness?{class:3,status:"review",source:"Critical Weakness from an unlisted source (ApplyCriticalWeakness)"}:null}},{key:"multiplierTailwind",class:1,evaluate(e){return e.flags.CanHaveTailwind?{class:3,status:"review",source:"Tailwind (CanHaveTailwind), lost when hit"}:null}},Ht("conditionEnemyShocked","Shock","Shock"),Ht("conditionEnemyIgnited","Ignite","Ignite"),{key:"conditionEnemyChilled",class:1,evaluate(e){let t=Ne(e.skills,n=>n.skillTypes.includes("ChillingArea")||n.skillTypes.includes("NonHitChill"));return t.length>0?{status:"enabled",value:!0,source:`Chill inflicted by ${t.join(", ")}`}:Ro(e.skills,"Chill","Chill")}},Ht("conditionEnemyBleeding","Bleed","Bleed"),Ht("conditionEnemyPoisoned","Poison","Poison"),Gn("conditionEnemyFrozen","Freeze","Freeze"),Gn("conditionEnemyElectrocuted","Electrocute","Electrocute"),Gn("conditionEnemyPinned","Pin","Pin"),Ln("usePowerCharges","Power","HaveMaximumPowerCharges"),Ln("useFrenzyCharges","Frenzy","HaveMaximumFrenzyCharges"),Ln("useEnduranceCharges","Endurance","HaveMaximumEnduranceCharges"),{key:"conditionEnemyArmourBroken",class:1,evaluate(e){let t=et(e,["Anvil's Weight"]);if(!e.flags.CanArmourBreak)return t.unusedSwap.length>0?Ke(t.unusedSwap):null;let n=(c,u)=>[...new Set([...Ne(e.skills,g=>c.includes(g.name.trim())),...Nn(e.skills,g=>u.includes(g))])].sort(ge),o=ut(e,Ya),s=[...n(Ha,Va),...o.active].sort(ge);if(s.length>0)return{status:"enabled",value:!0,source:`Armour Break from ${s.join(", ")}`};let i=[...n(ho,ho),...t.active].sort(ge),l=[...o.unusedSwap,...t.unusedSwap];if(i.length>0){let c=`Armour Break only from incidental sources (${i.join(", ")})`;return{class:3,status:"review",source:l.length>0?`${c}; ${So(l)}`:c}}return l.length>0?Ke(l):{class:3,status:"review",source:"Armour Break from an unlisted source (CanArmourBreak)"}}},Un("conditionEnemyFireExposure","CanApplyFireExposure","FireExposure","Fire"),Un("conditionEnemyColdExposure","CanApplyColdExposure","ColdExposure","Cold"),Un("conditionEnemyLightningExposure","CanApplyLightningExposure","LightningExposure","Lightning"),{key:"buffOnslaught",class:1,evaluate(e){let t=ut(e,["The Fall of the Axe"]);return t.active.length>0?{status:"enabled",value:!0,source:"Onslaught from The Fall of the Axe"}:e.flags.Onslaught?{status:"enabled",value:!0,source:"Onslaught"}:t.unusedSwap.length>0?Ke(t.unusedSwap):null}},{key:"buffArcaneSurge",class:1,evaluate(e){return e.skills.some(t=>t.supports.includes("Arcane Surge"))?{status:"enabled",value:!0,source:"Arcane Surge support"}:e.flags.ArcaneSurge?{status:"enabled",value:!0,source:"Arcane Surge (ArcaneSurge)"}:null}},{key:"buffUnholyMight",class:1,evaluate(e){return e.skills.some(t=>t.skillTypes.includes("Minion")&&t.supports.includes("Kurgal's Leash"))?{status:"enabled",value:!0,source:"Unholy Might from Kurgal's Leash"}:e.flags.UnholyMight?{status:"enabled",value:!0,source:"Unholy Might (UnholyMight)"}:null}},{key:"conditionEnemyBlinded",class:1,evaluate(e){return Vt(e.skills,t=>t.chances?.Blind,fl,"Blind")}},{key:"conditionEnemyDazed",class:1,evaluate(e){return Vt(e.skills,t=>t.chances?.Daze,gl,"Daze")}},{key:"conditionImpaledRecently",class:1,evaluate(e){let t=Ne(e.skills,n=>(n.chances?.Impale??0)>0||n.supports.includes("Impale"));return t.length===0?null:{status:"enabled",value:!0,source:`Impale from ${t.join(", ")}`}}},{key:"conditionEnemyMaimed",class:1,evaluate(e){return Vt(e.skills,t=>t.supports.includes("Maim")?100:0,ml,"Maim")}},{key:"conditionLowLife",class:1,evaluate(e){return e.flags.LowLife?{status:"enabled",value:!0,source:"Low Life (LowLife)"}:null}},{key:"conditionFullLife",class:1,evaluate(e){return e.flags.FullLife?{status:"enabled",value:!0,source:"Full Life (FullLife)"}:null}},{key:"conditionEnemyHasOpenWeakness",class:1,evaluate(e,t){if(He[t].enemyIsBoss==="None")return null;let n=et(e,["Predatory Instinct"]);return n.active.length>0?{status:"enabled",value:!0,source:"Open Weakness from Predatory Instinct"}:n.unusedSwap.length>0?Ke(n.unusedSwap):null}},{key:"windDancerStacks",class:1,evaluate(e){return e.maxima.WindDancerStacksLimit<=0?null:{status:"enabled",value:e.maxima.WindDancerStacksLimit,source:"Wind Dancer"}}},{key:"conditionCritRecently",class:1,evaluate(e){if(Yt(e,"Resolute Technique"))return null;let t=Ne(e.skills,n=>(n.skillTypes.includes("Attack")||n.skillTypes.includes("Spell"))&&n.critChance>=10&&n.speed>0&&n.critChance/100*n.speed*4>=1);return t.length===0?null:{status:"enabled",value:!0,source:`Critical strikes from ${t.join(", ")}`}}},{key:"conditionHaveEnergyShield",class:1,evaluate(e){let t=e.maxima.EnergyShield;if(t<=0||Yt(e,"Eldritch Battery"))return null;let n=Math.max(0,e.maxima.Life??0),o=t/(n+t);if(o<.25){let s=o*100,i=Math.round(s);return{status:"review",source:`Energy Shield is ${i<25?String(i):(Math.round(s*10)/10<25?Math.round(s*10)/10:Math.floor(s*10)/10).toFixed(1)} % of Life + Energy Shield (under 25 %)`}}return{status:"enabled",value:!0,source:"Energy Shield"}}},{key:"conditionUsedWarcryRecently",class:1,evaluate(e){let t=Ne(e.skills,n=>n.skillTypes.includes("Warcry"));return t.length===0?null:{status:"enabled",value:!0,source:`Used a Warcry Recently (${t.join(", ")})`}}},{key:"flameWallAddedDamage",class:1,evaluate(e){if(!mo(e,"Flame Wall")||!e.mainSkill.skillTypes.includes("Projectile"))return null;let t=e.mainSkill.name.trim();return{status:"enabled",value:!0,source:t.length>0?`Flame Wall with a Projectile main skill (${t})`:"Flame Wall with a Projectile main skill"}}},{key:"buffLifetap",class:1,evaluate(e){let t=Nn(e.skills,n=>bl.includes(n));return t.length===0?null:{status:"enabled",value:!0,source:`Lifetap from ${t.join(", ")} support`}}},{key:"conditionEnemyIntimidated",class:1,evaluate(e){return Sl(e)}},{key:"bannerPlanted",class:1,evaluate(e){let t=Ne(e.skills,n=>bo.includes(n.name));return t.length===0?null:{status:"enabled",value:!0,source:`Planted Banner (${t.join(", ")})`}}},{key:"bannerValour",class:1,evaluate(e){let t=Ne(e.skills,o=>bo.includes(o.name)),n=e.maxima.MaximumValour??0;return t.length===0||n<=0?null:{status:"enabled",value:n,source:`Maximum Valour from ${t.join(", ")}`}}}];function xl(e){if(e instanceof Error&&e.message.length>0)return e.message;let t=String(e);return t.length>0?t:"Rule evaluation failed"}function Co(e,t){for(let n of vo)e[n]=!0;for(let n of wo){if(!Object.hasOwn(t,n))continue;let o=t[n];o!==void 0&&(e[n]=o)}}function Rl(e,t,n,o,s,i){let l;try{l=e.evaluate(t,n,o)}catch(u){i.push({key:e.key,class:e.class,status:"not evaluated",source:xl(u)});return}if(!l)return;if((l.class??e.class)===1&&l.status==="enabled"){s[e.key]=l.value,i.push({key:e.key,class:1,status:"enabled",source:l.source});return}i.push({key:e.key,class:3,status:"review",source:l.source})}var Cl={DisableEHPGainOnBlock:!0};function Ao(e){return{...He[e],...Cl}}function Po(e){let t={};for(let n of Object.keys(e).sort(ge)){let o=e[n];o!==void 0&&(t[n]=o)}return t}function Wn(e,t){let n=Ao(e);return Co(n,t),Po(n)}var Al=new Set(["multiplierCombo","flameWallAddedDamage"]);function _o(e){let t=0;for(let n of e.skills)n.comboStacksMax>t&&(t=n.comboStacksMax);return t}function Pl(e,t){let n=t.gem;if(typeof n!="string")return;let o=n.trim();if(t.skill!==void 0){let i=e.skills.find(l=>l.group===t.group&&l.skill===t.skill&&l.name.trim()===o);if(i!==void 0)return i}let s;for(let i of e.skills)i.group!==t.group||i.name.trim()!==o||(s===void 0||i.comboStacksMax>s.comboStacksMax)&&(s=i);return s}function _l(e,t){let n=Pl(e,t);if(n===void 0)return;let o=n.comboStacksMax;return{...e,mainSkill:{name:n.name,skillTypes:n.skillTypes},maxima:{...e.maxima,ComboStacksMax:o>0?o:_o(e)}}}function El(e,t,n){let o=`aligned main skill ${String(n.gem).trim()} (group ${n.group}) not found among the guide's skills`;return e==="multiplierCombo"?t.skills.some(i=>i.skillTypes.includes("ComboStacking"))||_o(t)>0?{status:"review",source:`Combo stacking: ${o}`}:null:t.skills.some(s=>s.name==="Flame Wall")?{status:"review",source:`Flame Wall: ${o}`}:null}function Ml(e,t){let n=t.alignedMain;if(n===void 0)return{ruleSignals:e,rules:Jt};let o=_l(e,n);if(o!==void 0)return{ruleSignals:o,rules:Jt};let s=Jt.map(i=>Al.has(i.key)?{...i,evaluate:l=>El(i.key,l,n)}:i);return{ruleSignals:e,rules:s}}function Kn(e,t,n){let o=Ao(t),s=[];Co(o,n.input);let{ruleSignals:i,rules:l}=Ml(e,n);for(let c of l)Rl(c,i,t,n,o,s);for(let c of n.customMods)s.push({key:"customMods",class:3,status:"review",source:`Custom modifier: ${c}`});return{values:Po(o),rows:s}}R();Ae();Ae();R();function Zt(){return{root:"/runtime",pob2:"/pob2",luajit:"",lua:"/app/lua"}}var Tl=/\bvar\s*=\s*"([^"]+)"/,Fl=/\bifSkill\s*=\s*"([^"]+)"/,Bl=/\bifSkill\s*=\s*\{([^}]*)\}/,Dl=/"([^"]+)"/g,Io=new Map;function Nl(e){if(e.startsWith("--"))return null;let t=Tl.exec(e)?.[1];if(!t)return null;let n=Fl.exec(e)?.[1];if(n)return[t,[n]];let o=Bl.exec(e)?.[1];if(o===void 0)return null;let s=Array.from(o.matchAll(Dl),i=>i[1]).filter(i=>!!i);return s.length>0?[t,s]:null}function Ll(e){let t=new Map;for(let n of e.split(/\r?\n/)){let o=Nl(n.trim());o&&t.set(o[0],o[1])}return t}function To(){let e=Ce(Zt().pob2,"src","Modules","ConfigOptions.lua"),t=Io.get(e);return t||(t=Ll(Le(e,"utf8")),Io.set(e,t)),new Map(Array.from(t.entries(),([n,o])=>[n,[...o]]))}R();R();R();R();var ke=class extends Error{},Ul=e=>e.replaceAll("&quot;",'"').replaceAll("&apos;","'").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"),Fo=e=>e>=65&&e<=90||e>=97&&e<=122||e>=48&&e<=57||e===95||e===58||e===45,Gl=e=>e>=65&&e<=90||e>=97&&e<=122||e>=48&&e<=57||e===95,Bo=e=>e===32||e===9||e===10||e===13||e===12||e===11;function en(e,t,n){let o=e.length;for(;t<o&&n(e.charCodeAt(t));)t++;return t}function Ol(e){let t={},n=e.length,o=0;for(;o<n;){o=en(e,o,h=>!Fo(h));let s=o;if(o=en(e,o,Fo),o===s)break;let i=o;if(o=en(e,o,Bo),o>=n||e.charCodeAt(o)!==61)continue;o=en(e,o+1,Bo);let l=e.charCodeAt(o);if(l!==34&&l!==39)continue;let c=o+1,u=e.indexOf(l===34?'"':"'",c);if(u===-1){o=c;continue}let g=e.slice(s,i);Object.hasOwn(t,g)||(t[g]=Ul(e.slice(c,u))),o=u+1}return t}function Wl(e,t){let n=e.length;if(e.startsWith("<!--",t)){let o=e.indexOf("-->",t+4);return o===-1?n:o+3}if(e.startsWith("<![CDATA[",t)){let o=e.indexOf("]]>",t+9);return o===-1?n:o+3}if(e.startsWith("<Notes",t)&&(t+6>=n||!Gl(e.charCodeAt(t+6)))){let o=e.indexOf(">",t+6);if(o===-1)return n;if(o>t+6&&e.charCodeAt(o-1)===47)return o+1;let s=e.indexOf("</Notes>",o+1);return s===-1?n:s+8}return-1}function Ve(e){let t=e.length,n=[],o=0,s=0;for(;s<t;){let i=e.indexOf("<",s);if(i===-1)break;let l=Wl(e,i);l!==-1?(i>o&&n.push(e.slice(o,i)),n.push(" ".repeat(l-i)),o=l,s=l):s=i+1}return o===0?e:(o<t&&n.push(e.slice(o)),n.join(""))}function Do(e,t){return tt(Ve(e),t)}function tt(e,t){let n=new RegExp(String.raw`<${t}(?=[\s/>])[^<>]*>`,"g");return[...e.matchAll(n)].map(o=>Ol(o[0]))}function tn(e,t){let n=tt(e,t)[0];if(!n)throw new ke(`PoB XML has no <${t}> element.`);return n}var nn=e=>e.map((t,n)=>({id:t.id??String(n+1),title:t.title??""}));function Pe(e){let t=Ve(e),n=tn(t,"Build"),o=tn(t,"Tree"),s=tn(t,"Skills"),i=tn(t,"Items"),l=tt(t,"Config")[0]??{},c=tt(t,"Spec"),u=nn(c).map((w,S)=>({...w,treeVersion:c[S]?.treeVersion??""})),g=nn(tt(t,"SkillSet")),h=nn(tt(t,"ItemSet")),y=nn(tt(t,"ConfigSet"));if(u.length===0)throw new ke("PoB XML has no passive tree <Spec>.");return{level:Number(n.level??1),className:n.className??"",ascendClassName:n.ascendClassName??"None",targetVersion:n.targetVersion??"",mainSocketGroup:Number(n.mainSocketGroup??1),specs:u,skillSets:g,itemSets:h,configSets:y,active:{specId:o.activeSpec??"1",skillSetId:s.activeSkillSet??g[0]?.id??"1",itemSetId:i.activeItemSet??h[0]?.id??"1",configSetId:l.activeConfigSet??y[0]?.id??"1"}}}function No(e,t={}){let n=(o,s,i,l)=>{let c=o??s;if(!i.some(u=>u.id===c)){let u=i.map(g=>`${g.id} "${g.title}"`).join(", ");throw new ke(`No ${l} with id ${c}. Available: ${u}`)}return c};return{specId:n(t.specId,e.active.specId,e.specs,"passive tree"),skillSetId:n(t.skillSetId,e.active.skillSetId,e.skillSets,"skill set"),itemSetId:n(t.itemSetId,e.active.itemSetId,e.itemSets,"item set"),configSetId:n(t.configSetId,e.active.configSetId,e.configSets,"config set")}}R();var Kl=["Unique ID:","League:","Item Level:"];function Et(e){let t=e.split(`
`).map(o=>o.trim()).filter(o=>o.length>0&&!Kl.some(s=>o.startsWith(s))),n=t.indexOf("Rarity: RARE");return n!==-1&&n+1<t.length&&t.splice(n+1,1),t.join(`
`)}function Uo(e,t){return e===null||t===null?e===t:Et(e.text)===Et(t.text)}function Go(e,t){return e!==null&&t!==null&&e.name===t.name}function Lo(e,t){return t==="swapped"?Ue[e]??e:e}function jl(e,t,n){let o=new Map,s=[],i=new Set;for(let u of t.slots){o.set(u.slot,u.item);let g=Lo(u.slot,n);i.has(g)||(i.add(g),s.push(g))}let l=new Map;for(let u of e.slots)l.set(u.slot,u.item),i.has(u.slot)||(i.add(u.slot),s.push(u.slot));let c=[];for(let u of s){let g=Lo(u,n),h=o.get(g)??null,y=l.get(u)??null;Uo(h,y)||c.push({kind:"item",slot:u,...g!==u?{userSlot:g}:{},user:h,guide:y,sameName:Go(h,y)})}return c}function zl(e,t){let n=new Map(t.jewels.map(l=>[l.nodeId,l.item])),o=new Map(e.jewels.map(l=>[l.nodeId,l.item])),s=[...new Set([...n.keys(),...o.keys()])].sort((l,c)=>l-c),i=[];for(let l of s){let c=n.get(l)??null,u=o.get(l)??null;Uo(c,u)||i.push({kind:"jewel",nodeId:l,user:c,guide:u,sameName:Go(c,u)})}return i}function Oo(e,t,n="identity"){return[...jl(e,t,n),...zl(e,t)]}R();function Wo(e){return{level:e.level,corruptLevel:e.corruptLevel,effectiveLevel:Math.max(e.level+e.corruptLevel,1),quality:e.quality}}function Mt(e){return e.skillId??e.name}function _e(e){let t=new Map;return e.map((n,o)=>{let s=n.gems.find(h=>!h.support&&h.enabled),i=s?Mt(s):null,l=s?s.name:"",c=(t.get(i)??0)+1;t.set(i,c);let u=new Set(n.gems.map(Mt)),g=n.source!==null;return{index:o,key:i,name:l,occurrence:c,granted:g,gemKeys:u,group:n}})}function ql(e,t){let n=0;for(let o of e)t.has(o)&&(n+=1);return n}function qn(e,t){let n=new Map;for(let o of e){let s=t(o),i=n.get(s);i?i.push(o):n.set(s,[o])}return n}function Hl(e,t,n,o,s){let i=[];for(let l of e)for(let c of t)i.push({guideIndex:l.index,userIndex:c.index,overlap:ql(l.gemKeys,c.gemKeys)});i.sort((l,c)=>c.overlap-l.overlap||l.guideIndex-c.guideIndex||l.userIndex-c.userIndex);for(let l of i){if(s.has(l.guideIndex)||o.has(l.userIndex))continue;let c=n[l.guideIndex];c&&(s.add(l.guideIndex),o.set(l.userIndex,c))}}function nt(e,t){let n=c=>JSON.stringify([c.granted,c.key]),o=qn(e,n),s=qn(t,n),i=new Map,l=new Set;for(let[c,u]of o){let g=s.get(c);g&&Hl(u,g,e,i,l)}return{guideForUser:i,pairedGuideIndices:l}}function Vl(e,t,n,o,s,i,l,c){s.enabled!==i.enabled&&l.push({kind:"support",op:"toggle",groupKey:e,groupOccurrence:t,gemKey:n,name:i.name,occurrence:o,guide:s,user:i});let u=Wo(s),g=Wo(i);if(u.effectiveLevel!==g.effectiveLevel||u.quality!==g.quality){let h=[];u.effectiveLevel!==g.effectiveLevel&&(u.level!==g.level&&h.push("level"),u.corruptLevel!==g.corruptLevel&&h.push("corruption")),u.quality!==g.quality&&h.push("quality"),c.push({kind:"gem-level",groupKey:e,groupOccurrence:t,gemKey:n,name:i.name,occurrence:o,causes:h,guide:u,user:g})}}function Yl(e,t,n,o){let s=t.key,i=t.occurrence,l=t.granted?1:0,c=e.group.gems.slice(l),u=t.group.gems.slice(l),g=qn(c,Mt),h=new Map;for(let w of u){let S=Mt(w),A=(h.get(S)??0)+1;h.set(S,A);let _=g.get(S)?.[A-1];if(!_){n.push({kind:"support",op:"remove",groupKey:s,groupOccurrence:i,gemKey:S,name:w.name,occurrence:A,guide:null,user:w});continue}Vl(s,i,S,A,_,w,n,o)}let y=new Map;for(let w of c){let S=Mt(w),A=(y.get(S)??0)+1;y.set(S,A),A>(h.get(S)??0)&&n.push({kind:"support",op:"add",groupKey:s,groupOccurrence:i,gemKey:S,name:w.name,occurrence:A,guide:w,user:null})}}function Ko(e,t){let n=_e(e.groups),o=_e(t.groups),{guideForUser:s,pairedGuideIndices:i}=nt(n,o),l=[],c=[],u=[];for(let g of o){let h=s.get(g.index);if(!h){if(g.granted)continue;l.push({kind:"skill-group",op:"remove",key:g.key,name:g.name,occurrence:g.occurrence,guide:null,user:g.group});continue}h.group.enabled!==g.group.enabled&&l.push({kind:"skill-group",op:"toggle",key:g.key,name:g.name,occurrence:g.occurrence,guide:h.group,user:g.group}),Yl(h,g,c,u)}for(let g of n)i.has(g.index)||g.granted||l.push({kind:"skill-group",op:"add",key:g.key,name:g.name,occurrence:g.occurrence,guide:g.group,user:null});return[...l,...c,...u]}var Ue={"Weapon 1":"Weapon 1 Swap","Weapon 2":"Weapon 2 Swap","Weapon 1 Swap":"Weapon 1","Weapon 2 Swap":"Weapon 2"};function Hn(e){let t=Ve(e),n=/<Items(?:\s[^<>]*)?>/.exec(t)?.[0]??"";return/\suseSecondWeaponSet\s*=\s*(["'])true\1/.test(n)?2:1}function Ho(e){return e===2?["Weapon 1 Swap","Weapon 2 Swap"]:["Weapon 1","Weapon 2"]}function Vo(e,t){return t==="identity"||e===0?e:e===1?2:1}function Yo(e,t){return t==="swapped"?{set1:e.set2,set2:e.set1}:{set1:e.set1,set2:e.set2}}var Jl=["Weapon 1","Weapon 2","Weapon 1 Swap","Weapon 2 Swap"];function jo(e){return e===1||e===2?e:0}function Jo(e,t){return e.set1===t.set1&&e.set2===t.set2}function rn(e){return{set1:e.set1,set2:e.set2}}function Qo(e,t){let n=new Map;for(let s of e.tree.nodes)s.ascendancy===null&&n.set(s.id,jo(s.allocMode));let o=[];for(let s of t.tree.nodes){let i=s.ascendancy===null?n.get(s.id):void 0;i!==void 0&&o.push({user:s,guide:i,userMode:jo(s.allocMode)})}return o.sort((s,i)=>s.user.id-i.user.id)}function Xo(e,t){let n=_e(t.skills.groups),{guideForUser:o}=nt(_e(e.skills.groups),n),s=[];for(let i of n){let l=o.get(i.index);l&&s.push({guide:l,user:i})}return s}function zo(e,t){return e.items.slots.find(n=>n.slot===t)?.item??null}function Ql(e,t){return e===null||t===null?e===t:Et(e.text)===Et(t.text)}function qo(e,t,n,o,s){let i=0;for(let l of n)l.guide!==Vo(l.userMode,s)&&(i+=1);for(let l of o){let c=rn(l.guide.group),u=Yo(rn(l.user.group),s);Jo(c,u)||(i+=1)}for(let l of Jl){let c=s==="swapped"?Ue[l]??l:l;Ql(zo(e,l),zo(t,c))||(i+=1)}return i}function on(e,t){let n=Qo(e,t),o=Xo(e,t),s=qo(e,t,n,o,"identity");return qo(e,t,n,o,"swapped")<s?"swapped":"identity"}function Zo(e,t,n){let o=[];for(let i of Qo(e,t)){let l=Vo(i.userMode,n);i.guide!==l&&o.push({kind:"weapon-set-node",nodeId:i.user.id,name:i.user.name,guide:i.guide,user:l})}let s=[];for(let i of Xo(e,t)){let l=rn(i.guide.group),c=Yo(rn(i.user.group),n);Jo(l,c)||s.push({kind:"weapon-set-group",key:i.user.key,name:i.user.name,occurrence:i.user.occurrence,guide:l,user:c})}return[...o,...s]}var Xl=/^\{enchant\}Allocates (.+)$/,es=/^Implicits:\s*(\d+)$/,rt=e=>e.trim().toLowerCase();function Vn(e){let t=Xl.exec(e.trim())?.[1]?.trim();return t||null}function yt(e){let t=[];for(let n of e.split(`
`)){let o=Vn(n);o!==null&&t.push(o)}return t}function ts(e,t){let n=[...new Set(e.map(rt))].sort(),o=[...new Set(t.map(rt))].sort();return n.length===o.length&&n.every((s,i)=>s===o[i])}function Yn(e,t){let n=e.split(`
`),o=n.findIndex(w=>es.test(w.trim())),s=n.filter(w=>Vn(w)!==null).length,i=t.slice(s);if(i.length>0&&o===-1)return null;let l=w=>w.endsWith("\r")?"\r":"",c=[],u=0,g=-1;n.forEach((w,S)=>{if(Vn(w)!==null){let A=t[u];u+=1,A!==void 0&&c.push(`{enchant}Allocates ${A}${l(w)}`);return}if(c.push(w),S===o){g=c.length-1;for(let A of i)c.push(`{enchant}Allocates ${A}${l(w)}`)}});let h=t.length-s,y=c[g];if(h!==0&&y!==void 0){let w=Number(es.exec(y.trim())?.[1]??"0");c[g]=`Implicits: ${Math.max(0,w+h)}${l(y)}`}return c.join(`
`)}function ns(e,t,n){let o=new Set(t.map(rt)),s=[...e],i=s.findIndex(l=>!o.has(rt(l)));return i===-1?s.push(n):s[i]=n,s}var Zl=(e,t)=>t==="swapped"?Ue[e]??e:e,ed=e=>e.endsWith(" Swap");function td(e,t){let n=new Set,o=new Set;for(let i of t.nodes)i.allocMode!==0&&i.allocMode!==1||(o.add(i.id),n.add(rt(i.name)));let s=i=>{for(let l of yt(i))n.add(rt(l))};for(let i of e.slots)i.item&&!ed(i.slot)&&s(i.item.text);for(let i of e.jewels)(i.nodeId>=65536||o.has(i.nodeId))&&s(i.item.text);return n}function rs(e,t,n,o="identity"){let s=td(t,n),i=new Map(t.slots.map(c=>[c.slot,c.item])),l=[];for(let c of e.slots){if(!c.item)continue;let u=yt(c.item.text),g=Zl(c.slot,o),h=new Set;for(let y of u){let w=rt(y);s.has(w)||h.has(w)||(h.add(w),l.push({kind:"anoint",slot:c.slot,...g!==c.slot?{userSlot:g}:{},notable:y,user:i.get(g)??null,guideAnoints:u}))}}return l}R();function nd(e,t){return e<t?-1:e>t?1:0}function os(e,t){let n=new Map(e.options.map(g=>[g.key,g])),o=new Map(t.options.map(g=>[g.key,g])),s=[...new Set([...n.keys(),...o.keys()])].sort(nd),i=[];for(let g of s){let h=n.get(g),y=o.get(g),w=h?h.value:null,S=y?y.value:null;if(w===S)continue;let A=h??y;A&&i.push({kind:"config",key:g,type:A.type,guide:w,user:S,default:A.default})}let l=e.customMods,c=t.customMods;return(l.length!==c.length||l.some((g,h)=>g.title!==c[h]?.title||g.text!==c[h]?.text))&&i.push({kind:"custom-mods",guide:l,user:c}),i}R();function Qn(e){let t=0,n=0,o=0,s=0;for(let i of e.nodes)if(!(i.type==="ClassStart"||i.type==="AscendClassStart")){if(i.ascendancy!==null){n+=1;continue}t+=1,i.allocMode===1?o+=1:i.allocMode===2&&(s+=1)}return{passivePoints:t-Math.min(o,s),ascendancyPoints:n,weaponSet1Points:o,weaponSet2Points:s}}var Ge=(e,t)=>e-t,Xn=e=>e.ascendancy===null&&e.type!=="AscendClassStart",as=e=>Xn(e)&&(e.type==="Notable"||e.type==="Keystone");function ls(e,t){let n=new Map;for(let s of t)n.set(s,new Set);for(let s of e){let i=n.get(s.id);if(i)for(let l of s.linked)l!==s.id&&t.has(l)&&(i.add(l),n.get(l)?.add(s.id))}let o=new Map;for(let[s,i]of n)o.set(s,[...i].sort(Ge));return o}function ds(e,t){let n=new Set,o=[];for(let s of[...e].sort(Ge)){if(n.has(s))continue;let i=[...Jn([s],e,t)].sort(Ge);for(let l of i)n.add(l);o.push(i)}return o}function rd(e,t){let n=new Map,o=[];for(let s of e)n.has(s)||(n.set(s,null),o.push(s));for(;o.length>0;){let s=[];for(let i of o)for(let l of t.get(i)??[])n.has(l)||(n.set(l,i),s.push(l));o=s}return n}function od(e,t){let n=[],o=e;for(;o!=null;)n.push(o),o=t.get(o);return n.reverse(),n}function sd(e,t){let n=new Map;for(let o of e){let s=t.get(o)??[];n.set(o,s.filter(i=>e.has(i)).length)}return n}function ss(e,t,n){let o=new Set(e),s=sd(o,t),i=[...o].filter(c=>n.has(c)&&(s.get(c)??0)<=1),l=new Set;for(let c=0;c<i.length;c++){let u=i[c];if(o.has(u)){o.delete(u),l.add(u);for(let g of t.get(u)??[]){if(!o.has(g))continue;let h=(s.get(g)??0)-1;s.set(g,h),n.has(g)&&h<=1&&i.push(g)}}}return l}function Jn(e,t,n){let o=new Set,s=[];for(let i of e)t.has(i)&&!o.has(i)&&(o.add(i),s.push(i));for(let i=0;i<s.length;i++){let l=s[i];for(let c of n.get(l)??[])t.has(c)&&!o.has(c)&&(o.add(c),s.push(c))}return o}function id(e,t,n,o){let s=new Set,i=[],l=[];for(let c of e.values())!Xn(c)||t.has(c.id)||(s.add(c.id),as(c)&&i.push(c.id),(o.has(c.id)||c.linked.some(u=>n.has(u)))&&l.push(c.id));return i.sort(Ge),l.sort(Ge),{ids:s,targets:i,starts:l}}function ad(e,t,n,o){let{ids:s,targets:i,starts:l}=id(e,t,n,o),c=ls(e.values(),s),u=rd(l,c),g=[],h=new Set,y=new Map;for(let A of i){if(!u.has(A))continue;let _=od(A,u);for(let N of _)h.add(N),y.set(N,(y.get(N)??0)+1);g.push({kind:"tree",op:"add",target:A,name:e.get(A)?.name??"",nodes:_,shared:[],orphans:[]})}for(let A of g)A.shared=A.nodes.slice(0,-1).filter(_=>(y.get(_)??0)>1).sort(Ge);let w=new Set([...s].filter(A=>!h.has(A))),S=ds(w,c).map(A=>({kind:"tree",op:"add",target:null,name:"",nodes:A,shared:[],orphans:[]}));return[...g,...S]}function ld(e,t,n,o){let s=ls(t.values(),n),i=new Set,l=[],c=new Set;for(let _ of n){if(e.has(_))continue;i.add(_);let N=t.get(_);as(N)?l.push(_):N.type!=="ClassStart"&&c.add(_)}l.sort(Ge);let u=Jn(o,n,s),g=_=>{let N=new Set(_),L=new Set([...n].filter(E=>!N.has(E))),K=Jn(o,L,s);return[...u].filter(E=>!N.has(E)&&!K.has(E)).sort(Ge)},h=ss(n,s,c),y=[],w=new Set;for(let _ of l){let N=new Set(n);N.delete(_);let K=[...ss(N,s,c)].filter(V=>!h.has(V)).sort(Ge),E=[_,...K];for(let V of E)w.add(V);y.push({kind:"tree",op:"remove",target:_,name:t.get(_)?.name??"",nodes:E,shared:[],orphans:g(E)})}let S=new Set([...i].filter(_=>!w.has(_))),A=ds(S,s).map(_=>({kind:"tree",op:"remove",target:null,name:"",nodes:_,shared:[],orphans:g(_)}));return[...y,...A]}function is(e,t,n){return[...e.values()].filter(o=>o.ascendancy!==null&&o.type!=="AscendClassStart"&&!t.has(o.id)).sort((o,s)=>o.id-s.id).map(o=>({kind:"ascendancy",op:n,nodeId:o.id,name:o.name}))}function dd(e,t){return[...t.values()].filter(n=>{let o=e.get(n.id);return o!==void 0&&n.attribute!==o.attribute}).sort((n,o)=>n.id-o.id).map(n=>({kind:"attribute",nodeId:n.id,name:n.name,user:n.attribute,guide:e.get(n.id).attribute}))}function cs(e,t){let n=new Map(e.nodes.map(c=>[c.id,c])),o=new Map(t.nodes.map(c=>[c.id,c])),s=new Set,i=new Set,l=[];for(let c of o.values())if(Xn(c)){s.add(c.id);for(let u of c.linked)i.add(u);c.type==="ClassStart"&&l.push(c.id)}return l.sort(Ge),[...ad(n,o,s,i),...ld(n,o,s,l),...is(n,o,"add"),...is(o,n,"remove"),...dd(n,o)]}function Zn(e,t){return e.call("facts",{buildId:t})}function us(e,t){return cd(e,t).units}function cd(e,t){let n=on(e,t);return{weaponSetMapping:n,units:[...cs(e.tree,t.tree),...Oo(e.items,t.items,n),...rs(e.items,t.items,t.tree,n),...Ko(e.skills,t.skills),...os(e.config,t.config),...Zo(e,t,n)]}}R();function ps(...e){let t=new Map,n=new Map,o=(u,g)=>{let h=n.get(u)??new Set;h.add(g),n.set(u,h)};for(let u of e)for(let g of u){let h=t.get(g.id);(!h||h.name.trim()===""&&g.name.trim()!=="")&&t.set(g.id,g);for(let y of g.linked)y!==g.id&&(o(g.id,y),o(y,g.id))}let s=u=>{let g=t.get(u);return!g||g.ascendancy!==null||g.type!=="Notable"&&g.type!=="Keystone"?"":g.name.trim()},i=(u,g)=>{let h=new Set;for(let w of u)for(let S of n.get(w)??[])g.has(S)||h.add(S);let y=[...h].sort((w,S)=>w-S);for(let w of y)g.add(w);return y},l=u=>{let g=new Set([u]),h=[u];for(let y=1;y<=8&&h.length>0;y++){h=i(h,g);let w=h.find(S=>s(S)!=="");if(w!==void 0)return s(w)}return null},c=u=>{let g=t.get(u);return g?.type==="Normal"&&g.ascendancy===null};return(u,g)=>{let h=(g??t.get(u)?.name??"").trim(),y=h===""||c(u)?l(u):null;return h===""?y===null?`small passive (node ${u})`:`small passive near ${y}`:y===null?h:`${h} (near ${y})`}}R();R();Ae();Ae();Ae();Ae();var $t=e=>e===""?"unknown":e,ud=["0_1","0_2","0_3","0_4","0_5"],pd=/\btreeVersionList\s*=\s*\{([^}]*)\}/,fd=/"([^"]+)"/g,fs=new Map,bt;function sn(){if(bt!==void 0)return bt;try{let e=ht(new URL("../pins.json",self.location.href)),t=JSON.parse(Le(e,"utf8"));if(typeof t.pob2?.commit=="string"&&t.pob2.commit.length>0)return bt=t.pob2.commit,bt}catch{}return bt="601768b",bt}function gd(e){let t=pd.exec(e)?.[1];return t===void 0?[]:Array.from(t.matchAll(fd),n=>n[1]).filter(n=>!!n)}function md(e,t){return gt(t)?e.filter(n=>{try{return Qt(Ce(t,n)).isDirectory()}catch{return!1}}):[...e]}function hd(e=Zt().pob2){let t=Ce(e,"src","GameVersions.lua"),n=Ce(e,"src","TreeData"),o=fs.get(e);if(o)return o;try{let s=gd(Le(t,"utf8"));if(s.length>0){let i=md(s,n);return fs.set(e,i),i}}catch{}return ud}var It=class extends Error{version;supported;constructor(t,n,o){super(o),this.name="UnsupportedTreeVersionError",this.version=t,this.supported=n}},yd=/^(\d+)_(\d+)$/;function bd(e){return`This build is from a newer game version than this release supports. Support needs a later release of this tool that pins a Path of Building 2 version with that game version's data; until then you can compare builds from ${e[0]===0?`Early Access 0.${e[1]}`:`game version ${e[0]}.${e[1]}`} or earlier.`}function gs(e){let t=yd.exec(e);return t?[Number(t[1]),Number(t[2])]:null}function vd(e,t){let n=gs(e);if(!n)return null;let o=null;for(let s of t){let i=gs(s);i&&(o===null||i[0]>o[0]||i[0]===o[0]&&i[1]>o[1])&&(o=i)}return o&&(n[0]>o[0]||n[0]===o[0]&&n[1]>o[1])?o:null}function wd(e){return e.length===0?"none":e.length===1?e[0]:`${e[0]}..${e[e.length-1]}`}var kd=/<Spec(?=[\s/>])[^<>]*>/g,Sd=/(?<=\s)treeVersion\s*=\s*(?:"([^"]*)"|'([^']*)')/;function xd(e){let t=[];for(let n of e.matchAll(kd)){let o=Sd.exec(n[0]),s=o?.[1]??o?.[2]??"";s!==""&&t.push(s)}return t}function hs(e,t){let n=t?.supported??hd(),o=new Set(n),s=t?.pob2Commit??sn(),i=t?.label??"Build";for(let l of e)if(l!==""&&!o.has(l)){let c=$t(l),u=`${i} uses passive tree ${c}, which is not included in this build (PoB2 ${s}; supported: ${wd(n)}).`,g=vd(l,n),h=g?`${u} ${bd(g)}`:u;throw new It(l,n,h)}}function Tt(e,t){let n=typeof e=="string"?Pe(e):e;hs(n.specs.map(o=>o.treeVersion),t)}function ys(e,t){hs(xd(e),t)}function ms(e,t){let{specId:n}=No(e,t);return e.specs.find(s=>s.id===n)?.treeVersion??""}function bs(e,t,n){let o=ms(e,n?.guide),s=ms(t,n?.user),i={guide:o,user:s,same:o===s},l={guide:e.targetVersion,user:t.targetVersion,same:e.targetVersion===t.targetVersion},c=[];return i.same||c.push(`Passive tree version differs: guide ${$t(i.guide)}, yours ${$t(i.user)}`),l.same||c.push(`Target game version differs: guide ${$t(l.guide)}, yours ${$t(l.user)}`),{tree:i,target:l,ok:i.same&&l.same,warnings:c}}function vs(){return{version:"0.1.0-beta.8",pob2Commit:sn()}}function Ft(e){return`poe2-guide-check ${e.version} \xB7 PoB2 ${e.pob2Commit}`}var an=["tree","skills","items","config"],ln={tree:{label:"passive tree",tag:"Tree",attr:"activeSpec"},skills:{label:"skill set",tag:"Skills",attr:"activeSkillSet"},items:{label:"item set",tag:"Items",attr:"activeItemSet"},config:{label:"config set",tag:"Config",attr:"activeConfigSet"}};function er(e){let t=n=>({id:n.id,title:n.title});return{tree:e.specs.map(t),skills:e.skillSets.map(t),items:e.itemSets.map(t),config:e.configSets.map(t)}}function dn(e){return e!==void 0&&an.some(t=>e[t]!==void 0)}var Rd=e=>e.length>0?e.map(t=>`${t.id} "${t.title}"`).join(", "):"(none)";function Cd(e,t,n){let{label:o}=ln[e],s=t.trim(),i=`Available ${o}s: ${Rd(n)}`;if(s!==""){let l=n.filter(g=>g.id===s);if(l.length===1)return l[0].id;let c=s.toLowerCase(),u=l.length===0?n.filter(g=>g.title.trim().toLowerCase()===c):l;if(u.length===1)return u[0].id;if(u.length>1)throw new ke(`Guide ${o} "${t}" is ambiguous: ${u.length} ${o}s match. ${i}`)}throw new ke(`No guide ${o} matches "${t}". ${i}`)}var Ad=e=>e.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");function ws(e,t,n,o){let s=new RegExp(String.raw`<${t}(?=[\s/>])[^<>]*>`).exec(Ve(e));if(!s)throw new ke(`PoB XML has no <${t}> element.`);let i=e.slice(s.index,s.index+s[0].length),l=`${n}="${Ad(o)}"`,c=new RegExp(String.raw`(\s)${n}\s*=\s*(?:"[^"]*"|'[^']*')`,"g"),u=!1,g=i.replace(c,(y,w)=>u?"":(u=!0,`${w}${l}`)),h=u?g:`<${t} ${l}${i.slice(t.length+1)}`;return e.slice(0,s.index)+h+e.slice(s.index+i.length)}function Pd(e,t){return Do(e,"ItemSet").find((o,s)=>(o.id??String(s+1))===t)?.useSecondWeaponSet==="true"?"true":"false"}function tr(e,t){if(!dn(t))return e;let n=er(Pe(e)),o=[];for(let i of an){let l=t[i];l!==void 0&&o.push([i,Cd(i,l,n[i])])}let s=e;for(let[i,l]of o){let{tag:c,attr:u}=ln[i];s=ws(s,c,u,l),i==="items"&&(s=ws(s,"Items","useSecondWeaponSet",Pd(s,l)))}return s}function ks(e,t,n){return bs(Pe(tr(e,n)),Pe(t))}R();var _d="Kalandra's Touch",nr="slotset:Ring 1+Ring 2",Ed=new Set(["Ring 1","Ring 2"]),Cs=e=>e in Ue,As=e=>e.endsWith(" Swap"),vt=e=>Ed.has(e),J=e=>({measuredBy:"none",reason:"other",note:e}),ne=e=>({measuredBy:"none",reason:e});function Md(e,t){if(t.guide!==null){let o=e.find(s=>s.group===t.guide);if(o)return o.index+1}let n=e.find(o=>o.key===t.key&&o.occurrence===t.occurrence);return n?n.index+1:null}function $d(e,t){if(t.user!==null){let o=e.find(s=>s.group===t.user);if(o)return o.index+1}let n=e.find(o=>o.key===t.key&&o.occurrence===t.occurrence);return n?n.index+1:null}function Te(e,t){e.loopRequestIds.has(t.id)||(e.loopRequestIds.add(t.id),e.loopRequests.push(t))}function Bt(e,t){return t.ambiguousKeys.has(e)?J("ambiguous"):t.rowByKey.has(e)?t.claim([e]):null}function Id(e,t){if(e.op==="remove")return J("removal");let n=e.nodes.map(s=>`node:${s}`);if(n.some(s=>t.ambiguousKeys.has(s)))return J("ambiguous");let o=n.filter(s=>t.rowByKey.has(s));return o.length>0?t.claim(o):J("not evaluated")}function Td(e,t){return e.op==="remove"?J("removal"):Bt(`node:${e.nodeId}`,t)??J("not evaluated")}function Fd(e){e.claimed.add("slot:Ring 1"),e.claimed.add("slot:Ring 2"),Te(e,{id:nr,kind:"slotset",slots:["Ring 1","Ring 2"],guideTexts:[e.guideRingBySlot.get("Ring 1")?.text??null,e.guideRingBySlot.get("Ring 2")?.text??null]});let t=e.loopResultsById.get(nr);if(t){let n=["slot:Ring 1","slot:Ring 2"].filter(o=>e.rowByKey.has(o)&&!e.ambiguousKeys.has(o));return{measuredBy:"loop",dpsPct:t.dpsPct,ehpPct:t.ehpPct,setKey:nr,...n.length>0?{rowKeys:n}:{}}}return ne("same-name-item")}function Bd(e,t){if(!vt(e.slot)||e.guide===null)return!1;let n=e.slot==="Ring 1"?"Ring 2":"Ring 1",o=t.userRingBySlot.get(n)??null;return o!==null&&o.name===e.guide.name}function Dd(e,t){if(Bd(e,t))return ne("ambiguous-replacement");if(e.guide===null)return ne("same-name-item");let n=`slot:${e.slot}`;Te(t,{id:n,kind:"item",slot:e.slot,guideText:e.guide.text});let o=t.loopResultsById.get(n);return o?{measuredBy:"loop",dpsPct:o.dpsPct,ehpPct:o.ehpPct}:ne("same-name-item")}function Nd(e){if(e.guide===null)return null;let t=yt(e.guide.text),n=e.user?yt(e.user.text):[];return ts(t,n)?null:{text:Yn(e.guide.text,n),note:n.length===0?`without the guide's anoint ${t.join(", ")}`:`with your anoint ${n.join(", ")}`}}function Ps(e,t,n){if(!vt(e))return!1;if(n.hasKalandra||n.hasCrossSlotAmbiguousRing)return!0;if(t===null)return!1;let o=e==="Ring 1"?"Ring 2":"Ring 1";return n.userRingBySlot.get(o)?.name===t.name}function Ld(e,t,n){let o=`slot:${e.slot}`;if(n.claimed.add(o),t.text===null)return J("anoint edit: no Implicits line");Te(n,{id:o,kind:"item",slot:e.slot,guideText:t.text});let s=n.loopResultsById.get(o);if(!s)return J("not evaluated");let i=n.rowByKey.has(o)&&!n.ambiguousKeys.has(o)?[o]:[];return{measuredBy:"loop",dpsPct:s.dpsPct,ehpPct:s.ehpPct,note:t.note,...i.length>0?{rowKeys:i}:{}}}function Ud(e,t){if(t.weaponSetMapping==="swapped"&&Cs(e.slot)||As(e.slot))return ne("swap-slot");if(e.user===null)return J("no user item on this slot");let n=ns(yt(e.user.text),e.guideAnoints,e.notable),o=Yn(e.user.text,n);if(o===null)return J("anoint edit: no Implicits line");let s=`anoint:${e.slot}:${e.notable}`;Te(t,{id:s,kind:"item",slot:e.userSlot??e.slot,guideText:o});let i=t.loopResultsById.get(s);return i?{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct}:J("not evaluated")}function Ss(e){let t=e.gem||"(none)";return e.minion?`${t} (${e.minion})`:t}function Gd(e){let{mainSkillBefore:t,mainSkillAfter:n}=e;if(!t||!n)return null;let o=s=>s.minion||null;return t.gem===n.gem&&o(t)===o(n)?null:{before:Ss(t),after:Ss(n)}}function Od(e,t){Te(t,e.request);let n=t.loopResultsById.get(e.setKey);if(!n)return ne("swap-slot");let o=Gd(n);return{measuredBy:"loop",dpsPct:n.dpsPct,ehpPct:n.ehpPct,setKey:e.setKey,...e.inactive&&n.dpsPct===0&&n.ehpPct===0?{outsideMetric:!0}:{},...o?{mainSkillChange:o}:{}}}function Wd(e,t){if(t.swapSet?.guideSlots.includes(e.slot))return Od(t.swapSet,t);if(t.weaponSetMapping==="swapped"&&Cs(e.slot)||As(e.slot))return ne("swap-slot");if(t.hasKalandra&&vt(e.slot))return Fd(t);if(t.hasCrossSlotAmbiguousRing&&vt(e.slot))return t.claimed.add(`slot:${e.slot}`),ne("ambiguous-replacement");let n=Ps(e.slot,e.guide,t)?null:Nd(e);return n?Ld(e,n,t):e.sameName?Dd(e,t):Bt(`slot:${e.slot}`,t)??J(e.guide===null?"removal":"not evaluated")}function Kd(e,t){if(e.sameName)return ne("same-name-item");let n=t.jewelSetByNodeId.get(e.nodeId);if(n){let o=n.memberNodeIds.map(l=>`jewel:${l}`),s=t.claim(o);if(s.measuredBy==="none")return s;Te(t,n.request);let i=t.loopResultsById.get(n.id);if(i){let l=t.userAllocatedNodes!==null&&!t.userAllocatedNodes.has(n.parentNodeId);return{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct,setKey:n.id,...l&&i.dpsPct===0&&i.ehpPct===0?{outsideMetric:!0}:{}}}return J("not evaluated")}return Bt(`jewel:${e.nodeId}`,t)??J(e.guide===null?"removal":"not evaluated")}function jd(e,t){if(t.indexedUser.length===0)return J("removal");let n=$d(t.indexedUser,e),o=n!==null?t.indexedUser[n-1]?.group:e.user;if(n===null||!o?.enabled)return J("removal");if(t.userMainGroup!==void 0&&n===t.userMainGroup)return ne("main-group");let s=`group-disable:${n}`;Te(t,{id:s,kind:"group-disable",group:n});let i=t.loopResultsById.get(s);return i?{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct,...Es(n,i,t.userMainGroup)?{outsideMetric:!0}:{}}:J("removal")}function zd(e,t){if(e.op==="remove")return jd(e,t);if(e.op!=="add")return J("not evaluated");let n=Md(t.indexedGuide,e);return n===null?J("not evaluated"):Bt(`group:${n}`,t)??J("not evaluated")}function qd(e,t){let n=`config:${e}`;for(let s of t.ambiguousKeys)if(s===n||s.startsWith(`${n}#`))return J("ambiguous");let o=t.rows.filter(s=>s.key===n||s.key.startsWith(`${n}#`)).map(s=>s.key);return o.length>0?t.claim(o):J("not evaluated")}var cn=(e,t)=>`${e??""}\0${t}`,xs=e=>e.skillId??e.name;function _s(e,t,n,o){let s=o?1:0,i=0;for(let l=s;l<e.gems.length;l++){let c=e.gems[l];if(c&&xs(c)===t&&(i+=1,i===n))return{index:l+1,isGrantedGem:!1}}return o&&n===1&&e.gems[0]&&xs(e.gems[0])===t?{index:1,isGrantedGem:!0}:null}function Es(e,t,n){return n!==void 0&&e!==n&&t.dpsPct===0&&t.ehpPct===0}function Ye(e,t){let n=e.op==="add"?t.guideEntry:t.userEntry;return _s(n.group,e.gemKey,e.occurrence,n.granted)}function Ms(e,t){let n=e.op==="add"?e.guide:e.user;if(n!==null)return n.support===!0;let o=Ye(e,t);return o?(e.op==="add"?t.guideEntry:t.userEntry).group.gems[o.index-1]?.support===!0:!1}function Hd(e,t){let n=new Map;for(let o of e){if(o.kind!=="support"||o.op!=="add"&&o.op!=="remove")continue;let s=cn(o.groupKey,o.groupOccurrence),i=t.get(s);if(!i||Ye(o,i)?.isGrantedGem||!Ms(o,i))continue;let l=n.get(s);l||(l={adds:[],removes:[]},n.set(s,l)),o.op==="add"?l.adds.push(o):l.removes.push(o)}return n}function Vd(e,t){if(e.userGroups===void 0)return null;let n=_e(e.userGroups),{guideForUser:o}=nt(t,n),s=new Map;for(let c of n){let u=o.get(c.index);u&&s.set(cn(c.key,c.occurrence),{userEntry:c,guideEntry:u})}let i=new Map,l=new Map;for(let[c,{adds:u,removes:g}]of Hd(e.units,s))if(u.length===1&&g.length===1){let[h]=u,[y]=g;h&&y&&i.set(c,{add:h,remove:y})}else u.length>=1&&g.length>=1&&l.set(c,{adds:u,removes:g});return{pairedByGroup:s,swapByGroup:i,setSwapByGroup:l}}function un(e,t,n,o){return t?{measuredBy:"loop",dpsPct:t.dpsPct,ehpPct:t.ehpPct,...o,...Es(e,t,n)?{outsideMetric:!0}:{}}:ne("group-merged")}function rr(e,t){if(e.guideEntry.key===null)return[];let n=`group:${e.guideEntry.index+1}`;return!t.rowByKey.has(n)||t.ambiguousKeys.has(n)?[]:(t.claimed.add(n),[n])}function or(e,t,n){let o=`support:${e}:${t.name}`,s=t.occurrence>1?`${o}#${t.occurrence}`:o,i=n.rowByKey.has(s)?s:n.rowByKey.has(o)?o:null;return i?(n.claimed.add(i),[i]):[]}function Yd(e,t,n){let o=Ye(e.add,t),s=Ye(e.remove,t);if(!o||!s)return ne("group-merged");let i=t.userEntry.index+1,l=t.guideEntry.index+1,c=t.guideEntry.group.gems[o.index-1]??e.add.guide,u=t.userEntry.group.gems[s.index-1]??e.remove.user,g=or(l,e.add,n),h=`gem-swap:${i}:${e.remove.gemKey}#${e.remove.occurrence}->${e.add.gemKey}#${e.add.occurrence}`;Te(n,{id:h,kind:"gem",ops:[{kind:"gemReplace",group:i,index:s.index,userSkillId:u?.skillId??null,userNameSpec:u?.name??e.remove.name,guideGroup:l,guideGem:o.index,guideSkillId:c?.skillId??null,guideNameSpec:c?.name??e.add.name}]});let y=n.loopResultsById.get(h);return y&&g.push(...rr(t,n)),un(i,y,n.userMainGroup,{setKey:h,note:`swap ${e.remove.name} for ${e.add.name}`,...g.length>0?{rowKeys:g}:{}})}function Jd(e,t,n){let o=Ye(e,t);if(!o)return ne("group-merged");let s=t.userEntry.index+1,i=t.guideEntry.index+1,l=t.guideEntry.group.gems[o.index-1]??e.guide,c=or(i,e,n),u=`gem-add:${s}:${e.gemKey}#${e.occurrence}`;Te(n,{id:u,kind:"gem",ops:[{kind:"gemAdd",group:s,guideGroup:i,guideGem:o.index,guideSkillId:l?.skillId??null,guideNameSpec:l?.name??e.name}]});let g=n.loopResultsById.get(u);return g&&c.push(...rr(t,n)),un(s,g,n.userMainGroup,c.length>0?{rowKeys:c}:void 0)}function Qd(e,t){let n=[];for(let o of e){let s=Ye(o,t);if(!s)return null;let i=t.userEntry.group.gems[s.index-1]??o.user;n.push({index:s.index,userSkillId:i?.skillId??null,userNameSpec:i?.name??o.name})}return n}function Xd(e,t,n){let o=t.userEntry.index+1,s=t.guideEntry.index+1,i=Qd(e.removes,t);if(!i)return ne("group-merged");let l=[],c=[];for(let w of e.adds){let S=Ye(w,t);if(!S)return ne("group-merged");let A=t.guideEntry.group.gems[S.index-1]??w.guide;l.push({guideGroup:s,guideGem:S.index,guideSkillId:A?.skillId??null,guideNameSpec:A?.name??w.name}),c.push(...or(s,w,n))}let u=e.removes.map(w=>`${w.gemKey}#${w.occurrence}`).join("+"),g=e.adds.map(w=>`${w.gemKey}#${w.occurrence}`).join("+"),h=`gem-set-swap:${o}:${u}->${g}`;Te(n,{id:h,kind:"gem",ops:[{kind:"gemSupportSetSwap",group:o,removes:i,adds:l}]});let y=n.loopResultsById.get(h);return y&&c.push(...rr(t,n)),un(o,y,n.userMainGroup,{setKey:h,...c.length>0?{rowKeys:c}:{}})}function Zd(e,t){if(!t.gemCtx||e.op!=="add"&&e.op!=="remove")return ne("group-merged");let n=cn(e.groupKey,e.groupOccurrence),o=t.gemCtx.pairedByGroup.get(n);if(!o)return ne("group-merged");if(Ye(e,o)?.isGrantedGem)return ne("granted");if(!Ms(e,o))return J("active gem in paired group");let s=t.gemCtx.setSwapByGroup.get(n);if(s)return Xd(s,o,t);let i=t.gemCtx.swapByGroup.get(n);return i?Yd(i,o,t):e.op==="remove"?J("removal"):Jd(e,o,t)}function ec(e,t){if(!t.gemCtx)return ne("group-merged");let n=t.gemCtx.pairedByGroup.get(cn(e.groupKey,e.groupOccurrence));if(!n)return ne("group-merged");let o=_s(n.userEntry.group,e.gemKey,e.occurrence,n.userEntry.granted);if(!o)return ne("group-merged");if(o.isGrantedGem)return ne("granted");let s=n.userEntry.index+1,i=n.userEntry.group.gems[o.index-1],l=`gem-level:${s}:${e.gemKey}#${e.occurrence}`;return Te(t,{id:l,kind:"gem",ops:[{kind:"gemLevel",group:s,index:o.index,userSkillId:i?.skillId??null,userNameSpec:i?.name??e.name,level:e.guide.level,quality:e.guide.quality,corruptLevel:e.guide.corruptLevel}]}),un(s,t.loopResultsById.get(l),t.userMainGroup)}function tc(e,t){switch(e.kind){case"tree":return Id(e,t);case"ascendancy":return Td(e,t);case"attribute":return Bt(`node:${e.nodeId}`,t)??J("not evaluated");case"item":return Wd(e,t);case"jewel":return Kd(e,t);case"anoint":return Ud(e,t);case"skill-group":return zd(e,t);case"support":return Zd(e,t);case"gem-level":return ec(e,t);case"config":return qd(e.key,t);default:return J("not evaluated")}}function nc(e,t){return t.has(e.key)?!0:e.ambiguousKeys?.some(n=>t.has(n))??!1}function rc(e){let t=new Map,n=new Set;for(let o of e){t.set(o.key,o),o.ambiguous&&n.add(o.key);for(let s of o.ambiguousKeys??[])n.add(s)}return{rowByKey:t,ambiguousKeys:n}}function Rs(e){let t=new Map;for(let n of e??[])vt(n.slot)&&t.set(n.slot,n.item);return t}function oc(e,t){for(let[n,o]of[["Ring 1","Ring 2"],["Ring 2","Ring 1"]]){let s=e.get(n)??null;if(!s)continue;let i=t.get(n)??null,l=t.get(o)??null;if(i?.name!==s.name&&l?.name===s.name)return!0}return!1}function sc(e){let t=Rs(e.guideSlots),n=Rs(e.userSlots);for(let i of e.units)i.kind!=="item"||!vt(i.slot)||(t.has(i.slot)||t.set(i.slot,i.guide),n.has(i.slot)||n.set(i.slot,i.user));let o=[t.get("Ring 1"),t.get("Ring 2"),n.get("Ring 1"),n.get("Ring 2")].some(i=>i?.name===_d),s=oc(t,n);return{guideRingBySlot:t,userRingBySlot:n,hasKalandra:o,hasCrossSlotAmbiguousRing:s}}function ic(e,t,n,o){let s=`jewelset:${e.nodeId}`,i=o.get(e.nodeId)?.grantedSockets??[],l=[...new Set([e.nodeId,...t,...i])],c=[{nodeId:e.nodeId,text:e.item.text},...t.map(u=>({nodeId:u,text:n.get(u)?.item.text??null}))];return{id:s,parentNodeId:e.nodeId,memberNodeIds:l,request:{id:s,kind:"jewelset",entries:c}}}function ac(e){let t=e.guideActiveWeaponSet,n=e.userActiveWeaponSet;if(e.weaponSetMapping!=="swapped"||t===void 0||n===void 0||e.guideSlots===void 0)return null;let o=Ho(t),s=o.map(c=>e.guideSlots?.find(u=>u.slot===c));if(s.some(c=>c===void 0))return null;let i=`slotset:${o.join("+")}`;return{setKey:i,guideSlots:o,inactive:n!==(t===1?2:1),request:{id:i,kind:"slotset",slots:o.map(c=>Ue[c]??c),guideTexts:s.map(c=>c?.item?.text??!1),explicitEmpty:!0,mainSkill:!0}}}function lc(e){let t=new Map;if(!e.guideJewels||e.guideJewels.length===0)return t;let n=new Map(e.guideJewels.map(i=>[i.nodeId,i])),o=new Map((e.userJewels??[]).map(i=>[i.nodeId,i])),s=new Map;for(let i of e.units)i.kind==="jewel"&&s.set(i.nodeId,i);for(let i of e.guideJewels){if(!i.grantedSockets||i.grantedSockets.length===0)continue;let l=s.get(i.nodeId);if(!l||l.guide===null||l.sameName)continue;let c=ic(i,i.grantedSockets,n,o);for(let u of c.memberNodeIds)t.set(u,c)}return t}function sr(e){let{rowByKey:t,ambiguousKeys:n}=rc(e.rows),{guideRingBySlot:o,userRingBySlot:s,hasKalandra:i,hasCrossSlotAmbiguousRing:l}=sc(e),c=lc(e),u=e.userAllocatedNodeIds!==void 0?new Set(e.userAllocatedNodeIds):null,g=_e(e.guideGroups),h=e.userGroups?_e(e.userGroups):[],y=Vd(e,g),w=new Map((e.loopResults??[]).map(E=>[E.id,E])),S=new Set,A=[],_=new Set,N={rows:e.rows,rowByKey:t,ambiguousKeys:n,indexedGuide:g,indexedUser:h,weaponSetMapping:e.weaponSetMapping,claim:E=>{if(E.some(V=>n.has(V)))return J("ambiguous");for(let V of E)S.add(V);return{measuredBy:"compare",rowKeys:E}},claimed:S,hasKalandra:i,hasCrossSlotAmbiguousRing:l,guideRingBySlot:o,userRingBySlot:s,jewelSetByNodeId:c,swapSet:ac(e),userAllocatedNodes:u,gemCtx:y,userMainGroup:e.userMainGroup,loopResultsById:w,loopRequests:A,loopRequestIds:_},L=e.units.filter(E=>E.kind!=="anoint"||!Ps(E.slot,o.get(E.slot)??null,N)).map(E=>{let V=E.kind==="config"?e.configIfSkill?.get(E.key):void 0;return{...E,...V&&V.length>0?{ifSkill:[...V]}:{},...tc(E,N)}}),K=e.rows.filter(E=>E.zero!==!0&&!nc(E,S)).map(E=>E.key);return{units:L,unmappedRows:K,loopRequests:A}}R();var dc="TotalEHP";function Dt(e,t){if(!e.startsWith("slot:"))return!1;let n=e.slice(5);return n.endsWith(" Swap")?!0:t==="swapped"&&n in Ue}function dr(e,t){return e.filter(n=>!n.zero&&Dt(n.key,t)).map(n=>({key:n.key,reason:"swap-slot"}))}function cc(e){for(let t of["FullDPS","CombinedDPS","TotalDPS"])if(e.includes(t))return t;return"none"}function $s(e){if(e.category==="Tree"&&e.nodeId!==void 0)return`node:${e.nodeId}`;if(e.category==="Item"&&e.slotName!==void 0)return`slot:${e.slotName}`}var ir=(e,t)=>`${e}\0${t??""}`;function ar(e,t,n){let o={key:t,category:e.category,name:e.name,impact:e.impact,impactPercent:e.impactPercent};return e.perPoint!==void 0&&(o.perPoint=e.perPoint),n&&(o.ambiguousKeys=n),o}function uc(e,t,n="stat"){let o=new Map;for(let l of t){if(!l.evaluated)continue;let c=ir(l.category,l.name);o.set(c,[...o.get(c)??[],l])}let s=new Map;for(let l of e){if($s(l)!==void 0)continue;let c=ir(l.category,l.name);s.set(c,(s.get(c)??0)+1)}let i=new Map;return e.map(l=>{let c=$s(l);if(c!==void 0)return ar(l,c);let u=ir(l.category,l.name),g=o.get(u)??[],h=i.get(u)??0;i.set(u,h+1);let y=s.get(u)??0;if(g.length===0)throw new Error(`unknown row key: ${l.category} "${l.name}"`);if(y>g.length)throw new Error(`${y} builder rows for ${g.length} candidates: ${l.category} "${l.name}"`);let w=g[h];return y===g.length&&w?ar(l,w.key):ar(l,`ambiguous:${n}:${l.category}:${l.name}#${h+1}`,g.map(S=>S.key))})}function Is(e,t){let n={rows:new Map,ambiguous:[]};for(let o of e){for(let s of o.ambiguousKeys??[o.key])if(!t.has(s))throw new Error(`unknown row key ${s}`);o.ambiguousKeys?n.ambiguous.push(o):n.rows.has(o.key)||n.rows.set(o.key,o)}return n}var Ts=e=>new Set(e.ambiguous.flatMap(t=>t.ambiguousKeys??[]));function pc(e,t,n){let o=new Set(t.map(g=>g.key)),s=Is(e==="none"?[]:n.dps,o),i=Is(n.ehp,o),l=new Set([...Ts(s),...Ts(i)]),c=[],u=new Set;for(let g of t){if(u.has(g.key))continue;u.add(g.key);let h=s.rows.get(g.key),y=i.rows.get(g.key);(g.evaluated||h||y)&&c.push(fc(g,h,y,l.has(g.key)))}for(let g of s.ambiguous)c.push(Fs(g,"dps"));for(let g of i.ambiguous)c.push(Fs(g,"ehp"));return c}function fc(e,t,n,o=!1){let s={key:e.key,category:t?.category??n?.category??e.category,name:t?.name??n?.name??e.name??e.key,dps:t?.impact??0,dpsPercent:t?.impactPercent??0,ehp:n?.impact??0,ehpPercent:n?.impactPercent??0,perPoint:t?.perPoint??null,ehpPerPoint:n?.perPoint??null,zero:!t&&!n&&!o};return o&&(s.ambiguous=!0),s}function Fs(e,t){let n=t==="dps";return{key:e.key,category:e.category,name:e.name,dps:n?e.impact:0,dpsPercent:n?e.impactPercent:0,ehp:n?0:e.impact,ehpPercent:n?0:e.impactPercent,perPoint:n?e.perPoint??null:null,ehpPerPoint:n?null:e.perPoint??null,zero:!1,ambiguousKeys:e.ambiguousKeys??[]}}var lr=e=>Array.isArray(e)?e:[];async function Bs(e,t,n,o,s,i){let l=await e.call("comparePower",{xml:t,stat:n,...i!==void 0?{guideConfig:i}:{}});return uc(lr(l?.results),s,o)}async function Ds(e,t,n,o){let s=await e.call("compareCandidates",{xml:t,...n!==void 0?{guideConfig:n}:{}}),i=lr(s?.candidates),l=cc(lr(s?.sidebar)),c=l==="none"?[]:await Bs(e,t,l,"dps",i,n),u=()=>Bs(e,t,dc,"ehp",i,n),g=o?await o(u):await u();return{dpsStat:l,rows:pc(l,i,{dps:c,ehp:g})}}var gc=5;function Ns(e,t,n){let o=_e(t),s=_e(n),{guideForUser:i}=nt(o,s),l=new Map;for(let c of s){let u=i.get(c.index);u&&l.set(u.index+1,c.group)}return e.map(c=>{let u=/^support:(\d+):/.exec(c.key);if(!u)return c;let g=l.get(Number(u[1]));return g&&g.gems.filter(y=>y.support).length>=gc?{...c,illegal:!0}:c})}R();function Ls(e,t){if(t.gem===""||e.gem!==t.gem||!e.stage||!t.stage)return null;let n=Math.min(e.stage.effective,t.stage.max);return n<1||n===t.stage.effective?null:{group:t.group,gem:t.gem,stage:n}}function Us(e,t){return t.stageGem?{group:e.group,index:t.stageGem.index,stage:e.stage,...t.stageGem.skillId?{skillId:t.stageGem.skillId}:{}}:null}function Gs(e,t){return e==="none"?null:e==="FullDPS"&&t.stageGem?.inFullDPS!==!0?"TotalDPS":e}function Os(e,t,n,o,s){let i=e.stage??{saved:null,effective:1,max:1},l=t.stage??{saved:null,effective:1,max:1};return{key:`stage:${t.gem}`,status:"review",gem:t.gem,guide:i,user:l,measuredStage:Math.min(i.effective,l.max),dpsStat:n,dps:s-o,dpsPercent:o===0?0:(s/o-1)*100}}R();function cr(e,t){if(t.gem===""||e.gem!==t.gem)return null;let n=e.statSet,o=t.statSet;return!n||!o||n.skillId!==o.skillId||n.effective===o.effective||!Number.isInteger(n.effective)||n.effective<1||n.effective>o.labels.length||!t.statSetGem?null:{group:t.group,index:t.statSetGem.index,skillId:o.skillId,statSet:n.effective}}function Ks(e,t){return e==="none"?null:e==="FullDPS"&&t.statSetGem?.inFullDPS!==!0?"TotalDPS":e}function Ws(e){let t=e?.saved??null,n=e?.effective??1;return{saved:t,effective:n,label:e?.labels[n-1]||`stat set ${n}`}}function js(e,t,n,o,s){if(s===o)return null;let i=o===0?0:(s/o-1)*100;return o!==0&&Math.abs(i)<.05?null:{key:`statSet:${t.gem}`,status:"review",gem:t.gem,guide:Ws(e.statSet),user:Ws(t.statSet),dpsStat:n,dps:s-o,dpsPercent:i,topWarning:o===0?s!==0:Math.abs(i)>=25}}function mc(e,t){return e<t?-1:e>t?1:0}var hc={"questAct 1ClearfellBeira":"Act 1: Clearfell \u2014 Beira","questAct 1FreythornKing In The Mists":"Act 1: Freythorn \u2014 King In The Mists","questAct 1Ogham ManorCandlemass":"Act 1: Ogham Manor \u2014 Candlemass","questAct 2Valley of the TitansMedallion":"Act 2: Valley of the Titans \u2014 Medallion","questAct 2Spires of DesharSisters of Garukhan Shrine":"Act 2: Spires of Deshar \u2014 Sisters of Garukhan Shrine","questAct 3Azak BogIgnagduk":"Act 3: Azak Bog \u2014 Ignagduk","questAct 3Venom CryptsVenom Draught":"Act 3: Venom Crypts \u2014 Venom Draught","questAct 3Jiquani's MachinariumBlackjaw":"Act 3: Jiquani's Machinarium \u2014 Blackjaw","questAct 4Eye of HinekoraSilent Hall":"Act 4: Eye of Hinekora \u2014 Silent Hall","questAct 4Eye of HinekoraTribal Medicine":"Act 4: Eye of Hinekora \u2014 Tribal Medicine","questAct 4Halls Of The DeadTawhoa's Test":"Act 4: Halls Of The Dead \u2014 Tawhoa's Test","questAct 4Halls Of The DeadTasalio's Test":"Act 4: Halls Of The Dead \u2014 Tasalio's Test","questAct 4Halls Of The DeadNgamahu's Test":"Act 4: Halls Of The Dead \u2014 Ngamahu's Test","questAct 4Abandoned PrisonGoddess of Justice":"Act 4: Abandoned Prison \u2014 Goddess of Justice","questInterlude 2Khari CrossingMolten Shrine":"Interlude 2: Khari Crossing \u2014 Molten Shrine","questInterlude 2QimahSeven Pillars":"Interlude 2: Qimah \u2014 Seven Pillars","questInterlude 3Kriar VillageLythara":"Interlude 3: Kriar Village \u2014 Lythara"};function mr(e){let t=hc[e];if(t)return t;let n=/^quest((?:Act|Interlude)\s+\d+|Epilog)(.+)$/.exec(e);if(!n)return null;let o=n[1],s=n[2];if(!o||!s)return null;let i=s.replace(/([a-z])([A-Z])/,"$1 \u2014 $2");return`${o}: ${i}`}function yc(e){let t=e.trim();if(!t.endsWith(")"))return t;let n=0;for(let o=t.length-1;o>=0;o--){let s=t[o];if(s===")")n++;else if(s==="("&&(n--,n===0))return o>0&&/\s/.test(t[o-1]??"")?t.slice(0,o).trim():t}return t}function bc(e,t){let n=mr(e);if(n)return n;let o=t.get(`config:${e}`);if(!o)return e;let s=yc(o.name);return s.length>0?s:e}function vc(e,t,n){let o=new Map(e.options.map(c=>[c.key,c])),s=new Map(t.options.map(c=>[c.key,c])),i=new Map(n.map(c=>[c.key,c]));return[...new Set([...o.keys(),...s.keys()])].sort(mc).map(c=>{let u=o.get(c),g=s.get(c),h=u?u.value:null,y=g?g.value:null,w=u&&g?"both":u?"guide":"user",S=u!==void 0&&g!==void 0&&u.value===g.value;return{key:c,label:bc(c,i),guide:h,user:y,setBy:w,same:S}})}function wc(e,t){let n=Pe(e),o=er(n);if(!dn(t)&&Object.values(o).every(i=>i.length<=1))return{};let s=n.active;return{guideSets:{used:{tree:s.specId,skills:s.skillSetId,items:s.itemSetId,config:s.configSetId},available:o}}}function Js(e,t){let n={...e!=="none"?{preset:e}:{},...dn(t)?{guideSets:t}:{}};return Object.keys(n).length>0?n:void 0}function ur(e){let t={};for(let o of e.options)t[o.key]=o.value;let n=[];for(let o of e.customMods)for(let s of o.text.split(/\r?\n/)){let i=s.trim();i.length>0&&n.push(i)}return{input:t,customMods:n}}function kc(e){let t=e.ehp.find(i=>i.set===e.saved)?.TotalEHP??0,n=e.ehp.find(i=>i.set!==e.saved);if(!n)return{saved:e.saved,measured:e.saved,keptBy:"main-skill-set"};let o=Math.max(Math.abs(t),Math.abs(n.TotalEHP));return o===0||Math.abs(n.TotalEHP-t)<=1e-9*o?{saved:e.saved,measured:e.saved,keptBy:"equal"}:{saved:e.saved,measured:n.TotalEHP>t?n.set:e.saved,keptBy:"higher-ehp"}}function Sc(e,t){let n=dr(e,t);return n.length>0?{unrankedRows:n}:{}}async function Qs(e,t,n,o){if(n===null)return o();let{token:s}=await e.call("mutate",{buildId:t,kind:"weaponSet",set:n});try{return await o()}finally{await e.call("restore",{buildId:t,token:s})}}function xc(e,t,n){let o=wt(n);if(o!==null)return s=>Qs(e,t,o,s)}function Rc(e,t){let n=new Map(t.map(o=>[o.id,o.ehpPct]));return e.map(o=>{let s=n.get(o.id);if(s===void 0)throw new Error(`loopMeasure EHP pass lost unit ${o.id}`);return{...o,ehpPct:s}})}var wt=e=>e.measured===e.saved?null:e.measured;async function fr(e,t){return kc(await e.call("weaponSetEhp",{buildId:t}))}async function hr(e,t,n=null){let o=l=>e.call("calc",{buildId:t,keys:l}),{output:s}=await o(["CombinedDPS","TotalEHP"]),i=n===null?s.TotalEHP:(await Qs(e,t,n,()=>o(["TotalEHP"]))).output.TotalEHP;return{CombinedDPS:s.CombinedDPS??0,TotalEHP:i??0}}var Cc=e=>e.replaceAll("&quot;",'"').replaceAll("&apos;","'").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"),zs=/^Rarity:\s*(\S+)/i,Ac=/^[^:{}]+:\s/;function Pc(e){let t=e.split(/\r?\n/).map(l=>l.trim()).filter(l=>l!==""),n=t.findIndex(l=>zs.test(l)),o=(zs.exec(t[n]??"")?.[1]??"").toUpperCase(),s=o==="NORMAL"||o==="MAGIC"?1:2,i=[];for(let l of t.slice(n+1)){if(i.length>=s||Ac.test(l))break;i.push(l)}return i.join(" ")}function _c(e){let t=Ve(e),n=[];for(let o of t.matchAll(/<Item(?=[\s/>])[^<>]*>/g)){let s=/\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(o[0]),i=Number(s?.[1]??s?.[2]);if(!s||!Number.isInteger(i))continue;let l="";if(!o[0].endsWith("/>")){let c=o.index+o[0].length,u=t.indexOf("<",c),g=e.slice(c,u===-1?void 0:u);l=Pc(Cc(g))}n.push({id:i,name:l||`Item ${i}`})}return n}function qs(e){return[...new Set(e)]}function Hs(e,t){let n=t.loadCheck;if(!n)return{gems:[],items:[]};let o=new Set(n.itemIds);return{gems:qs(n.unrecognisedGems),items:qs(_c(e).filter(s=>!o.has(s.id)).map(s=>s.name))}}function Ec(e,t,n,o){let s=Hs(e,t),i=Hs(n,o);return[s,i].some(c=>c.gems.length>0||c.items.length>0)?{unrecognised:{guide:s,user:i}}:{}}function gr(e,t){return Zn(e,t)}async function Vs(e,t,n){let{token:o}=await e.call("mutate",{buildId:t,...n});try{let s=await fr(e,t),i=await hr(e,t,wt(s)),{spirit:l}=await gr(e,t);return{totals:i,spirit:l,ehpWeaponSet:s}}finally{await e.call("restore",{buildId:t,token:o})}}async function pr(e,t,n,o){let{token:s}=await e.call("mutate",{buildId:t,...n});try{return await hr(e,t,o)}finally{await e.call("restore",{buildId:t,token:s})}}function Mc(e,t){let n=/^node:(\d+)$/.exec(e.key);if(!n)return e;let o=e.name.trim()!==""&&e.name!==e.key?e.name:void 0;return{...e,name:t(Number(n[1]),o)}}function $c(e,t,n,o){let s=new Map(t.map(u=>[u.id,u.name.trim()])),i=new Map(n.map(u=>[u.id,u.name.trim()])),l=new Map;for(let u of e){if(u.kind!=="tree")continue;let g=u.op==="add"?s:i,h=u.op==="add"?i:s;for(let y of u.nodes){let w=o(y,g.get(y)||h.get(y)||void 0);l.has(y)||l.set(y,w)}}let c={};for(let u of[...l.keys()].sort((g,h)=>g-h))c[String(u)]=l.get(u);return c}async function Ic(e,t){let{buildId:n}=await e.call("load",{xml:t,name:"user"});return(await e.call("mainSkill",{buildId:n})).gem}function Tc(e,t){return e.gems.some(n=>n.enabled&&!n.support&&n.name===t)}function Fc(e,t,n,o){if(!e.enabled)return;let s=e.skillNames??[];if(s.length===0)return t!==o&&Tc(e,n)?{candidate:{group:t},selected:!1}:void 0;let i=s.indexOf(n)+1;if(i===0)return;let l=e.selectedSkill??0,c=l>0&&s[l-1]===n;if(!(t===o&&c))return{candidate:{group:t,skill:i},selected:c}}function Bc(e,t,n){if(t==="")return[];let o=[],s=[];return e.forEach((i,l)=>{let c=Fc(i,l+1,t,n);c&&(c.selected?o:s).push(c.candidate)}),[...o,...s]}async function Dc(e,t,n,o){let i=(await Zn(e,t)).skills.groups[n-1],l=i?.skillNames??[],c=i?.selectedSkill??0;return c>0&&l[c-1]===o?c:l.indexOf(o)+1}async function Nc(e,t,n,o){if(!n.stage||o==="none")return;let s=await e.call("mainSkill",{buildId:t}),i=Ls(n,s),l=Gs(o,s),c=i&&Us(i,s);if(!l||!c?.skillId)return;let{token:u}=await e.call("mutate",{buildId:t,kind:"skillStage",...c}),g;try{g=await e.call("mainSkill",{buildId:t})}finally{await e.call("restore",{buildId:t,token:u})}return Os(n,s,l,s[l],g[l])}async function Lc(e,t,n,o,s){if(!cr(n,o))return;let i=await e.call("mainSkill",{buildId:t}),l=cr(n,i),c=Ks(s,i);if(!l||!c)return;let{token:u}=await e.call("mutate",{buildId:t,kind:"skillStatSet",...l}),g;try{g=await e.call("mainSkill",{buildId:t})}finally{await e.call("restore",{buildId:t,token:u})}return js(n,i,c,i[c],g[c])??void 0}async function Ys(e,t,n,o,s){let i=await Nc(e,t,n,s),l=await Lc(e,t,n,o,s);return{...i?{stageReview:i}:{},...l?{statSetReview:l}:{}}}async function Uc(e,t,n,o,s){let i=await e.call("mainSkill",{buildId:t});if(o===""||i.gem===o)return s(i);for(let l of Bc(n.skills.groups,o,i.group)){let{group:c}=l,u=[];try{let g=async w=>{let{token:S}=await e.call("mutate",{buildId:t,kind:"mainSocketGroup",group:c,...w!==void 0?{skill:w}:{}});u.push(S)};await g(l.skill);let h=l.skill;if(h===void 0){if(h=await Dc(e,t,c,o),h===0)continue;await g(h)}let y=await e.call("mainSkill",{buildId:t});if(y.gem!==o)continue;return await s({...y,switchedFrom:{group:i.group,gem:i.gem}},h)}finally{for(let g of u.reverse())await e.call("restore",{buildId:t,token:g})}}return s(i)}async function Xs(e,t,n,o){let s=tr(t,o?.guideSets),i;if(o?.preset!==void 0&&o.preset!=="none"){if(!Object.hasOwn(He,o.preset))throw new Error(`Unknown preset "${String(o.preset)}" (expected "none", "pinnacle-boss", or "mapping")`);i=o.preset}Tt(s,{label:"Guide build"}),Tt(n,{label:"User build"});let l=await Ic(e,n),{buildId:c}=await e.call("load",{xml:s,name:"guide"}),u=await gr(e,c),g=u.spirit,h=i?(await e.call("configSignals",{buildId:c,values:He[i]})).signals:void 0,y,w,S,A,_,N;await Uc(e,c,u,l,async(F,O)=>{if(y=F,i&&h){let j=ur(u.config);F.switchedFrom!==void 0&&(j.alignedMain={group:F.group,gem:F.gem,...O!==void 0?{skill:O}:{}}),_=Kn(h,i,j);let ee=await Vs(e,c,{kind:"configBatch",reset:!0,values:_.values,customMods:[],flasksAndCharms:"all"});S=ee.totals,g=ee.spirit,N=ee.ehpWeaponSet,w=await hr(e,c,wt(N)),A=await pr(e,c,{kind:"configBatch",reset:!0,values:Wn(i,j.input),customMods:[],flasksAndCharms:"all"},wt(N))}else N=await fr(e,c)});let{buildId:L}=await e.call("load",{xml:n,name:"user"}),K=await e.call("mainSkill",{buildId:L}),E=await gr(e,L),V=E.spirit,M,Z;if(i&&w&&S&&A&&_){let{signals:F}=await e.call("configSignals",{buildId:L,values:He[i]}),O=ur(E.config),j=Kn(F,i,O),ee=ur(u.config),oe=await Vs(e,L,{kind:"configBatch",reset:!0,values:j.values,customMods:[],flasksAndCharms:"all"}),Se=oe.totals;V=oe.spirit,M=oe.ehpWeaponSet;let ve=await pr(e,L,{kind:"configBatch",reset:!0,values:ee.input,customMods:u.config.customMods},wt(M)),xe=await pr(e,L,{kind:"configBatch",reset:!0,values:Wn(i,O.input),customMods:[],flasksAndCharms:"all"},wt(M));Z={profiles:{guideConfig:{guide:w,user:ve},realistic:{guide:S,user:Se},pobDefault:{guide:A,user:xe}},realisticConfig:{guide:_,user:j}}}M??=await fr(e,L);let fe=xc(e,L,M),ce=on(u,E),be=us(u,E),ie=To(),me=async F=>{let{dpsStat:O,rows:j}=await Ds(e,s,F,fe),ee=Ns(j,u.skills.groups,E.skills.groups),oe={units:be,rows:ee,weaponSetMapping:ce,guideGroups:u.skills.groups,userGroups:E.skills.groups,userMainGroup:K.group,guideSlots:u.items.slots,userSlots:E.items.slots,guideJewels:u.items.jewels,userJewels:E.items.jewels,userAllocatedNodeIds:E.tree.nodes.map(it=>it.id),configIfSkill:ie,guideActiveWeaponSet:Hn(s),userActiveWeaponSet:Hn(n)},{units:Se,unmappedRows:ve,loopRequests:xe}=sr(oe);if(xe.length>0){let it=o?.loopOrder==="reversed"?[...xe].reverse():xe,Me=Pn=>e.call("loopMeasure",{buildId:L,xml:s,stat:Pn,units:it,...F?{guideConfig:F}:{}}),xt=await Me(O),An=fe?Rc(xt.units,(await fe(()=>Me("none"))).units):xt.units;({units:Se,unmappedRows:ve}=sr({...oe,loopResults:An}))}return{dpsStat:O,rows:ee,units:Se,unmappedRows:ve}},x,Y;if(Z){let{token:F}=await e.call("mutate",{buildId:L,kind:"configBatch",reset:!0,values:Z.realisticConfig.user.values,customMods:[],flasksAndCharms:"all"});try{x=await me(Z.realisticConfig.guide.values),Y=await Ys(e,L,y,K,x.dpsStat)}finally{await e.call("restore",{buildId:L,token:F})}}else x=await me(),Y=await Ys(e,L,y,K,x.dpsStat);let{dpsStat:ue,units:Be,unmappedRows:Oe}=x,he=ps(u.tree.nodes,E.tree.nodes),Xe=x.rows.map(F=>Mc(F,he)),ae=y.gem!==""&&y.gem===K.gem,C=vc(u.config,E.config,Xe),$={guide:{level:Pe(s).level,...Qn(u.tree)},user:{level:Pe(n).level,...Qn(E.tree)},nodeNames:$c(Be,u.tree.nodes,E.tree.nodes,he)};return{basis:{config:"each build's own active set",preset:i??"none",configSetId:{guide:u.config.configSetId,user:E.config.configSetId},...i?{rowsConfig:"realistic"}:{},ehpWeaponSet:{guide:N,user:M},...wc(s,o?.guideSets)},dpsStat:ue,weaponSetMapping:ce,mainSkill:{guide:y,user:K},dpsComparable:ae,config:C,units:Be,rows:Xe,unmappedRows:Oe,...Sc(Xe,ce),spirit:{guide:g,user:V},tree:$,...Z??{},...Ec(s,u,n,E),...Y}}R();Ae();Ae();Ae();var ei={format:1,frames:{},gems:{},uniques:{},bases:{},trees:[],passives:{}},ot={manifest:ei,read:()=>null},Gc=(e,t)=>Object.hasOwn(e,t),Je=(e,t)=>Gc(e,t)?e[t]:void 0;function Oc(){if(process.env.POE2GC_ART)return process.env.POE2GC_ART;let e=Xt(ht(self.location.href));for(let t=0;t<4;t++){let n=Ce(e,"assets","art");if(gt(Ce(n,"manifest.json")))return n;e=mt(e,"..")}return null}function yr(e){return e?.format!==1?null:{...ei,...e}}function Wc(e=Oc()){if(!e)return ot;let t;try{t=yr(JSON.parse(Le(Ce(e,"manifest.json"),"utf8")))}catch{return ot}if(!t)return ot;let n=mt(e);return{manifest:t,read(o){let s=mt(n,o);if(!s.startsWith(n)||!/\.(webp|png)$/i.test(s))return null;try{return Le(s)}catch{return null}}}}var Zs;function ti(){return Zs??=Wc(),Zs}R();R();R();var ni=String.raw`
(() => {
  const D = JSON.parse(document.getElementById("poe2gc-icons").textContent);
  const ROWS = JSON.parse(document.getElementById("poe2gc-data").textContent).rows;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reEsc = (s) => s.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  if (!Object.keys(D.frames).length) document.documentElement.classList.add("art-off");
  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const gemNames = Object.keys(D.gems).sort((a, b) => b.length - a.length);
  const gemRe = gemNames.length ? new RegExp("(?<![\\w'])(" + gemNames.map(reEsc).join("|") + ")(?![\\w'])", "g") : null;
  const rowType = (i) => (document.querySelector('.row[data-i="' + i + '"]') || {}).dataset?.type || "";
  // same key as itemKey() in html-art.ts
  const keyOf = (it) => it.rarity + "|" + it.name + "|" + it.base;
  const rar = (it) => (it ? it.rarity.toLowerCase() : "none");
  const isGem = (i) => /\bgems\b/.test(rowType(i));

  // ---------- art primitives ----------
  function artEl(it) {
    const c = it && own(D.items, keyOf(it));
    if (!c) return null;
    const s = el("span", "ia " + c);
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", it.name);
    return s;
  }
  function slotKind(slot, it) {
    const s = String(slot || "").toLowerCase().replace(/^your /, "");
    const b = String((it && (it.base || it.name)) || "").toLowerCase();
    if (s.startsWith("jewel socket") || /\b(emerald|sapphire|ruby|diamond|time-lost)\b/.test(b)) return "jewel";
    if (s.startsWith("charm") || / charm$/.test(b)) return "charm";
    if (s.startsWith("flask") || /flask/.test(b)) return "flask";
    if (s.startsWith("ring 2")) return "ring_right";
    if (s.startsWith("ring")) return "ring_left";
    if (s.startsWith("amulet")) return "amulet";
    if (s.startsWith("belt")) return "belt";
    if (s.startsWith("body")) return "body_armour";
    if (s.startsWith("boots")) return "boots";
    if (s.startsWith("gloves")) return "gloves";
    if (s.startsWith("helmet")) return "helmet";
    if (s.startsWith("weapon 2")) return /quiver/.test(b) ? "quiver" : /focus|shield|buckler/.test(b) ? "shield" : "weapon_2";
    if (s.startsWith("weapon")) return /bow/.test(b) ? "bow" : "weapon";
    return "";
  }
  function glyphEl(slot, it) {
    const k = slotKind(slot, it);
    if (k === "jewel") {
      const b = String((it && it.base) || "").toLowerCase();
      const c = /emerald/.test(b) ? "emerald" : /sapphire/.test(b) ? "sapphire" : /ruby/.test(b) ? "ruby" : /diamond/.test(b) ? "diamond" : "other";
      return el("span", "jw jw-" + c);
    }
    if (k === "charm") return el("span", "vial charm");
    if (k === "flask") return el("span", "vial " + (/mana/i.test((it && (it.base || it.name)) || "") ? "mana" : "life"));
    if (k && own(D.slots, k)) return el("span", "sg " + own(D.slots, k));
    return null;
  }
  // an empty off-hand next to a two-handed main hand is not drawn (decided in html-art.ts: D.no2h)
  const offhandOf2H = (i, side, k) => own(D.no2h, i + "|" + side + "|" + k) === 1;
  // an empty slot the report names: PoB's own slot art in a dashed inventory cell, labelled by CSS (no DOM text)
  function emptySlot(s) {
    const box = el("span", "slot-empty");
    box.setAttribute("aria-hidden", "true");
    const lbl = String(s.slot || "").replace(/^your /, "");
    const k = slotKind(s.slot, null);
    if (k && own(D.slots, k)) box.append(el("span", "sg " + own(D.slots, k)));
    const l = el("span", "se-l"); l.dataset.s = lbl; box.append(l);
    return box;
  }
  function itemThumb(sides) {
    // sides: [{slot,item}] in preference order
    const th = el("span", "th th-item");
    th.setAttribute("aria-hidden", "true");
    for (const s of sides) { const a = s.item && artEl(s.item); if (a) { th.classList.add("r-" + rar(s.item)); th.append(a); return th; } }
    for (const s of sides) { const g = glyphEl(s.slot, s.item); if (g) { th.classList.add("r-" + rar(s.item)); th.append(g); return th; } }
    for (const s of sides) if (s.item) { th.classList.add("r-" + rar(s.item)); th.append(el("span", "ph")); return th; }
    th.classList.add("th-loop");
    return th;
  }
  function gemIcon(name) {
    const g = own(D.gems, name);
    const i = el("span", (g.c ? "gi " + g.c + (g.s ? " gi-sup" : "") : "gs") + " a-" + g.a);
    i.setAttribute("aria-hidden", "true");
    return i;
  }
  function gemThumb(name) {
    const g = own(D.gems, name);
    const th = el("span", "th th-gem a-" + g.a);
    th.setAttribute("aria-hidden", "true");
    th.append(gemIcon(name));
    return th;
  }
  function pasThumb(id) {
    const n = own(D.tree, id);
    if (!n) return null;
    const th = el("span", "th th-pas k-" + n.k);
    th.setAttribute("aria-hidden", "true");
    if (n.c) th.append(el("span", "pi " + n.c));
    return th;
  }
  function firstGem(text) {
    if (!gemRe) return null;
    const found = [...String(text).matchAll(gemRe)].map((m) => m[1]);
    return found.find((n) => own(D.gems, n) && !own(D.gems, n).s) || found[0] || null;
  }
  function thumbFor(i) {
    const r = ROWS[i];
    if (!r) return null;
    if (r.items) {
      const all = [...r.items.guide, ...r.items.user];
      return itemThumb(all.filter((s) => s.item).concat(all));
    }
    const m = /^node:(\d+)$/.exec(r.key);
    if (m && own(D.tree, m[1])) return pasThumb(m[1]);
    if (/\bconfig\b/.test(rowType(i)) || /^config:/.test(r.key)) {
      const th = el("span", "th th-cfg" + (/quest/i.test(r.key) ? " quest" : ""));
      th.setAttribute("aria-hidden", "true");
      return th;
    }
    const g = firstGem(r.name);
    if (g) return gemThumb(g);
    if (isGem(i)) { const th = el("span", "th th-gem a-none"); th.setAttribute("aria-hidden", "true"); th.append(el("span", "gs a-none")); return th; }
    if (/\btree\b/.test(rowType(i))) { const th = el("span", "th th-pas k-normal"); th.setAttribute("aria-hidden", "true"); return th; }
    const th = el("span", "th th-loop");
    th.setAttribute("aria-hidden", "true");
    return th;
  }

  // ---------- text wrapping (only adds spans around existing text) ----------
  function gemNode(name) {
    const g = own(D.gems, name);
    const s = el("span", "gx" + (g.s ? " sup" : " act"));
    s.append(gemIcon(name), name);
    return s;
  }
  function itemNode(name, rarity) {
    const s = el("span", "ix r-" + rarity.toLowerCase());
    s.textContent = name;
    return s;
  }
  function wrap(root, re, make) {
    if (!root || !re) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) =>
      n.parentElement.closest(".gx,.ix,.chip,.tt,.cl-kind,.mv") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const t of nodes) {
      re.lastIndex = 0;
      const parts = t.nodeValue.split(re);
      if (parts.length < 2) continue;
      const frag = document.createDocumentFragment();
      // a "+ " / "- " sign before a gem stays on the gem's line (no orphaned sign at a line end)
      let lead = "";
      parts.forEach((p, k) => {
        if (k % 2) {
          const g = make(p);
          if (lead) { const w = el("span", "gw"); w.append(lead, g); frag.append(w); lead = ""; } else frag.append(g);
          return;
        }
        const m = make === gemNode && k + 1 < parts.length ? /(?:^|\s)([+\u2212\u2013-] ?)$/.exec(p) : null;
        if (m) { const cut = p.length - m[1].length; if (cut) frag.append(p.slice(0, cut)); lead = m[1]; } else if (p) frag.append(p);
      });
      t.replaceWith(frag);
    }
  }
  const gems = (root) => wrap(root, gemRe, gemNode);
  function itemsOfRow(r) {
    const m = new Map();
    for (const side of ["guide", "user"]) for (const s of (r.items?.[side] || [])) if (s.item && s.item.name && s.item.name !== "—") m.set(s.item.name, s.item.rarity);
    return m;
  }
  function items(root, r) {
    const m = itemsOfRow(r);
    if (!m.size) return;
    const re = new RegExp("(" + [...m.keys()].sort((a, b) => b.length - a.length).map(reEsc).join("|") + ")", "g");
    wrap(root, re, (name) => itemNode(name, m.get(name)));
  }
  // long keys without spaces (gem-set-swap:...) get break chances after "+" and before "->" instead of anywhere
  function softBreaks(root) {
    for (const c of root.querySelectorAll(".chip")) {
      if (c.dataset.wb) continue;
      c.dataset.wb = "1";
      for (const t of [...c.childNodes]) {
        if (t.nodeType !== 3 || !/\S{30}/.test(t.nodeValue)) continue;
        const frag = document.createDocumentFragment();
        t.nodeValue.split(/(?<=\+)|(?=->)/).forEach((p, k) => {
          if (k) frag.append(el("wbr"));
          if (!p.startsWith("->")) { frag.append(p); return; }
          const arrow = el("span", "nb"); arrow.textContent = "->"; frag.append(arrow, p.slice(2));
        });
        t.replaceWith(frag);
      }
    }
  }
  softBreaks(document);

  // wrap ", " separators between gem nodes so a skill panel can stack them
  function commas(root) {
    for (const t of [...root.childNodes]) if (t.nodeType === 3 && /^\s*,\s*$/.test(t.nodeValue)) { const s = el("span", "cm"); s.textContent = t.nodeValue; t.replaceWith(s); }
  }

  // ---------- header ----------
  gems(document.querySelector(".who-skill"));

  // ---------- ranked list: thumb + coloured names ----------
  for (const li of document.querySelectorAll(".row")) {
    const i = +li.dataset.i, r = ROWS[i];
    if (isGem(i)) gems(li.querySelector(".row-name"));
    else if (r.items) items(li.querySelector(".row-name"), r);
    const th = thumbFor(i);
    const cn = li.querySelector(".c-name");
    if (th && cn) { cn.prepend(th); cn.classList.add("has-th"); }
  }

  // ---------- top 3 hero cards ----------
  const SEP = (it) => "var(--sep-" + (it ? rar(it) : "white") + ")";
  for (const card of document.querySelectorAll(".top")) {
    const i = +card.dataset.i, r = ROWS[i];
    const head = card.querySelector(".top-head");
    const th = thumbFor(i);
    if (th && head) head.prepend(th);
    const sidesEl = card.querySelector(".top-sides");
    const lines = [...sidesEl.querySelectorAll(".side")];
    const lineOf = (lbl) => lines.find((l) => l.querySelector(".side-k")?.textContent === lbl + ":");
    if (isGem(i)) {
      let built = 0;
      for (const lbl of ["Guide", "You"]) {
        const line = lineOf(lbl);
        if (!line) continue;
        const v = line.querySelector(".side-v");
        gems(v);
        line.className = "side gside";
        if (v.querySelector(".gx")) { commas(v); v.classList.add("skp"); }
        else { v.classList.add("skp-none"); }
        built++;
      }
      if (built) sidesEl.classList.add("with-gems");
      continue;
    }
    if (!r.items) continue;
    let built = 0;
    for (const [side, lbl] of [["guide", "Guide"], ["user", "You"]]) {
      const line = lineOf(lbl);
      if (!line) continue;
      const slots = r.items[side];
      const its = slots.map((s) => s.item).filter(Boolean);
      line.className = "side iside r-" + (its[0] ? rar(its[0]) : "none");
      const shown = slots.filter((s, k) => !offhandOf2H(i, side, k));
      const artBox = el("div", "iside-art" + (shown.length > 1 ? " n2" : ""));
      artBox.setAttribute("aria-hidden", "true");
      for (const s of shown) {
        const a = s.item && artEl(s.item);
        if (a) artBox.append(a);
        else if (!s.item) { if (its.length) artBox.append(emptySlot(s)); }
        else { const t = itemThumb([s]); t.classList.remove("th-loop"); artBox.append(t); }
      }
      if (!its.length) artBox.append(Object.assign(el("span", "iside-empty"), { textContent: "Empty slot" }));
      line.prepend(artBox);
      const v = line.querySelector(".side-v");
      items(v, r);
      const hr = its[0] ? rar(its[0]) : "white";
      v.classList.add("hf", "hf-" + (own(D.frames, hr) ? hr : "white"));
      built++;
    }
    if (built) {
      sidesEl.classList.add("with-items");
      sidesEl.prepend(...sidesEl.querySelectorAll(".iside"));
      const first = r.items.guide.find((s) => s.item) || r.items.user.find((s) => s.item);
      const mods = card.querySelector(".top-mods");
      if (mods) mods.style.setProperty("--sep-top", SEP(first && first.item));
    }
  }
  // ---------- secondary verdict cards (keep-yours / config): same thumbnail as the ranked row ----------
  for (const card of document.querySelectorAll(".vcard")) {
    const head = card.querySelector(".vc-head");
    const th = thumbFor(+card.dataset.i);
    if (th && head) head.prepend(th);
  }
  // "Guide has:" / "You have:" prefixes in mod lines
  for (const li of document.querySelectorAll(".top-mods li, .vc-mods li")) {
    const t = [...li.childNodes].find((n) => n.nodeType === 3 && /^\s*(Guide has:|You have:)/.test(n.nodeValue));
    if (!t) continue;
    const m = /^(\s*)(Guide has:|You have:)([\s\S]*)$/.exec(t.nodeValue);
    const w = el("span", "mod-who" + (m[2] === "You have:" ? " you" : ""));
    w.textContent = m[2];
    t.replaceWith(m[1], w, m[3]);
  }

  // ---------- folds ----------
  const FOLD_ICO = { Config: "th th-cfg", Spirit: "th th-gem a-int", Tree: "th th-pas k-notable", Checklist: "th th-loop", Limits: "th th-cfg quest" };
  for (const f of document.querySelectorAll("details.fold")) {
    const title = f.querySelector(".fold-title")?.textContent || "";
    const ico = el("span", "fold-ico");
    ico.setAttribute("aria-hidden", "true");
    const th = el("span", FOLD_ICO[title] || "th th-loop");
    if (title === "Spirit") {
      // first Spirit-table skill that has gem art; the generic socket dot only if none has
      const g = [...f.querySelectorAll(".fold-body tbody td:first-child")].map((td) => td.textContent.trim()).find((n) => own(D.gems, n) && own(D.gems, n).c);
      if (g) { th.className = "th th-gem a-" + own(D.gems, g).a; th.append(gemIcon(g)); } else th.append(el("span", "gs a-int"));
    }
    if (title === "Tree" && D.foldTree) th.append(el("span", "pi " + D.foldTree));
    ico.append(th);
    f.querySelector("summary").prepend(ico);
    const body = f.querySelector(".fold-body");
    if (title === "Spirit") for (const td of body.querySelectorAll("tbody td:first-child")) gems(td);
    if (title === "Tree") for (const td of body.querySelectorAll("tbody td:first-child")) {
      const id = own(D.treeNames, td.textContent.trim());
      if (!/^(Level|Passive points|Ascendancy points|Weapon set \d points)/.test(td.textContent.trim()) && td.closest("table").querySelector("th")?.textContent.trim() === "Path") {
        const t = (id && pasThumb(id)) || Object.assign(el("span", "th th-pas k-normal"), { ariaHidden: "true" });
        td.prepend(t);
      }
    }
    if (title === "Checklist") for (const s of body.querySelectorAll(".cl-text")) {
      const t = s.firstChild;
      const m = t && t.nodeType === 3 && /^([a-z][a-z-]*)(?= \(|:)/.exec(t.nodeValue);
      if (!m) continue;
      const k = el("span", "cl-kind k-" + m[1]);
      k.textContent = m[1];
      t.nodeValue = t.nodeValue.slice(m[1].length);
      s.prepend(k);
    }
  }

  // ---------- detail panel (rebuilt by openPanel on every open) ----------
  const pBody = document.querySelector(".p-body");
  const pHead = document.querySelector(".p-head");
  function tooltipDecor(tt, s, i, side, k) {
    if (tt.dataset.dec) return;
    tt.dataset.dec = "1";
    const it = s && s.item;
    const r = it ? rar(it) : "white";
    tt.style.setProperty("--sep", "var(--sep-" + (own(D.frames, r) ? r : "white") + ")");
    const head = tt.querySelector(".tt-head");
    if (head) head.classList.add("hf", "hf-" + (own(D.frames, r) ? r : "white"));
    const band = el("div", "tt-art");
    band.setAttribute("aria-hidden", "true");
    const a = it && artEl(it);
    if (a) band.append(a);
    else if (!it) { if (!offhandOf2H(i, side, k)) band.append(emptySlot(s)); }
    else { const t = itemThumb([s]); t.classList.remove("th-loop"); if (t.firstChild) band.append(t); }
    // sockets as small dots over the art (the property block no longer lists them as text)
    const n = Math.min(6, +tt.dataset.sockets || 0);
    if (band.firstChild && n) {
      const dots = el("span", "tt-sockets");
      for (let k = 0; k < n; k++) dots.append(el("i"));
      band.append(dots);
    }
    if (band.firstChild) tt.querySelector(".tt-slot").after(band);
  }
  function skillList(ul) {
    if (ul.classList.contains("skp")) return;
    const lis = [...ul.children];
    if (!lis.length || !lis.every((li) => own(D.gems, li.textContent.trim()))) { gems(ul); return; }
    ul.classList.add("skp");
    for (const li of lis) {
      const name = li.textContent.trim();
      li.className = own(D.gems, name).s ? "sup" : "act";
      li.prepend(gemIcon(name));
    }
  }
  let busy = false;
  function decoratePanel() {
    if (busy) return;
    busy = true;
    try { decorate(); } finally { busy = false; }
  }
  function decorate() {
    const m = /Rank (\d+)/.exec(document.querySelector(".p-sub")?.textContent || "");
    if (!m) return;
    const i = +m[1] - 1, r = ROWS[i];
    if (!r) return;
    softBreaks(pBody);
    pHead.querySelector(":scope > .th")?.remove();
    const th = thumbFor(i);
    if (th) pHead.prepend(th);
    if (isGem(i)) {
      for (const el2 of pBody.querySelectorAll(".p-tag,.p-lines")) gems(el2);
      for (const ul of pBody.querySelectorAll(".p-sides ul")) skillList(ul);
      return;
    }
    const nm = /^node:(\d+)$/.exec(r.key);
    if (nm && own(D.tree, nm[1]) && !pBody.querySelector(".pas-card")) {
      const n = own(D.tree, nm[1]);
      const card = el("div", "p-sec pas-card");
      card.append(pasThumb(nm[1]));
      const h = el("div", "pas-head hf hf-pas-" + n.k);
      const nn = el("div", "pas-name"); nn.textContent = r.name; // the report's own name; tree data gives icon and ring only
      const kk = el("div", "pas-kind"); kk.textContent = { notable: "Notable passive", keystone: "Keystone", normal: "Passive skill", socket: "Jewel socket" }[n.k] || "Passive";
      h.append(nn, kk);
      card.append(h);
      pBody.querySelector(".p-metrics").after(card);
    }
    if (/\btree\b/.test(rowType(i))) for (const li of pBody.querySelectorAll(".p-sides li")) {
      if (li.querySelector(".th")) continue;
      const id = own(D.treeNames, li.textContent.replace(/\s*\(\d+ nodes?\)\s*$/, "").trim());
      const t = id && pasThumb(id);
      if (t) { t.classList.add("th-inl"); li.prepend(t); }
    }
    if (/\bconfig\b/.test(rowType(i))) {
      const ps = pBody.querySelector(".p-sides");
      if (ps) { ps.classList.add("cfg"); for (const li of ps.querySelectorAll("li")) if (/^(not set|unset|\(not set\))$/.test(li.textContent.trim())) li.classList.add("unset"); }
    }
    if (!r.items) return;
    for (const el2 of pBody.querySelectorAll(".p-tag,.p-sides")) items(el2, r);
    const cols = pBody.querySelectorAll(".cmp-col");
    ["guide", "user"].forEach((side, c) => {
      const tts = cols[c] ? cols[c].querySelectorAll(".tt") : [];
      r.items[side].forEach((s, k) => { if (tts[k]) tooltipDecor(tts[k], s, i, side, k); });
    });
  }
  new MutationObserver(decoratePanel).observe(pBody, { childList: true });
})();
`;R();var ri=String.raw`
:root{--noise:none;--sep-unique:none;--sep-rare:none;--sep-magic:none;--sep-white:none;--sep-gem:none;
  --pf-normal:none;--pf-notable:none;--pf-keystone:none;--pf-socket:none;--gem-bg:none;--slot-frame:none;
  --sep-normal:var(--sep-white);--sep-none:var(--sep-white)}
/* ===== v2 decoration layer: PoE2-like stone/parchment skin, item tooltips, sockets, passives ===== */
:root{
  --rar-unique:#C9793A;--rar-rare:#F2E46E;--rar-magic:#8C8CFF;--rar-normal:#C8C8C8;--rar-gem:#1BA29B;
  --att-str:#D8553F;--att-dex:#5DBB5A;--att-int:#5E8FF0;--att-none:#9A9286;
  --mod-blue:#8888FF;--mod-imp:#9C978E;--mod-white:#E6E1D6;
  --stone:#17140F;--stone-2:#1D1913;--ink:#0B0A08;
  --bevel:inset 0 1px 0 rgba(255,236,190,.05),inset 0 0 0 1px rgba(0,0,0,.55),inset 0 0 36px rgba(0,0,0,.55);
}
body{background:var(--noise),radial-gradient(1500px 600px at 50% -200px,rgba(245,196,81,.08),transparent 70%),radial-gradient(1200px 900px at 50% 120%,rgba(0,0,0,.6),transparent 70%),linear-gradient(#15130F,#100E0C)}
.bar{background:var(--noise),linear-gradient(#1C1812,#110F0C)}

/* ---------- generic frames ---------- */
.ia{display:block;flex:none;background-position:center;background-size:contain;background-repeat:no-repeat}
.hf{background-repeat:no-repeat,no-repeat,repeat-x;background-position:left center,right center,center center;background-size:auto 100%,auto 100%,auto 100%}
.stone{background:var(--noise),linear-gradient(180deg,var(--stone-2),var(--stone));box-shadow:var(--bevel),0 0 0 1px #000}

/* ---------- gem sockets ---------- */
.gi,.gs{--ac:var(--att-none)}
.a-str{--ac:var(--att-str)}.a-dex{--ac:var(--att-dex)}.a-int{--ac:var(--att-int)}
.a-str-dex{--ac:#C9A24A}.a-str-int{--ac:#B06BC8}.a-dex-int{--ac:#3FB3B0}
.gi{display:inline-block;flex:none;width:24px;height:24px;background-size:118%;background-position:center;border-radius:50%;vertical-align:-7px;margin-right:7px;
  box-shadow:0 0 0 1px #000,0 0 0 2.5px color-mix(in srgb,var(--ac),#000 25%),0 0 0 3.5px #000,0 0 10px -1px var(--ac)}
.gs{display:inline-block;flex:none;width:12px;height:12px;border-radius:50%;margin:0 7px 0 2px;vertical-align:-1px;
  background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.85) 0,color-mix(in srgb,var(--ac),#fff 25%) 22%,var(--ac) 48%,color-mix(in srgb,var(--ac),#000 60%) 100%);
  box-shadow:0 0 0 1px #000,0 0 0 2px #4A4235,0 0 7px -1px var(--ac)}
.gx{white-space:nowrap}
.gx.sup{color:var(--text-2)}
.cm{color:var(--muted)}

/* ---------- inline names ---------- */
.ix{font-weight:600}
.ix.r-unique,.ix.r-unique *{color:var(--rar-unique)}.ix.r-rare{color:var(--rar-rare)}.ix.r-magic{color:var(--rar-magic)}.ix.r-normal{color:var(--rar-normal)}
.row.done .ix,.row.done .gx{color:inherit}

/* ---------- thumbs (rows, card heads, panel head) ---------- */
.th{--s:40px;position:relative;flex:none;width:var(--s);height:var(--s);display:grid;place-items:center;border-radius:3px;
  background:radial-gradient(70% 70% at 50% 40%,var(--glow,rgba(255,255,255,.05)),transparent 75%),#0C0B09;
  box-shadow:inset 0 0 0 1px #000,inset 0 0 12px rgba(0,0,0,.9),0 0 0 1px var(--ring,#3A332A)}
.th .ia{width:88%;height:88%}
.th.r-unique{--ring:#6E3F1D;--glow:rgba(201,121,58,.28)}.th.r-rare{--ring:#6A6231;--glow:rgba(242,228,110,.13)}.th.r-magic{--ring:#3C3C80;--glow:rgba(140,140,255,.16)}
.th-gem,.th-pas{border-radius:50%}
.th-gem{--ring:color-mix(in srgb,var(--ac),#000 20%);box-shadow:0 0 0 1px #000,0 0 0 3px var(--ring),0 0 0 4px #000,0 0 14px -3px var(--ac)}
.th-gem .gi{width:100%;height:100%;margin:0;box-shadow:none;vertical-align:0}
.th-gem .gs{width:46%;height:46%;margin:0}
.th-pas{background:#050403;box-shadow:0 0 0 1px #000,0 0 0 3px #5B5042,0 0 0 4px #000}
.th-pas.k-notable{box-shadow:0 0 0 1px #000,0 0 0 3px #9C7A3A,0 0 0 4px #000,0 0 0 5px #4C3B1C,0 0 12px -2px rgba(245,196,81,.35)}
.th-pas.k-keystone{box-shadow:0 0 0 1px #000,0 0 0 2px #C9A45A,0 0 0 4px #3A2C14,0 0 0 5px #C9A45A,0 0 16px -2px rgba(245,196,81,.5)}
.th-pas.k-socket{border-radius:3px}
.pi{display:block;width:100%;height:100%;border-radius:50%;background-size:cover;background-position:center}
.th-cfg::before,.th-loop::before{font:600 calc(var(--s) * .5)/1 "Segoe UI Symbol",var(--display);color:var(--gold);text-shadow:0 0 8px rgba(245,196,81,.4)}
.th-cfg{--ring:#5E4A24;background:radial-gradient(circle at 50% 40%,#2A2216,#0C0B09 75%)}
.th-cfg::before{content:"\2699"}
.th-cfg.quest::before{content:"\2756"}
.th-loop::before{content:"\21BB";color:var(--text-2)}
/* PoB slot icons are 16x16 white glyphs: tinted mask, integer scale */
.sg{display:block;width:32px;height:32px;background:var(--sgc,#8A7F6C);-webkit-mask:var(--m) center/100% no-repeat;mask:var(--m) center/100% no-repeat;image-rendering:pixelated;opacity:.85}
.r-unique .sg{--sgc:#B26A33}.r-rare .sg{--sgc:#C9BC5A}.r-magic .sg{--sgc:#7B7BE0}
/* jewels, charms, flasks: no PoB art, CSS-drawn */
.jw{display:block;width:56%;height:56%;clip-path:polygon(50% 0,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%);
  background:radial-gradient(circle at 36% 28%,rgba(255,255,255,.9),transparent 22%),linear-gradient(150deg,color-mix(in srgb,var(--jc),#fff 30%),var(--jc) 45%,color-mix(in srgb,var(--jc),#000 55%));filter:drop-shadow(0 0 5px var(--jc))}
.jw-emerald{--jc:#2FA35A}.jw-sapphire{--jc:#3D6FE0}.jw-ruby{--jc:#D0383C}.jw-diamond{--jc:#CFE0EE}.jw-other{--jc:#C9A04A}
.vial{position:relative;display:block;width:38%;height:62%;margin-top:12%;border-radius:30% 30% 40% 40%/18% 18% 30% 30%;border:1px solid rgba(255,255,255,.35);
  background:linear-gradient(transparent 32%,var(--vc) 32%,color-mix(in srgb,var(--vc),#000 50%));box-shadow:0 0 8px -1px var(--vc)}
.vial::before{content:"";position:absolute;left:28%;right:28%;top:-22%;height:22%;background:#6B5A3C;border-radius:2px 2px 0 0}
.vial.life{--vc:#C8363A}.vial.mana{--vc:#3E62D6}.vial.charm{--vc:#C9A04A}

/* ---------- ranked list ---------- */
.list{background:var(--noise),linear-gradient(180deg,rgba(29,25,19,.75),rgba(20,18,15,.6));box-shadow:var(--bevel);border:1px solid #000;border-top:0}
.c-name.has-th{display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;align-items:center}
.c-name.has-th>.th{grid-row:1/span 2}
.row{min-height:56px}
.row:nth-child(even):not(.sel){background:rgba(255,255,255,.012)}
.row:hover{background:linear-gradient(90deg,rgba(245,196,81,.05),transparent 60%)}
.c-rank{font-size:15px;color:#8A7A5A}

/* ---------- top 3 hero cards ---------- */
.top{background:var(--noise),linear-gradient(180deg,#201B14,#15120E);box-shadow:var(--bevel),0 0 0 1px #000,0 16px 30px -18px rgba(0,0,0,.9)}
.top-head{gap:12px;padding:12px 18px 11px;background:linear-gradient(180deg,rgba(245,196,81,.12),rgba(245,196,81,.02))}
.top-head>.th{--s:40px}
.top-head .top-label{font-size:19px}
.top .metric-name{font-size:14.5px}
.top-sides.with-items,.top-sides.with-gems{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-top:14px}
.top-sides.with-items>:not(.iside),.top-sides.with-gems>:not(.gside){grid-column:1/-1}
.iside{position:relative;display:flex;flex-direction:column;align-items:stretch;min-width:0;border:1px solid #000;border-radius:2px;overflow:hidden;
  background:var(--noise),radial-gradient(75% 65% at 50% 42%,var(--glow,rgba(255,255,255,.04)),transparent 78%),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.iside.r-unique{--glow:rgba(201,121,58,.26)}.iside.r-rare{--glow:rgba(242,228,110,.12)}.iside.r-magic{--glow:rgba(140,140,255,.14)}
.iside>.side-k{position:absolute;left:9px;top:6px;font:600 12.5px var(--display);font-variant:small-caps;letter-spacing:.06em;color:#A89B80;z-index:1}
.iside-art{display:flex;gap:6px;align-items:center;justify-content:center;height:150px;padding:22px 10px 6px}
.iside-art .ia{width:150px;height:118px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.85))}
.iside-art.n2 .ia{width:46%}
.iside-art .th{--s:84px;background:transparent;box-shadow:none}
.iside-art .th .sg{width:64px;height:64px;opacity:.5}
.iside-art .th .jw{width:60%;height:60%}
.iside>.side-v{display:block;text-align:center;min-height:48px;padding:13px 40px 11px;font:600 16px/1.2 var(--display);font-variant:small-caps;letter-spacing:.02em;color:var(--text)}
.iside>.side-v .ix{font:inherit}
.iside.r-white>.side-v,.iside.r-none>.side-v{color:var(--text-2)}
.iside-empty{color:#6F675A;font:italic 13px var(--font);margin-top:4px}
/* gem sides: skill panel */
.gside{display:block;position:relative;min-width:0;padding:30px 12px 12px;border:1px solid #000;border-radius:2px;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.gside>.side-k{position:absolute;left:9px;top:6px;font:600 12.5px var(--display);font-variant:small-caps;letter-spacing:.06em;color:#A89B80}
.gside>.side-v{display:block}
.skp{display:flex;flex-direction:column;gap:6px;font-size:13.5px}
.skp .gx{display:flex;align-items:center;white-space:normal}
.skp .gx.act{font:600 15.5px/1.2 var(--display);font-variant:small-caps;letter-spacing:.02em;color:var(--gold-hi);margin-bottom:4px}
.skp .gx.act .gi,.skp .gx.act .gs{width:40px;height:40px;margin-right:12px}
.skp .gx.sup{position:relative;margin-left:19px;padding-left:22px;color:var(--text-2)}
.skp .gx.sup::before{content:"";position:absolute;left:0;top:-9px;bottom:50%;width:12px;border-left:2px solid #5A4C33;border-bottom:2px solid #5A4C33;border-bottom-left-radius:4px}
.skp .gx.sup .gs{width:13px;height:13px}
.skp .cm{display:none}
.skp-none{color:#6F675A;font-style:italic;display:grid;place-items:center;min-height:80px}
.skp-none::before{content:"";width:40px;height:40px;border-radius:50%;margin-bottom:6px;background:radial-gradient(circle,#0A0908 55%,#1E1A14);box-shadow:0 0 0 1px #000,0 0 0 3px #3A332A,0 0 0 4px #000}
/* top mods as a tooltip block */
.top-mods{position:relative;padding:12px 12px 10px;background:rgba(5,4,3,.7);border:1px solid #000;box-shadow:inset 0 0 0 1px #2A251D;color:var(--mod-blue);gap:4px}
.top-mods::before{content:"";position:absolute;left:10%;right:10%;top:-1px;height:8px;background:var(--sep-top,none) center/100% 100% no-repeat}
.top-mods li::before{background:#5A4C33}
.mod-k{color:#6F675A}
.mod-who{color:#A89B80}
.mod-who.you{color:#7FB8B0}

/* ---------- panel ---------- */
.panel{background:var(--noise),linear-gradient(180deg,#1C1813,#12100D)}
.p-head{align-items:center;gap:18px}
.p-head>.th{--s:60px}
.p-head>.th .sg{width:48px;height:48px}
.p-metrics{background:var(--noise),#100E0B;box-shadow:var(--bevel);border-color:#000}
/* in-game item tooltip */
.tt{background:rgba(4,3,2,.96);border:1px solid color-mix(in srgb,var(--tone),#000 25%);box-shadow:0 0 0 1px #000,0 14px 30px -14px rgba(0,0,0,.9);color:var(--mod-blue)}
.tt.r-unique{--tone:#AF6025;--name:#D08540}.tt.r-rare{--tone:#C8B85A;--name:#FFFF77}.tt.r-magic{--tone:#6A6AD8;--name:#9A9AFF}.tt.r-normal,.tt.r-white{--tone:#8A8A8A;--name:#E0E0E0}
.tt-slot{background:#0A0907;font-size:11.5px;color:#7D7466;letter-spacing:.02em}
.tt-art{height:132px;display:grid;place-items:center;background:radial-gradient(55% 70% at 50% 55%,color-mix(in srgb,var(--tone),transparent 72%),transparent 80%),#080706;border-bottom:1px solid #000}
.tt-art .ia{width:120px;height:118px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.9))}
.tt-art .th{--s:96px;background:transparent;box-shadow:none}
.tt-art .th .sg{width:64px;height:64px;opacity:.55}
.tt-head{min-height:62px;padding:8px 52px;display:flex;flex-direction:column;justify-content:center;border-bottom:0;background-color:#000}
.tt-head::before,.tt-head::after{display:none}
.tt.r-magic .tt-head,.tt.r-normal .tt-head{min-height:42px}
.tt-name,.tt-base{color:var(--name);text-shadow:0 1px 2px #000,0 0 10px rgba(0,0,0,.8)}
.tt-name{font-size:18.5px}
.tt-base{font-size:16px;font-weight:600}
.tt-mod{color:var(--mod-blue)}
.tt-mod.imp{color:var(--mod-imp)}
.tt-mod.same{opacity:.5}
.tt-corrupt{color:#D20000;font-weight:600;letter-spacing:.02em}
.tt-empty{padding:12px 10px 26px}
.cmp-cap{font-size:15px;color:#A89B80}
/* gem lists in the panel */
.p-sides ul.skp{list-style:none;padding:12px 12px 12px 12px;margin:0;border:1px solid #000;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 24px rgba(0,0,0,.8)}
.p-sides ul.skp li{display:flex;align-items:center}
.p-sides ul.skp li.act{font:600 16.5px/1.2 var(--display);font-variant:small-caps;color:var(--gold-hi);margin-bottom:6px}
.p-sides ul.skp li.act .gi,.p-sides ul.skp li.act .gs{width:44px;height:44px;margin-right:14px}
.p-sides ul.skp li.sup{position:relative;margin-left:21px;padding:2px 0 2px 24px;color:var(--text-2)}
.p-sides ul.skp li.sup::before{content:"";position:absolute;left:0;top:-10px;bottom:50%;width:14px;border-left:2px solid #5A4C33;border-bottom:2px solid #5A4C33;border-bottom-left-radius:4px}
.p-sides ul.skp li.sup .gs{width:14px;height:14px}
.p-sides .gx{display:inline-flex;align-items:center}
/* passive card (tree entries) */
.pas-card{display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:center;padding:14px 16px;border:1px solid #000;background:var(--noise),radial-gradient(60% 120% at 0 50%,rgba(245,196,81,.08),transparent 70%),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920,inset 0 0 30px rgba(0,0,0,.8)}
.pas-card>.th{--s:84px}
.pas-head{min-height:54px;padding:6px 60px;display:flex;flex-direction:column;justify-content:center;text-align:center}
.pas-name{font:600 19px/1.2 var(--display);font-variant:small-caps;letter-spacing:.03em;color:#E8D9B0;text-shadow:0 1px 2px #000}
.pas-kind{font-size:12px;color:#A89B80;letter-spacing:.04em}
/* config: two plaques */
.p-sides.cfg>div{padding:10px 14px;border:1px solid #000;background:var(--noise),#0E0C0A;box-shadow:inset 0 0 0 1px #2F2920}
.p-sides.cfg ul{list-style:none;padding:0;color:var(--mod-blue)}
.p-sides.cfg li.unset{color:#6F675A;font-style:italic}

/* ---------- folds ---------- */
.fold summary{padding:14px 8px;background:linear-gradient(90deg,rgba(245,196,81,.05),transparent 50%)}
.fold-ico{flex:none;width:30px;height:30px;display:grid;place-items:center}
.fold-ico .th{--s:28px}
.fold-ico .th::before{font-size:15px}
.fold-body{padding:6px 8px 26px}
.fold-body .tbl-wrap{border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D,inset 0 0 30px rgba(0,0,0,.6)}
.fold-body .tbl th{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:#A89B80;border-bottom-color:var(--gold-line);background:rgba(245,196,81,.04)}
.fold-body .tbl tbody tr:nth-child(even) td{background:rgba(255,255,255,.015)}
.fold-body .tbl td .th{--s:24px;display:inline-grid;vertical-align:-7px;margin-right:10px}
.fold-body .tbl td .gi{width:20px;height:20px;vertical-align:-5px}
.cl-kind{display:inline-block;font-size:11.5px;line-height:1.3;padding:0 6px;margin-right:2px;border-radius:2px;border:1px solid #3A332A;background:#0E0C0A;color:#A89B80}
.cl-kind.k-tree,.cl-kind.k-ascendancy{color:#D9C27A;border-color:#5A4C2A}
.cl-kind.k-item,.cl-kind.k-jewel,.cl-kind.k-anoint{color:#D08540;border-color:#5A3A20}
.cl-kind.k-skill-group,.cl-kind.k-support,.cl-kind.k-gem-level{color:#62C3BC;border-color:#24504C}
.cl-kind.k-config{color:#9A9AFF;border-color:#33336A}
.attention{background:var(--noise),var(--caution-bg)}
/* ---------- fixes / polish pass 2 ---------- */
.who-skill{display:flex;align-items:center}
.who-skill .gx{display:inline-flex;align-items:center}
.who-skill .gi{width:58px;height:58px;margin-right:16px;vertical-align:0;box-shadow:0 0 0 1px #000,0 0 0 3px #8A6D2C,0 0 0 4px #000,0 0 22px -2px var(--gold-glow)}
.gside>.side-v.skp-none{display:grid}
.iside .ix.r-unique{color:#E8975A}
.iside>.side-v,.tt-name,.tt-base{text-shadow:0 1px 2px #000,0 0 8px #000,0 0 14px rgba(0,0,0,.9)}
.r-none .sg,.iside.r-none .sg{--sgc:#5E574C}
.summary .tbl-wrap{border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D,inset 0 0 30px rgba(0,0,0,.6)}
.summary .tbl th{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:#A89B80;border-bottom-color:var(--gold-line)}
.cl-kind.k-attribute,.cl-kind.k-weapon-set-node{color:#D9C27A;border-color:#5A4C2A}
.fold-body>.md-list{list-style:none;padding:12px 16px;border:1px solid #000;background:var(--noise),rgba(14,12,10,.85);box-shadow:inset 0 0 0 1px #2A251D}
.fold-body>.md-list li{position:relative;padding:2px 0 2px 16px}
.fold-body>.md-list li::before{content:"";position:absolute;left:2px;top:.75em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold-line)}
.iside>.side-v{flex:1}
.top .skp .gx.act{font-size:17px}
.top .skp .gx.act .gi,.top .skp .gx.act .gs{width:68px;height:68px;margin-right:14px}
.top .skp .gx.sup{margin-left:33px;font-size:14px}
.top .skp .gx.sup::before{top:-12px}
.top .skp{gap:8px}
.c-name.has-th>.th-gem~.row-name>.gx.act:first-child>.gi{display:none}

/* ================= v3 ================= */
/* passive nodes: icon clipped to the hole of the game's own frame (PoB2 tree sheets, allocated state) */
/* the frame fits the thumb box (same box as item and gem thumbs); the icon shrinks into the frame's hole */
.th-pas{--pf:var(--pf-normal);--pi:62%;border-radius:50%;box-shadow:none;background:radial-gradient(circle closest-side,#0A0806 calc(var(--pi) + 2%),transparent calc(var(--pi) + 5%))}
.th-pas.k-notable{--pf:var(--pf-notable);--pi:50%}
.th-pas.k-keystone{--pf:var(--pf-keystone);--pi:48%}
.th-pas.k-socket{--pf:var(--pf-socket);--pi:58%;border-radius:50%}
.th-pas::after{content:"";position:absolute;inset:0;background:var(--pf) center/contain no-repeat;pointer-events:none}
.th-pas .pi{width:var(--pi);height:var(--pi)}
.pas-card>.th-pas{--s:112px}
/* empty slot the report names (an off-hand next to a two-handed weapon is omitted instead) */
.slot-empty{display:grid;place-items:center;align-content:center;gap:6px;width:92px;height:112px;border:1px dashed #5E5241;border-radius:3px;
  background:repeating-linear-gradient(135deg,rgba(255,255,255,.018) 0 6px,transparent 6px 12px),#090807;box-shadow:inset 0 0 0 3px #090807,inset 0 0 20px rgba(0,0,0,.9)}
.slot-empty .sg{width:32px;height:32px;--sgc:#6A604F;opacity:.6}
.slot-empty .se-l{font:600 11.5px/1.25 var(--display);font-variant:small-caps;letter-spacing:.05em;color:#857A68;text-align:center;padding:0 6px}
.slot-empty .se-l::before{content:"Empty";display:block;color:#A89B80}
.slot-empty .se-l::after{content:attr(data-s)}
.tt-art .slot-empty{height:100px}
/* top-3 gem card: the socket panel grows to the card height, game gem backdrop */
.top-sides.with-gems{flex:1;align-items:stretch}
.top .gside{display:flex;flex-direction:column;justify-content:center;padding:34px 10px 18px;
  background:linear-gradient(180deg,rgba(14,12,10,.2),#0E0C0A 85%),var(--gem-bg) center 30%/150% auto no-repeat,var(--noise),#0E0C0A}
.top .gside>.side-v.skp{align-items:stretch}
.top .skp .gx.act{flex-direction:column;text-align:center;justify-content:center;margin-bottom:14px;font-size:19px}
.top .skp .gx.act .gi,.top .skp .gx.act .gs{width:104px;height:104px;margin:0 0 10px;filter:drop-shadow(0 0 14px color-mix(in srgb,var(--ac,#888),transparent 50%))}
.top .skp .gx.sup{margin-left:6px;padding:5px 0 5px 24px;font-size:14px;border-bottom:1px solid rgba(255,255,255,.03)}
.top .skp .gx.sup .gi,.top .skp .gx.sup .gs{width:24px;height:24px;margin-right:8px}
.top .skp .gx.sup::before{top:-14px;width:16px}
.skp .gx.sup .gi{width:18px;height:18px;margin-right:6px}
.p-sides ul.skp li.sup .gi{width:22px;height:22px;margin-right:8px}
.top .gside>.side-v.skp-none{flex:1}
.top .skp-none::before{width:104px;height:104px}
.top .gside>.side-v.skp-none{align-content:center;gap:10px}
/* config / quest / loop markers: no game art exists; the glyph sits in the game's own small-passive frame */
.th-cfg,.th-loop{border-radius:50%;box-shadow:none;background:radial-gradient(circle closest-side,#15110C 69%,transparent 71%)}
.th-cfg::after,.th-loop::after{content:"";position:absolute;inset:0;background:var(--pf-normal) center/contain no-repeat;pointer-events:none}
.th-cfg::before,.th-loop::before{font-size:calc(var(--s) * .38)}
.gi.gi-sup{background-size:contain;background-repeat:no-repeat;border-radius:0;box-shadow:none;filter:drop-shadow(0 1px 2px #000)}
.th-gem .gi.gi-sup{width:82%;height:82%}
/* ================= product port: maintainer fixes, fallbacks, scale ================= */
/* item tooltip properties (game order, built in item-tooltip.ts): grey label, white value, blue when raised */
.tt-props,.tt-req{font-size:14px}
.tt-slot.tt-dup{display:none}
.tt-art{position:relative}
.tt-sockets{position:absolute;right:10px;bottom:8px;display:flex;gap:5px}
.tt-sockets i{width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#3A332A,#0B0907 70%);box-shadow:0 0 0 1px #000,0 0 0 2px #6B5430,inset 0 1px 2px rgba(0,0,0,.9)}
/* mod kinds in their game colour (no tags); the differing-mod highlight stays */
.tt .tt-mod.m-enchant,.tt .tt-mod.m-crafted{color:#B4B4FF}
.tt .tt-mod.m-rune{color:#CDA669}
.tt .tt-mod.m-fractured{color:#A29162}
.tt .tt-mod.m-desecrated{color:#D9A86A}
.tt .tt-mod.m-mutated{color:#C88CE6}
/* no art shipped (or none for this report): the v2 CSS rings and glyph plates stand in for the game frames */
.art-off .th-pas{background:#050403;box-shadow:0 0 0 1px #000,0 0 0 3px #5B5042,0 0 0 4px #000}
.art-off .th-pas.k-notable{box-shadow:0 0 0 1px #000,0 0 0 3px #9C7A3A,0 0 0 4px #000,0 0 12px -2px rgba(245,196,81,.35)}
.art-off .th-pas.k-keystone{box-shadow:0 0 0 1px #000,0 0 0 2px #C9A45A,0 0 0 4px #3A2C14,0 0 0 5px #C9A45A}
.art-off .th-pas:not(:has(.pi))::before{content:"";position:absolute;inset:30%;border-radius:50%;background:radial-gradient(circle at 40% 35%,#E8D9B0,#8A6D2C 60%,#3A2C14)}
.art-off .th-cfg,.art-off .th-loop{box-shadow:0 0 0 1px #000,0 0 0 2px #5E4A24,0 0 0 3px #000}
/* an item with neither art nor a slot glyph: a gem-cut plate in its rarity colour */
.ph{display:block;width:44%;height:44%;transform:rotate(45deg);border:2px solid var(--phc,#8A7F6C);background:radial-gradient(circle at 35% 35%,color-mix(in srgb,var(--phc,#8A7F6C),#fff 35%),color-mix(in srgb,var(--phc,#8A7F6C),#000 55%));box-shadow:0 0 10px -2px var(--phc,#8A7F6C)}
.r-unique .ph{--phc:#C9793A}.r-rare .ph{--phc:#E0D060}.r-magic .ph{--phc:#8C8CFF}
/* everything ~16 % larger on wide screens (the approved v3 sizes read small at 1920 px); narrower
   screens keep more columns of room instead (at 1536 px a 1.16 zoom squeezed the ranked names) */
@media (min-width:1800px){html{zoom:1.16}.panel{width:clamp(560px,40vw,820px)}}
@media (min-width:1600px) and (max-width:1799px){html{zoom:1.08}}
/* ================= ui audit: stored resolution, inline icons ================= */
/* --z mirrors the page zoom above, so calc(N px / var(--z)) is N screen pixels on a 1x screen */
:root{--z:1}
@media (min-width:1800px){:root{--z:1.16}}
@media (min-width:1600px) and (max-width:1799px){:root{--z:1.08}}
/* game art is never drawn above its stored size (--nw/--nh, written per image by html-art.ts) on a 1x screen;
   a capped image stays centred in its box (thumbs are grids, art boxes centre their content) */
.ia,.gi,.pi{max-width:calc(var(--nw,9999px) / var(--z));max-height:calc(var(--nh,9999px) / var(--z))}
/* skill icons fill their round socket at their own scale (118 % zoomed them past the stored pixels) */
.gi{background-size:cover}
.gi.gi-sup{background-size:contain}
/* top-3 skill card: the active skill at the skill icon's stored size (88 px game 4k icon), its empty twin alike */
.top .skp .gx.act .gi,.top .skp .gx.act .gs,.top .skp-none::before{width:calc(88px / var(--z));height:calc(88px / var(--z))}
.top .gside{background-size:auto,min(150%,calc(var(--gem-bg-w,9999px) / var(--z))) auto,auto}
/* passive card: the frame at most at its stored size (PoB2 frames: 96 / 128 / 160 px) */
.pas-card>.th-pas{--s:min(112px,calc(var(--pfw,9999px) / var(--z)));--pfw:var(--pf-normal-w)}
.pas-card>.th-pas.k-notable{--pfw:var(--pf-notable-w)}
.pas-card>.th-pas.k-keystone{--pfw:var(--pf-keystone-w)}
.pas-card>.th-pas.k-socket{--pfw:var(--pf-socket-w)}
/* the separator over a top card's mods keeps the game image's width instead of stretching it */
.top-mods::before{left:50%;right:auto;width:min(80%,calc(364px / var(--z)));transform:translateX(-50%)}
/* wrapped text keeps more than one word on its last line (mods, flags, the long gem-set keys) */
.top-mods li,.tt-mod,.chip,.p-tag,.p-lines li,.p-sides li,.cl-text{text-wrap:pretty}
.gw,.chip .nb{white-space:nowrap}
/* PoB2's 16 px slot glyphs stay at whole-pixel multiples (2x, 3x, 4x) whatever the page zoom */
.sg,.slot-empty .sg{width:calc(32px / var(--z));height:calc(32px / var(--z))}
.p-head>.th .sg{width:calc(48px / var(--z));height:calc(48px / var(--z))}
.iside-art .th .sg,.tt-art .th .sg{width:calc(64px / var(--z));height:calc(64px / var(--z))}
/* inline icons in running text: sized to the line, centred on it, even gaps on both sides. "middle" centres on
   the x-height (about 3 px below the text's middle at these sizes), so the offsets centre on the cap height (.35em) */
.gx>.gi,.gx>.gs{vertical-align:middle}
.p-sides .gx{display:inline}
.p-tag .gx>.gi,.p-lines .gx>.gi,.p-sides li .gx>.gi,.row-name .gx>.gi,.tbl td .gx>.gi{width:1.4em;height:1.4em;margin:0 .4em 0 .3em;vertical-align:-.35em}
.p-tag .gx>.gs,.p-lines .gx>.gs,.p-sides li .gx>.gs,.row-name .gx>.gs,.tbl td .gx>.gs{width:.85em;height:.85em;margin:0 .4em 0 .25em;vertical-align:-.08em}
/* passive thumbs are inline grids (their baseline comes from the icon inside): centred on the box, nudged up to the cap height */
.fold-body .tbl td .th,.th-inl{vertical-align:middle;top:-.18em}
.th-inl{--s:28px;display:inline-grid;margin-right:9px}
/* phone (<=640px): art-layer rules that sit after the base stylesheet */
@media (max-width:640px){
  .row{min-height:0}
  .c-name.has-th{grid-template-columns:36px minmax(0,1fr)}
  .top-sides.with-items,.top-sides.with-gems{grid-template-columns:minmax(0,1fr)}
  .pas-card{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center}
  .pas-head{padding:6px 12px}
  .panel{width:100vw}
}
`;R();var pn=new Set(["Aberrant Sledge","Aegis Quarterstaff","Alloy Crossbow","Alpha Talisman","Ancient Greatblade","Anima Quarterstaff","Anvil Maul","Arced Longsword","Arched Greataxe","Arcing Quarterstaff","Ashbark Talisman","Ashen Staff","Barbarous Quarterstaff","Barrier Quarterstaff","Blackfire Crossbow","Blacksmith Maul","Bladed Quarterstaff","Bladed Trap","Bleak Crossbow","Blessed Claymore","Bolting Quarterstaff","Bombard Crossbow","Broad Greatsword","Cannonade Crossbow","Ceremonial Halberd","Changeling Talisman","Chiming Staff","Cinderbark Talisman","Clamping Trap","Clay Trap","Coiled Trap","Condemned Talisman","Construct Crossbow","Corroded Longsword","Crackling Quarterstaff","Crescent Quarterstaff","Cruel Talisman","Crumbling Maul","Cultist Greathammer","Cumbrous Crossbow","Dark Staff","Dart Trap","Dedalian Crossbow","Desolate Crossbow","Disintegrating Maul","Dreaming Quarterstaff","Dyad Crossbow","Elegant Crossbow","Elegant Glaive","Ember Greataxe","Energy Blade Two Handed","Engraved Crossbow","Esoteric Crossbow","Executioner Greataxe","Familial Talisman","Fanatic Greathammer","Fang Talisman","Felled Greatclub","Fishing Rod","Flanged Greatblade","Flexed Crossbow","Forge Maul","Frenzied Talisman","Fungal Talisman","Fury Talisman","Gelid Staff","Gemini Crossbow","Giant Maul","Gothic Quarterstaff","Graceful Quarterstaff","Greatmace","Guardian Quarterstaff","Heavy Greathammer","Hefty Quarterstaff","Howling Talisman","Icicle Staff","Incense Trap","Intricate Trap","Iron Greatsword","Ironwood Greathammer","Jade Talisman","Jagged Greataxe","Keen Greatsword","Keyblade","Lead Trap","Leaden Greathammer","Light Halberd","Long Quarterstaff","Lumbering Talisman","Lunar Quarterstaff","Maji Talisman","Makeshift Crossbow","Massive Greathammer","Medallion Trap","Monument Greataxe","Nettle Talisman","Oak Greathammer","Obsidian Greatsword","Painted Crossbow","Paralysing Staff","Perching Staff","Permafrost Staff","Piercing Crossbow","Pointed Maul","Precise Greathammer","Primal Talisman","Pyrophyte Staff","Rabid Talisman","Ravenous Staff","Razor Quarterstaff","Reaching Quarterstaff","Reaping Staff","Reaver Glaive","Refined Trap","Reflecting Staff","Regalia Longsword","Rending Halberd","Rending Staff","Rippled Greatsword","Roaring Staff","Roaring Talisman","Robust Crossbow","Ruination Maul","Runeforged Bombard Crossbow","Runeforged Changeling Talisman","Runeforged Crumbling Maul","Runeforged Cultist Greathammer","Runeforged Dyad Crossbow","Runeforged Familial Talisman","Runeforged Felled Greatclub","Runeforged Forge Maul","Runeforged Leaden Greathammer","Runeforged Makeshift Crossbow","Runeforged Nettle Talisman","Runeforged Oak Greathammer","Runeforged Pointed Maul","Runeforged Studded Greatclub","Runeforged Sturdy Crossbow","Runeforged Temple Maul","Runeforged Tense Crossbow","Runeforged Vicious Talisman","Runemastered Aberrant Sledge","Runemastered Dyad Crossbow","Runemastered Familial Talisman","Runemastered Felled Greatclub","Runemastered Nettle Talisman","Runemastered Oak Greathammer","Runemastered Studded Greatclub","Runemastered Tense Crossbow","Runemastered Warding Quarterstaff","Sacred Maul","Sanctified Staff","Savage Greataxe","Shrapnel Trap","Siege Crossbow","Sinister Quarterstaff","Skullcrusher Quarterstaff","Slicing Quarterstaff","Smooth Quarterstaff","Snakewood Greathammer","Solemn Maul","Spike Trap","Spiny Talisman","Splitting Greataxe","Spriggan Staff","Steelpoint Quarterstaff","Stone Greatsword","Stout Crossbow","Striking Quarterstaff","Studded Greatclub","Sturdy Crossbow","Taut Crossbow","Tawhoan Greatclub","Temple Maul","Tense Crossbow","Thunder Talisman","Totemic Greatclub","Trarthan Cannon","Twin Crossbow","Ultra Greatsword","Urn Trap","Varnished Crossbow","Vicious Talisman","Vile Greataxe","Voltaic Staff","Voltfang Talisman","Warding Quarterstaff","Waxing Quarterstaff","Wildwood Talisman","Wingbeat Talisman","Wrapped Quarterstaff","Wyrm Quarterstaff","Zealot Greathammer"]);var oi=e=>`${e.rarity}|${e.name}|${e.base}`,Kc=["amulet","belt","body_armour","boots","bow","gloves","helmet","quiver","ring_left","ring_right","shield","weapon","weapon_2"],jc=["unique","rare","magic","white","gem"],zc=["normal","notable","keystone","socket"],qc="<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .55 0 0 0 0 .47 0 0 0 0 .36 0 0 0 .075 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",si=e=>Buffer.from(e).toString("base64");function ii(e){let t=(i,l)=>String.fromCharCode(...e.subarray(i,i+l)),n=i=>(e[i]??0)|(e[i+1]??0)<<8,o=i=>n(i)|(e[i+2]??0)<<16;if(e.length>=24&&t(1,3)==="PNG"&&t(12,4)==="IHDR"){let i=new DataView(e.buffer,e.byteOffset,e.byteLength);return[i.getUint32(16),i.getUint32(20)]}if(e.length<30||t(0,4)!=="RIFF"||t(8,4)!=="WEBP")return null;let s=t(12,4);if(s==="VP8X")return[o(24)+1,o(27)+1];if(s==="VP8 ")return[n(26)&16383,n(28)&16383];if(s==="VP8L"&&e[20]===47){let i=(e[21]??0)|(e[22]??0)<<8|(e[23]??0)<<16|(e[24]??0)<<24;return[(i&16383)+1,(i>>>14&16383)+1]}return null}var fn=e=>e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");function ai(e){return e.replace(/\s+\(near [^()]+\)$/,"")}function li(e,t){let n=e.split(`
`),o=n.indexOf(`## ${t}`);if(o<0)return[];let s=n.findIndex((i,l)=>l>o&&i.startsWith("## "));return n.slice(o+1,s<0?void 0:s)}var di=e=>e.filter(t=>t.startsWith("|")&&!/^\|[\s:|-]+\|?$/.test(t)).map(t=>t.split("|")[1]?.replace(/[*`]/g,"").trim()??""),Hc=new Set(["item","jewel","anoint","tree","ascendancy","attribute","config"]);function Vc(e,t,n){let{bases:o}=e.manifest;return t.base&&Je(o,t.base)?t.base:Je(o,t.name)?t.name:n().find(s=>new RegExp(`(?:^|\\s)${fn(s)}(?:\\s|$)`).test(t.name))??null}var ci=null;function Yc(e){return pn.has(e.base)||pn.has(e.name)?!0:e.base?!1:(ci??=[...pn].sort((t,n)=>n.length-t.length),ci.some(t=>new RegExp(`(?:^|\\s)${fn(t)}(?:\\s|$)`).test(e.name)))}function ui(e,t){let n=t.manifest,o=[],s=new Map,i=(C,$)=>`url(data:${C.endsWith(".png")?"image/png":"image/webp"};base64,${si($)})`,l=C=>{let $=t.read(C);return $?i(C,$):null},c=(C,$)=>{if(!$)return null;let F=s.get($);if(F)return F;let O=t.read($);if(!O)return null;let j=`${C}-${s.size}`;s.set($,j),o.push(`.${j}{background-image:${i($,O)}}`);let ee=ii(O);return ee&&o.push(`.${j}{--nw:${ee[0]}px;--nh:${ee[1]}px}`),j},u=C=>{let $=Je(n.frames,C);return $?l($):null},g=C=>{let $=Je(n.frames,C),F=$?t.read($):null;return F?ii(F)?.[0]??null:null},h=[`--noise:url(data:image/svg+xml;base64,${si(Buffer.from(qc))})`],y={};for(let C of jc){let $=u(`sep-${C}`);$&&h.push(`--sep-${C}:${$}`);let F=["left","right","middle"].map(O=>u(`hf-${C}-${O}`));F.every(Boolean)&&(y[C]=1,C==="white"&&(y.normal=1),o.push(`.hf-${C}${C==="white"?",.hf-normal,.hf-none":""}{background-image:${F.join(",")}}`))}for(let C of zc){let $=["left","right","middle"].map(j=>u(`hf-pas-${C}-${j}`));$.every(Boolean)&&o.push(`.hf-pas-${C}{background-image:${$.join(",")}}`);let F=u(`pf-${C}`);F&&h.push(`--pf-${C}:${F}`);let O=g(`pf-${C}`);F&&O&&h.push(`--pf-${C}-w:${O}px`)}let w={};for(let C of Kc){let $=u(`slot-${C}`);$&&(w[C]=`sl-${C}`,o.push(`.sl-${C}{--m:${$}}`))}let S=u("gem-bg");S&&h.push(`--gem-bg:${S}`);let A=g("gem-bg");S&&A&&h.push(`--gem-bg-w:${A}px`),o.unshift(`:root{${h.join(";")}}`);let _=[e.mainSkill.guide,e.mainSkill.user,...di(li(e.md,"Spirit"))];for(let C of e.rows){let $=C.category.toLowerCase();Hc.has($)||$.startsWith("weapon-set-node")||_.push(JSON.stringify(C))}let N=_.join(`
`),L={};for(let[C,$]of Object.entries(n.gems))N.includes(C)&&new RegExp(`(?<![\\w'])${fn(C)}(?![\\w'])`).test(N)&&(L[C]={a:$[0],s:$[1]===1,c:c("gi",$[2])});for(let C of Object.keys(L))Object.keys(L).some(F=>F!==C&&F.includes(C))&&!new RegExp(`(?<![\\w'])${fn(C)}(?![\\w' ]|\\s+I)`).test(N)&&delete L[C];let K=null,E=()=>(K??=Object.keys(n.bases).sort((C,$)=>$.length-C.length),K),V={},M={};for(let C of e.rows)for(let $ of[C.items?.guide??[],C.items?.user??[]])for(let F of $){let O=F.item;if(!O)continue;let j=oi(O);if(Object.hasOwn(V,j)||Object.hasOwn(M,j))continue;Yc(O)&&(M[j]=2);let ee=Vc(t,O,E),oe=ee?Je(n.bases,ee):void 0,Se=O.rarity==="UNIQUE"?Je(n.uniques,O.name):void 0,ve=c("ii",Se??oe?.[2]);ve&&(V[j]=ve)}let Z={};e.rows.forEach((C,$)=>{for(let F of["guide","user"]){let O=C.items?.[F]??[];O.forEach((j,ee)=>{if(j.item||!/weapon 2/i.test(j.slot))return;let oe=/swap/i.test(j.slot),Se=O.find(ve=>ve.item&&/weapon 1/i.test(ve.slot)&&/swap/i.test(ve.slot)===oe);Se?.item&&M[oi(Se.item)]===2&&(Z[`${$}|${F}|${ee}`]=1)})}});let fe=e.rows.map(C=>[/^node:(\d+)$/.exec(C.key)?.[1],ai(C.name)]).filter(C=>!!C[0]),ce=(C,$)=>Je(n.passives,C)?.find(F=>F[3].split(" ").includes($)),be=C=>fe.filter(([$,F])=>ce($,C)?.[0]===F).length,ie=[...n.trees].sort((C,$)=>be($)-be(C)||($===e.treeVersion?1:0)-(C===e.treeVersion?1:0)),me={},x=C=>{if(Object.hasOwn(me,C))return;let $=ie.find(O=>ce(C,O)),F=$&&ce(C,$);F&&(me[C]={c:c("pn",F[2]),k:F[1],n:F[0]})},Y=null,ue=C=>{if(!Y){Y=new Map;let $=O=>(O[1]==="notable"||O[1]==="keystone"?2:0)+ie.length-Math.min(...O[3].split(" ").map(j=>ie.indexOf(j))),F=new Map;for(let[O,j]of Object.entries(n.passives))for(let ee of j){let oe=$(ee);(F.get(ee[0])??-1)<oe&&(F.set(ee[0],oe),Y.set(ee[0],O))}}return Y.get(C)},Be=new Set(di(li(e.md,"Tree")));for(let C of e.rows){let $=/^node:(\d+)$/.exec(C.key);$?.[1]&&x($[1]);for(let F of[...C.detail.guide??[],...C.detail.user??[]])Be.add(F.replace(/\s*\(\d+ nodes?\)\s*$/,"").trim())}let Oe={};for(let C of Be){let $=ue(ai(C));$&&(x($),Object.hasOwn(me,$)&&(Oe[C]=$))}let he=Object.values(me).find(C=>C.k==="notable"&&C.c)?.c??null,ae=JSON.stringify({gems:L,items:V,hands:M,no2h:Z,tree:me,treeNames:Oe,foldTree:he,slots:w,frames:y}).replace(/</g,"\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");return`<style>${ri}
${o.join(`
`)}</style>
<script type="application/json" id="poe2gc-icons">${ae}<\/script>
<script>${ni}<\/script>
`}R();var pi=String.raw`
(() => {
  "use strict";
  const DATA = JSON.parse(document.getElementById("poe2gc-data").textContent);
  const ROWS = DATA.rows;
  const KEY = DATA.storageKey;
  const root = document.querySelector("main");
  const rowEls = [...root.querySelectorAll(".row")];
  const topEls = [...root.querySelectorAll(".top, .vcard")];
  const panel = document.querySelector(".panel");
  const scrim = document.querySelector(".scrim");
  const pBody = panel.querySelector(".p-body");
  const list = root.querySelector(".list");
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let selIdx = -1;
  let openRow = null;
  let lastFocus = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // done state: one Set per report, key derived from the report (guide + user identity)
  function loadDone() { try { return new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return new Set(); } }
  function saveDone(set) { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch {} }
  function syncDone() {
    const set = loadDone();
    for (const inp of document.querySelectorAll("input[data-done]")) inp.checked = set.has(inp.dataset.done);
    for (const el of [...rowEls, ...topEls]) el.classList.toggle("done", set.has(ROWS[+el.dataset.i].id));
    const p = root.querySelector(".progress-n");
    if (p) p.textContent = ROWS.filter((r) => set.has(r.id)).length;
    const c = document.querySelector(".cl-progress");
    if (c) c.textContent = document.querySelectorAll(".checklist input:checked").length;
  }
  function toggleDone(id, on) {
    const set = loadDone();
    if (on === undefined ? !set.has(id) : on) set.add(id); else set.delete(id);
    saveDone(set);
    syncDone();
  }
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("input[data-done]")) toggleDone(t.dataset.done, t.checked);
  });
  document.addEventListener("click", (e) => { if (e.target.closest(".done-toggle")) e.stopPropagation(); }, true);
  window.addEventListener("storage", (e) => { if (e.key === KEY) syncDone(); });
  syncDone();

  // bars grow in once
  document.documentElement.classList.remove("no-js");
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("grown")));

  // filters + search
  const empty = document.createElement("p");
  empty.className = "list-empty";
  empty.textContent = "No difference matches this filter. Clear the search or pick All.";
  empty.hidden = true;
  if (list) list.after(empty);
  const search = root.querySelector(".search-input");
  const filters = [...root.querySelectorAll(".filter")];
  const TOP_N = 10;
  const more = document.createElement("button");
  more.type = "button";
  more.className = "more";
  more.hidden = true;
  if (list) list.after(more);
  const sortBtns = [...root.querySelectorAll(".sort-btn")];
  let expanded = false;
  let sortKey = "";
  let sortDir = 0;
  function visibleRows() { return rowEls.filter((r) => !r.hidden); }
  // filter + search first, then the top-N cut over the (sorted) matches; rows are only ever hidden, never removed
  function applyFilter() {
    const on = filters.find((b) => b.classList.contains("on"));
    const f = on ? on.dataset.filter : "all";
    const q = search ? search.value.trim().toLowerCase() : "";
    let n = 0;
    for (const r of rowEls) {
      const ok = (f === "all" || r.dataset.type.split(" ").includes(f)) && (!q || r.dataset.search.includes(q));
      if (ok) n++;
      r.hidden = !ok || (!expanded && n > TOP_N);
    }
    const hiddenByCut = Math.max(0, n - TOP_N);
    {
      more.hidden = hiddenByCut === 0;
      more.setAttribute("aria-expanded", String(expanded));
      more.textContent = expanded ? "Show top " + TOP_N : "Show all " + n;
    }
    empty.hidden = n > 0 || rowEls.length === 0;
    setSel(-1);
  }
  // sort the full list, then the cut applies on the new order; no key = the report's own order
  function applySort() {
    const sorted = rowEls.slice().sort((a, b) => sortKey && sortDir
      ? sortDir * ((parseFloat(a.dataset[sortKey]) || 0) - (parseFloat(b.dataset[sortKey]) || 0)) || +a.dataset.i - +b.dataset.i
      : +a.dataset.i - +b.dataset.i);
    rowEls.splice(0, rowEls.length, ...sorted);
    for (const r of rowEls) list.append(r);
    for (const b of sortBtns) {
      const on = b.dataset.sort === sortKey && sortDir !== 0;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("on", on);
      b.querySelector(".sort-dir").textContent = on ? (sortDir < 0 ? " \u2193" : " \u2191") : "";
    }
    applyFilter();
  }
  for (const b of sortBtns) b.addEventListener("click", () => {
    // click cycles: biggest first, smallest first, back to the report order
    if (sortKey !== b.dataset.sort) { sortKey = b.dataset.sort; sortDir = -1; }
    else if (sortDir === -1) sortDir = 1;
    else { sortKey = ""; sortDir = 0; }
    applySort();
  });
  more.addEventListener("click", () => { expanded = !expanded; applyFilter(); });
  for (const b of filters) b.addEventListener("click", () => {
    for (const x of filters) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }
    applyFilter();
  });
  if (search) search.addEventListener("input", applyFilter);
  if (list) applyFilter();
  for (const r of rowEls) r.addEventListener("click", () => { setSel(visibleRows().indexOf(r)); openPanel(+r.dataset.i, r); });
  for (const t of topEls) {
    t.addEventListener("click", () => openPanel(+t.dataset.i, t));
    t.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === t) { e.preventDefault(); openPanel(+t.dataset.i, t); } });
  }

  // "Yours is better": collapsed behind its header (with the count) until clicked; config group stays open
  for (const g of root.querySelectorAll(".vg-keep")) {
    const head = g.querySelector(".vg-head");
    const grid = g.querySelector(".vg-grid");
    if (!head || !grid) continue;
    const n = grid.querySelectorAll(".vcard").length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vg-toggle";
    btn.setAttribute("aria-expanded", "false");
    const set = (open) => {
      grid.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = (open ? "Hide " : "Show ") + n + (n === 1 ? " entry" : " entries");
    };
    btn.addEventListener("click", () => set(grid.hidden));
    head.append(btn);
    set(false);
  }

  function setSel(i) {
    const rows = visibleRows();
    for (const r of rowEls) r.classList.remove("sel");
    selIdx = Math.max(-1, Math.min(i, rows.length - 1));
    if (selIdx >= 0) {
      const r = rows[selIdx];
      r.classList.add("sel");
      r.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
      if (openRow !== null) openPanel(+r.dataset.i);
    }
  }

  // detail panel
  function cls(v) { return v > 0 ? "gain" : v < 0 ? "loss" : "flat"; }
  // thin framed bar under the number: bevelled frame, end caps and a textured fill (no flat colour)
  function bar(v, label) {
    const w = Math.min(50, (Math.abs(v) / DATA.maxAbs) * 50);
    return '<span class="dbar dbar-lg" aria-hidden="true"><span class="dbar-cap l"></span><span class="dbar-cap r"></span><span class="dbar-fill ' + (v >= 0 ? "pos" : "neg") + " " + cls(parseFloat(label)) + '" style="--w:' + w.toFixed(3) + '%"></span></span>';
  }
  // game tooltip order (laid out by item-tooltip.ts): class, Quality, defences, Item Level | Requires | runes + implicits | explicits
  function tooltip(side, other) {
    const it = side.item;
    if (!it) return '<div class="tt"><div class="tt-slot">' + esc(side.slot) + '</div><div class="tt-empty">Empty slot</div></div>';
    const otherSet = new Set(other.flatMap((o) => (o.item ? [...o.item.runeMods, ...o.item.implicits, ...o.item.explicits].map((m) => m.norm) : [])));
    // rune, enchant, fractured... mods in the game's colour for that kind instead of a tag
    const mods = (xs, kind) => xs.map((m) => '<div class="tt-mod ' + kind + (otherSet.has(m.norm) ? " same" : " diff") +
      m.badges.map((b) => " m-" + esc(b)).join("") + '"' + (m.badges.length ? ' title="' + esc(m.badges.join(", ")) + '"' : "") + ">" + esc(m.text) + "</div>").join("");
    const prop = (p) => '<div class="tt-p"><span class="tt-pk">' + esc(p[0]) + ':</span> <span class="tt-pv' + (p[2] ? " aug" : "") + '">' + esc(p[1]) + "</span></div>";
    const blocks = [];
    const props = (it.cls ? '<div class="tt-cls">' + esc(it.cls) + "</div>" : "") + it.props.map(prop).join("");
    if (props) blocks.push('<div class="tt-props">' + props + "</div>");
    if (it.req) blocks.push('<div class="tt-req"><span class="tt-pk">Requires:</span> <span class="tt-pv">' + esc(it.req) + "</span></div>");
    if (it.runeMods.length || it.implicits.length) blocks.push('<div class="tt-mods tt-imps">' + mods(it.runeMods, "rn") + mods(it.implicits, "imp") + "</div>");
    if (it.explicits.length) blocks.push('<div class="tt-mods">' + mods(it.explicits, "exp") + "</div>");
    if (it.corrupted) blocks.push('<div class="tt-corrupt">Corrupted</div>');
    return '<div class="tt r-' + esc(it.rarity.toLowerCase()) + '" data-sockets="' + it.sockets + '"><div class="tt-slot' + (it.cls && it.cls === side.slot ? " tt-dup" : "") + '">' + esc(side.slot) + "</div>" +
      '<div class="tt-head"><div class="tt-name">' + esc(it.name) + "</div>" + (it.base ? '<div class="tt-base">' + esc(it.base) + "</div>" : "") + "</div>" +
      blocks.join('<div class="tt-rule" aria-hidden="true"></div>') + "</div>";
  }
  function openPanel(i, from) {
    const r = ROWS[i];
    if (!r) return;
    if (openRow === null) lastFocus = from || document.activeElement;
    openRow = i;
    const d = r.detail;
    panel.querySelector(".p-title h2").textContent = d.label || r.name;
    panel.querySelector(".p-sub").innerHTML = "<span>Rank " + (i + 1) + " of " + ROWS.length + "</span><span>" + esc(r.category) + "</span>";
    const names = (xs) => (xs.length ? "<ul>" + xs.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : '<div class="none">(none)</div>');
    let h = '<div class="p-metrics grown">' +
      '<div class="metric ' + cls(parseFloat(r.dps)) + '"><span class="metric-name">DPS on your build</span>' + bar(r.dpsV, r.dps) + '<span class="metric-val">' + esc(r.dps) + "</span></div>" +
      '<div class="metric ' + cls(parseFloat(r.ehp)) + '"><span class="metric-name">EHP on your build</span>' + bar(r.ehpV, r.ehp) + '<span class="metric-val">' + esc(r.ehp) + "</span></div></div>";
    if (r.keepNote) h += '<div class="p-sec"><div class="p-tag p-keep">' + esc(r.keepNote) + "</div></div>";
    h += '<div class="p-sec"><h3>Difference</h3><div class="p-tag">' + esc(r.name) + "</div></div>";
    h += '<div class="p-sec p-sides"><div><h3>Guide</h3>' + names(d.guide) + "</div><div><h3>You</h3>" + names(d.user) + "</div></div>";
    if (r.items) {
      h += '<div class="p-sec"><h3>Item comparison</h3><div class="cmp"><div class="cmp-col"><span class="cmp-cap">Guide</span>' +
        r.items.guide.map((s) => tooltip(s, r.items.user)).join("") + "</div>" +
        '<div class="cmp-col"><span class="cmp-cap">You</span>' + r.items.user.map((s) => tooltip(s, r.items.guide)).join("") + "</div></div>" +
        '<div class="cmp-legend"><span><i class="lg diff"></i>Mod only on this side</span><span><i class="lg"></i>Mod on both sides (dimmed)</span></div></div>';
    } else if (d.mods && d.mods.length) {
      h += '<div class="p-sec"><h3>Mods</h3><ul class="p-mods">' + d.mods.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul></div>";
    }
    h += '<div class="p-sec"><h3>Flags</h3>' + (r.flags.length ? '<div class="chips">' + r.flags.map((f) => '<span class="chip' + (f === "illegal" ? " chip-warn" : "") + '">' + esc(f) + "</span>").join("") + "</div>" : '<div class="p-tag">No flags.</div>') + "</div>";
    if (r.checklist.length) h += '<div class="p-sec"><h3>Checklist entries</h3><ul class="p-lines">' + r.checklist.map((l) => "<li>" + esc(l) + "</li>").join("") + "</ul></div>";
    pBody.innerHTML = h;
    pBody.scrollTop = 0;
    panel.classList.add("on");
    scrim.classList.add("on");
    panel.setAttribute("aria-hidden", "false");
    for (const t of topEls) t.classList.toggle("sel", +t.dataset.i === i);
  }
  function closePanel() {
    if (openRow === null) return;
    openRow = null;
    panel.classList.remove("on");
    scrim.classList.remove("on");
    panel.setAttribute("aria-hidden", "true");
    for (const t of topEls) t.classList.remove("sel");
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  scrim.addEventListener("click", closePanel);
  panel.querySelector(".p-close").addEventListener("click", closePanel);

  // keyboard: / search, j k move, Enter open, x done, Esc close
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = e.target.matches("input[type=search], input[type=text], textarea");
    if (e.key === "Escape") {
      if (typing) { e.target.blur(); return; }
      if (openRow !== null) { closePanel(); return; }
      setSel(-1);
      return;
    }
    if (typing) {
      if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); e.target.blur(); setSel(0); }
      return;
    }
    if (e.key === "/") { e.preventDefault(); if (search) { search.focus(); search.select(); } return; }
    if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); setSel(selIdx + 1); return; }
    if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); setSel(selIdx <= 0 ? 0 : selIdx - 1); return; }
    if (e.key === "Enter" && selIdx >= 0 && !e.target.closest(".top, .vcard, summary, button, label")) {
      e.preventDefault();
      const r = visibleRows()[selIdx];
      openPanel(+r.dataset.i, r);
      return;
    }
    if (e.key === "x" && selIdx >= 0) { toggleDone(ROWS[+visibleRows()[selIdx].dataset.i].id); }
  });
})();
`;R();var fi=String.raw`
:root{
  --font:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
  --display:"Palatino Linotype","Book Antiqua",Palatino,"URW Palladio L",Georgia,serif;
  --r-s:3px;
  --ease:cubic-bezier(.2,.8,.2,1);
  --bg:#121110;--surface:#1A1815;--sunken:#211E1A;--line:#2C2823;--line-2:#3E382F;
  --text:#E8DFD0;--text-2:#BDB4A6;--muted:#938B7F;
  --gold:#F5C451;--gold-hi:#FFD36B;--gold-line:#8A6D2C;--gold-faint:rgba(245,196,81,.10);--gold-glow:rgba(245,196,81,.22);
  --gain:#AFC46A;--loss:#D8443A;--flat:#5E584F;
  --caution:#FF8F4A;--caution-bg:rgba(255,143,74,.08);--caution-line:rgba(255,143,74,.40);
  --hover:#1F1C18;--sel:#26221C;--scrim:rgba(0,0,0,.5);
  color-scheme:dark;
}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;color:var(--text);font:14px/1.5 var(--font);-webkit-font-smoothing:antialiased;
  background:radial-gradient(1400px 520px at 50% -160px,rgba(245,196,81,.06),transparent 70%),var(--bg);min-height:100vh}
code{font-family:inherit;font-size:inherit}
button{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:2px}
.num,.metric-val,.tbl td.num,.fcount,.count,.c-rank,.progress-n{font-variant-numeric:tabular-nums}

.bar{position:sticky;top:0;z-index:30;background:linear-gradient(#1A1712,#131210);border-bottom:1px solid var(--line-2);box-shadow:0 1px 0 rgba(245,196,81,.07),0 8px 24px -8px rgba(0,0,0,.6)}
.bar-in{max-width:1760px;margin:0 auto;padding:0 40px;height:60px;display:flex;align-items:center;gap:32px}
.brand{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
.brand-mark{align-self:center;width:13px;height:13px;transform:rotate(45deg);border:1px solid var(--gold-hi);background:linear-gradient(135deg,var(--gold-hi),#A8761F);box-shadow:0 0 10px var(--gold-glow)}
.brand-name{font:600 21px/1 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.brand-sub{font-size:12px;color:var(--muted)}
kbd{font:500 11px/1 var(--font);min-width:18px;height:18px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center;border-radius:3px;border:1px solid var(--line-2);border-bottom-width:2px;color:var(--gold);background:var(--sunken)}
.keys{margin-left:auto;display:flex;gap:12px;align-items:center;color:var(--muted);font-size:12.5px;white-space:nowrap}
.keys span{display:inline-flex;gap:4px;align-items:center}

main{max-width:1760px;margin:0 auto;padding:30px 40px 80px}

.head{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:48px;align-items:start;padding-bottom:24px;border-bottom:1px solid var(--line);position:relative}
.head::after{content:"";position:absolute;left:0;bottom:-4px;width:7px;height:7px;transform:rotate(45deg);background:var(--gold-line)}
.who h1{margin:0;display:flex;flex-direction:column;gap:14px;font-weight:400}
.who-skill{font:600 40px/1.05 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold);text-shadow:0 0 24px rgba(245,196,81,.18)}
.who-vs{font:400 17px/1.4 var(--font);color:var(--text-2)}
.vs{color:var(--muted);font-style:italic;font-family:var(--display)}
.basis{margin:18px 0 0;display:flex;flex-direction:column;gap:3px;font-size:13px}
.basis div{display:flex;gap:6px}
.basis dt{color:var(--muted)}
.basis dd{margin:0;color:var(--text)}
.notice{margin:16px 0 0;color:var(--muted);font-size:12px}
.tool-footer{max-width:1100px;margin:24px auto;padding:0 16px;text-align:center}
.summary{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.summary-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--text-2)}
.summary-list strong{color:var(--muted);font-weight:500}
.summary-list code{color:var(--gold);font-weight:600}
.profiles-cap{margin:8px 0 0;font:600 15px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}

.tbl-wrap{overflow-x:auto;container-type:inline-size}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{font-weight:500;color:var(--muted);text-align:left;padding:6px 10px;border-bottom:1px solid var(--line-2);white-space:nowrap}
.tbl td{padding:6px 10px;border-bottom:1px solid var(--line);vertical-align:top}
.tbl tr:last-child td{border-bottom:0}
.tbl .num{text-align:right;white-space:nowrap}
.tbl code{color:var(--text);word-break:break-word}
.tbl-profiles td,.tbl-profiles th{padding:5px 7px}
.tbl-profiles th,.tbl-profiles th.num{white-space:normal;text-wrap:balance;vertical-align:bottom}
/* one-line headers whenever the table has room for them */
@container (min-width:560px){.tbl-profiles td:first-child{white-space:nowrap}}
@container (min-width:636px){.tbl-profiles th,.tbl-profiles th.num{white-space:nowrap}}
.tbl-profiles td{color:var(--text-2)}
.tbl-profiles.hl-realistic tbody tr:nth-child(2) td{color:var(--gold);font-weight:600;background:var(--gold-faint)}

.attention{margin-top:20px;border:1px solid var(--caution-line);border-left:3px solid var(--caution);background:var(--caution-bg);border-radius:var(--r-s);padding:10px 14px;display:flex;flex-direction:column;gap:4px}
.att{margin:0;display:flex;gap:12px;align-items:baseline;font-size:13.5px}
.att-kind{flex:none;font:600 14px var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--caution);min-width:96px}
.att-text{color:var(--text)}

.block-head{display:flex;align-items:baseline;gap:16px;margin:34px 0 14px;flex-wrap:wrap}
.block-head h2{margin:0;font:600 24px/1.15 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);display:flex;gap:10px;align-items:baseline}
.count{font:500 14px var(--font);color:var(--muted);letter-spacing:0}
.block-note{margin:0;color:var(--muted);font-size:13px}
.summary-note{margin:14px 0 0;color:var(--muted);font-size:13px}
.empty{color:var(--muted)}

.top-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.top{background:linear-gradient(180deg,#1D1A16,#171512);border:1px solid var(--line-2);border-radius:var(--r-s);padding:0 0 18px;cursor:pointer;display:flex;flex-direction:column;gap:14px;transition:border-color .15s,transform .2s var(--ease),box-shadow .2s;position:relative;box-shadow:0 0 0 1px #000,0 12px 28px -18px rgba(0,0,0,.8);animation:rise .45s var(--ease) both}
.top:nth-child(2){animation-delay:.06s}
.top:nth-child(3){animation-delay:.12s}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.top:hover{border-color:var(--gold-line);transform:translateY(-2px);box-shadow:0 0 0 1px #000,0 0 22px -8px var(--gold-glow)}
.top.sel{border-color:var(--gold)}
.top-head{display:flex;align-items:center;gap:14px;padding:14px 20px 13px;background:linear-gradient(180deg,rgba(245,196,81,.09),transparent);border-bottom:1px solid var(--gold-line);position:relative}
.top-head::before,.top-head::after{content:"";position:absolute;bottom:-4px;width:7px;height:7px;transform:rotate(45deg);background:var(--gold-line)}
.top-head::before{left:-4px}
.top-head::after{right:-4px}
.top-label{margin:0;font:600 20px/1.25 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold-hi);flex:1;min-width:0;overflow-wrap:anywhere;text-wrap:balance;display:flex;align-items:center;min-height:2.5em}
/* room for two lines in every top card, so the three headers (and their corner ornaments) line up */
.top-label>.top-rank{flex:none;margin-right:.3em}
.top-label>span:last-child{min-width:0}
.top-rank{color:var(--gold);margin-right:4px}
.top-metrics,.top-sides,.top-mods,.top .chips{margin:0 20px}
.top-metrics,.p-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:6px 28px;align-items:end}
.on-build{grid-column:1/-1;font-size:12px;color:var(--muted)}
/* metric: the signed number is the hero, a thin framed bar under it (DOM order name, bar, value kept for the text) */
.metric{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"name val" "bar bar";gap:7px 10px;align-items:baseline;min-width:0}
.metric-name{grid-area:name;font:600 14px var(--display);font-variant:small-caps;letter-spacing:.06em;color:var(--text-2)}
.metric-val{grid-area:val;font:600 30px/1 var(--display);text-align:right;white-space:nowrap;letter-spacing:.01em;text-shadow:0 1px 0 #000,0 0 14px rgba(0,0,0,.9)}
.metric .dbar{grid-area:bar}
.metric .sep{display:inline-block;width:0;overflow:hidden;vertical-align:top}
.metric.gain .metric-val{color:var(--gain);text-shadow:0 1px 0 #000,0 0 12px rgba(175,196,106,.22)}
.metric.loss .metric-val{color:var(--loss);text-shadow:0 1px 0 #000,0 0 12px rgba(216,68,58,.28)}
.metric.flat .metric-val{color:var(--muted)}
.sep{color:var(--muted);font-weight:400}
.top-sides{display:flex;flex-direction:column;gap:4px;font-size:13px;padding-top:12px;border-top:1px solid var(--line)}
.side{display:grid;grid-template-columns:52px minmax(0,1fr);gap:8px}
.side-k{color:var(--muted)}
.side-v{color:var(--text);overflow-wrap:anywhere}
.top-mods{list-style:none;padding:0;display:flex;flex-direction:column;gap:3px;font-size:13px;color:#A9A9F7}
.top-mods li{padding-left:14px;position:relative}
.mods-2col{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:3px 18px;align-items:start;grid-auto-flow:row dense}
.mods-2col .m-guide{grid-column:1}
.mods-2col .m-you{grid-column:2}
.mods-2col .m-both{grid-column:1/-1}
.mods-2col .mods-cap{font-weight:600;color:var(--text-2);font-variant:small-caps;letter-spacing:.05em;padding-left:0}
.mods-2col .mods-cap::before{content:none}
.top-mods li::before{content:"";position:absolute;left:2px;top:.6em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold-line)}
.mod-k,.chips-k{color:var(--muted);font-size:12px}
.chips{position:relative;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.chip{font-size:12px;line-height:1.35;padding:2px 7px;border-radius:2px;background:var(--sunken);color:var(--text-2);border:1px solid var(--line-2);overflow-wrap:anywhere}
.chip-warn{background:var(--caution-bg);border-color:var(--caution-line);color:var(--caution);font-weight:600}
.fsep{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* bar: bevelled bronze frame with diamond end caps, centre notch, textured fill */
.dbar{position:relative;display:block;height:8px;margin:0 7px;background:linear-gradient(#050404,#14110D);border:1px solid #6B5430;box-shadow:0 0 0 1px #000,inset 0 1px 2px rgba(0,0,0,.9),0 1px 0 rgba(255,220,150,.06)}
.dbar::after{content:"";position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;margin-left:-.5px;background:#8A6D3B;box-shadow:0 0 0 1px rgba(0,0,0,.6);z-index:2}
.dbar-cap{position:absolute;top:50%;width:8px;height:8px;margin-top:-4px;transform:rotate(45deg);background:linear-gradient(135deg,#C9A45A,#5A4220);box-shadow:0 0 0 1px #000;z-index:3}
.dbar-cap.l{left:-6px}
.dbar-cap.r{right:-6px}
.dbar-fill{position:absolute;top:1px;bottom:1px;width:var(--w);transform:scaleX(0);transition:transform .7s var(--ease)}
.dbar-fill.pos{left:50%;transform-origin:left}
.dbar-fill.neg{right:50%;transform-origin:right}
.dbar-fill.gain{background:repeating-linear-gradient(115deg,rgba(255,255,255,.07) 0 2px,transparent 2px 5px),linear-gradient(180deg,#D9E39A,#8FA548 45%,#4D5E22);box-shadow:0 0 6px rgba(175,196,106,.3)}
.dbar-fill.loss{background:repeating-linear-gradient(115deg,rgba(255,255,255,.06) 0 2px,transparent 2px 5px),linear-gradient(180deg,#E8705F,#A32519 45%,#4E0B06);box-shadow:0 0 6px rgba(216,68,58,.35)}
.dbar-fill.flat{background:var(--flat)}
.grown .dbar-fill,.no-js .dbar-fill{transform:scaleX(1)}
.dbar-lg{height:8px}

.toolbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:10px}
.filters{display:flex;gap:4px;flex-wrap:wrap}
.filter{border:1px solid var(--line-2);background:var(--surface);border-radius:var(--r-s);padding:5px 12px;cursor:pointer;display:flex;gap:7px;align-items:center;color:var(--text-2);font-size:13px;transition:background .15s,border-color .15s,color .15s}
.filter:hover{border-color:var(--gold-line);color:var(--text)}
.filter.on{background:linear-gradient(#2A2418,#201C15);border-color:var(--gold-line);color:var(--gold-hi);box-shadow:inset 0 -2px 0 var(--gold)}
.fcount{font-size:11.5px;opacity:.7}
.sort{display:flex;gap:4px;align-items:center}
.sort-k{font-size:12.5px;color:var(--muted);margin-right:2px}
.sort-btn,.more,.vg-toggle{border:1px solid var(--line-2);background:var(--surface);border-radius:var(--r-s);padding:5px 12px;cursor:pointer;color:var(--text-2);font:inherit;font-size:13px;transition:background .15s,border-color .15s,color .15s}
.sort-btn:hover,.more:hover,.vg-toggle:hover{border-color:var(--gold-line);color:var(--text)}
.sort-btn.on{background:linear-gradient(#2A2418,#201C15);border-color:var(--gold-line);color:var(--gold-hi);box-shadow:inset 0 -2px 0 var(--gold)}
.no-js .sort{visibility:hidden;position:absolute;left:-9999px}
.more:not([hidden]){display:block;margin:12px auto 0}
.vg-toggle{margin-left:auto}
.vg-keep .vg-head{cursor:default}
.search{position:relative;display:flex;align-items:center;margin-left:auto}
.search-input{width:300px;height:32px;border-radius:var(--r-s);border:1px solid var(--line-2);background:#0F0E0C;color:var(--text);padding:0 34px 0 12px;font:inherit;font-size:13px;transition:border-color .15s,width .25s var(--ease),box-shadow .15s}
.search-input::placeholder{color:var(--muted)}
.search-input:focus{outline:none;border-color:var(--gold);box-shadow:0 0 0 3px var(--gold-faint);width:360px}
.search kbd{position:absolute;right:8px}
.progress{font-size:12.5px;color:var(--muted);white-space:nowrap}
.progress-n{color:var(--gold);font-weight:600}

.list-head,.row:not([hidden]){display:grid;grid-template-columns:28px 34px minmax(0,2.3fr) 112px 104px 104px minmax(0,1.5fr);gap:14px;align-items:center;padding:0 14px}
.list-head{font:600 13px var(--display);font-variant:small-caps;letter-spacing:.05em;color:var(--muted);padding-bottom:8px;border-bottom:1px solid var(--gold-line)}
.list-head>:nth-child(5),.list-head>:nth-child(6){text-align:right}
.list{list-style:none;margin:0;padding:0}
.row{min-height:48px;padding-top:7px;padding-bottom:7px;border-bottom:1px solid var(--line);cursor:pointer;position:relative;transition:background .12s}
.row:hover{background:var(--hover)}
.row.sel{background:linear-gradient(90deg,rgba(245,196,81,.10),var(--sel) 40%)}
.row.sel::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--gold);box-shadow:0 0 8px var(--gold-glow)}
.row:focus{outline:none}
.c-rank{color:var(--muted);font:600 14px var(--display);text-align:right}
.c-name{display:flex;flex-direction:column;min-width:0}
.row-name{overflow-wrap:anywhere;color:var(--text)}
.row-key{color:var(--muted);font-size:12px;overflow-wrap:anywhere}
.c-cat{color:var(--text-2);font-size:12.5px;overflow-wrap:anywhere}
.c-m{display:block;text-align:right}
.c-m .num{font:600 16px var(--display);white-space:nowrap}
.c-m.gain .num{color:var(--gain)}
.c-m.loss .num{color:var(--loss)}
.c-m.flat .num{color:var(--muted);font-weight:400}
.c-flags{position:relative;display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0;padding:4px 0}
.c-flags .chip{padding:4px 10px;max-width:100%;min-width:0}
.row.done .row-name,.row.done .c-m .num,.top.done .top-label{opacity:.45;text-decoration:line-through;text-decoration-color:var(--muted)}
.list-empty{color:var(--muted);padding:28px 14px;margin:0}

.done-toggle{display:inline-flex;cursor:pointer;position:relative}
.done-toggle input,.checklist input{position:absolute;opacity:0;pointer-events:none}
.done-box{width:16px;height:16px;border-radius:2px;border:1.5px solid var(--line-2);display:inline-grid;place-items:center;transition:background .15s,border-color .15s;flex:none;background:#0F0E0C}
.done-box::after{content:"";width:8px;height:4px;border-left:2px solid var(--bg);border-bottom:2px solid var(--bg);transform:rotate(-45deg) scale(0);margin-top:-2px;transition:transform .18s var(--ease)}
.done-toggle:hover .done-box{border-color:var(--gold-line)}
input:checked + .done-box{background:var(--gold);border-color:var(--gold);box-shadow:0 0 8px var(--gold-glow)}
input:checked + .done-box::after{transform:rotate(-45deg) scale(1)}
input:focus-visible + .done-box{outline:2px solid var(--gold);outline-offset:2px}

.folds{margin-top:40px;border-top:1px solid var(--gold-line)}
.fold{border-bottom:1px solid var(--line)}
.fold summary{list-style:none;display:flex;align-items:center;gap:14px;padding:15px 4px;cursor:pointer}
.fold summary:hover .fold-title{color:var(--gold-hi)}
.fold-title{font:600 19px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);transition:color .15s}
.fold-meta{color:var(--muted);font-size:12.5px}
.fold-chev{margin-left:auto;width:8px;height:8px;border-right:1.5px solid var(--gold-line);border-bottom:1.5px solid var(--gold-line);transform:rotate(45deg);transition:transform .2s var(--ease)}
.fold[open] .fold-chev{transform:rotate(225deg)}
.fold-body{padding:0 4px 24px;max-width:1400px}
.fold-body h4{font:600 16px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold);margin:22px 0 8px}
.md-p{color:var(--text-2);font-size:13px;margin:10px 0;white-space:pre-wrap}
.md-quote{color:var(--caution);font-size:13px;margin:10px 0}
.md-list{margin:0;padding-left:18px;font-size:13px;color:var(--text-2)}
.checklist{list-style:none;margin:0;padding:0;columns:2 560px;column-gap:40px}
.checklist li{break-inside:avoid;padding:4px 0}
.checklist label{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-size:13px;color:var(--text-2);position:relative}
.checklist .done-box{margin-top:2px}
.checklist input:checked ~ .cl-text{color:var(--muted);text-decoration:line-through}

.scrim{position:fixed;inset:0;background:var(--scrim);opacity:0;pointer-events:none;transition:opacity .2s;z-index:40}
.scrim.on{opacity:1;pointer-events:auto}
.panel{position:fixed;top:0;right:0;bottom:0;width:clamp(560px,44vw,900px);max-width:100vw;background:linear-gradient(180deg,#1B1915,#151310);border-left:1px solid var(--gold-line);box-shadow:-24px 0 48px -16px rgba(0,0,0,.7);z-index:50;transform:translateX(104%);visibility:hidden;transition:transform .32s var(--ease),visibility 0s linear .32s;display:flex;flex-direction:column}
.panel.on{transform:none;visibility:visible;transition:transform .32s var(--ease)}
.p-head{padding:22px 28px 18px;border-bottom:1px solid var(--gold-line);display:flex;gap:16px;align-items:flex-start;background:linear-gradient(180deg,rgba(245,196,81,.07),transparent)}
.p-title{flex:1;min-width:0}
.p-title h2{margin:0 0 6px;font:600 27px/1.2 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--gold-hi);overflow-wrap:anywhere}
.p-sub{display:flex;gap:12px;align-items:center;color:var(--muted);font-size:12.5px;flex-wrap:wrap}
.p-sub code{color:var(--text-2);overflow-wrap:anywhere}
.p-close{border:1px solid var(--line-2);background:var(--sunken);border-radius:var(--r-s);padding:4px 6px 4px 10px;display:flex;gap:8px;align-items:center;cursor:pointer;color:var(--text-2)}
.p-close:hover{border-color:var(--gold-line);color:var(--text)}
.p-body{overflow-y:auto;padding:20px 28px 40px;display:flex;flex-direction:column;gap:22px}
.p-metrics{padding:14px 22px 16px;border:1px solid var(--line);background:#14120F;border-radius:var(--r-s)}
.p-metrics .metric-val{font-size:32px}
/* panel is narrow: name above value so a long name never meets the number */
.p-metrics .metric{grid-template-columns:minmax(0,1fr);grid-template-areas:"name" "val" "bar"}
.p-metrics .metric-name{overflow-wrap:anywhere}
.p-metrics .metric-val{text-align:left}
.p-sec h3{margin:0 0 8px;font:600 16px var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.p-sides{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.p-sides ul{margin:0;padding-left:16px;font-size:13.5px}
.p-sides .none{color:var(--muted);font-size:13px}
.p-mods{list-style:none;margin:0;padding:0;font-size:13.5px;display:flex;flex-direction:column;gap:4px;color:#A9A9F7}
.p-lines{margin:0;padding-left:16px;font-size:12.5px;color:var(--text-2);display:flex;flex-direction:column;gap:3px}
.p-tag{font-size:13px;color:var(--text-2);overflow-wrap:anywhere}

.cmp{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.cmp-col{display:flex;flex-direction:column;gap:10px;min-width:0}
.cmp-cap{font:600 14px var(--display);font-variant:small-caps;letter-spacing:.05em;color:var(--text-2)}
.tt{--tone:#6F6656;--tone-hi:#D8D2C4;--tone-bg:rgba(255,255,255,.05);background:rgba(6,5,4,.97);border:1px solid var(--tone);color:#C8C8C8;font:13.5px/1.4 var(--font);box-shadow:0 0 0 1px #000,0 12px 28px -14px rgba(0,0,0,.8);text-align:center}
.tt.r-unique{--tone:#B5652A;--tone-hi:#E09A5A;--tone-bg:rgba(181,101,42,.30)}
.tt.r-rare{--tone:#8D7D33;--tone-hi:#EDD978;--tone-bg:rgba(231,210,108,.14)}
.tt.r-magic{--tone:#4D4D96;--tone-hi:#9E9EFF;--tone-bg:rgba(143,143,245,.14)}
.tt-slot{text-align:left;font-size:12px;color:var(--muted);padding:4px 10px;background:#0D0B09;border-bottom:1px solid rgba(255,255,255,.05)}
.tt-head{position:relative;padding:9px 12px 8px;background:linear-gradient(180deg,var(--tone-bg),rgba(0,0,0,0) 90%);border-bottom:1px solid var(--tone)}
.tt-head::before,.tt-head::after{content:"";position:absolute;bottom:-4px;width:7px;height:7px;background:var(--tone);transform:rotate(45deg)}
.tt-head::before{left:-4px}
.tt-head::after{right:-4px}
.tt-name,.tt-base{font:600 18px/1.25 var(--display);font-variant:small-caps;letter-spacing:.02em;color:var(--tone-hi)}
.tt-base{font-weight:400;font-size:15.5px}
/* property block, game order: one property per line, label grey, value white (blue when raised) */
.tt-props,.tt-req{padding:7px 12px 3px;font-size:13.5px;line-height:1.5;color:#7F7F7F}
.tt-req{padding:3px 12px}
.tt-cls{color:#7F7F7F}
.tt-pk{color:#7F7F7F}
.tt-pv{color:#F2EFE8}
.tt-pv.aug{color:#8888FF}
.tt-rule{height:1px;margin:5px 34px;background:linear-gradient(90deg,transparent,#8A6D2C 22%,#D9B45E 50%,#8A6D2C 78%,transparent)}
.tt-mods{padding:3px 8px;display:flex;flex-direction:column;gap:1px}
.tt-mods:last-child{padding-bottom:10px}
.tt-mod{position:relative;color:#8F8FF5;padding:1px 14px;line-height:1.45}
.tt-mod.imp{color:#B9B4E8}
.tt-mod.same{opacity:.5}
.tt-mod.diff::before{content:"";position:absolute;left:3px;top:.62em;width:5px;height:5px;transform:rotate(45deg);background:var(--gold);box-shadow:0 0 6px var(--gold-glow)}
.tt-badge{font-size:10.5px;color:#A79C88;margin-right:6px;border:1px solid #3A3328;padding:0 4px;vertical-align:1px}
.tt-corrupt{color:#E0483A;font-weight:600;padding:2px 0 9px}
.tt-empty{padding:26px 10px;color:#8D8577;font-style:italic}
.cmp-legend{display:flex;gap:16px;font-size:12px;color:var(--muted);margin-top:10px}
.cmp-legend span{display:inline-flex;gap:6px;align-items:center}
.lg{width:12px;height:12px;background:#060504;border:1px solid #4A4237;opacity:.7}
.lg.diff{width:7px;height:7px;margin:0 2px;transform:rotate(45deg);border:0;background:var(--gold);opacity:1}

/* R-11-verdict-html: verdict line on top cards; secondary groups (keep-yours, config) */
.verdict{margin:0 20px;padding:7px 10px;font-size:13px;line-height:1.4;border:1px solid var(--line-2);border-left:3px solid var(--gain);background:rgba(175,196,106,.07);border-radius:2px;color:var(--text)}
.verdict-k{color:var(--muted);font-size:12px}
.v-adopt .verdict-v{color:var(--gain);font-weight:600}
.vgroup{margin-top:34px}
.vg-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin-bottom:12px;padding-bottom:7px;border-bottom:1px solid var(--line-2)}
.vg-title{margin:0;font:600 18px/1.2 var(--display);font-variant:small-caps;letter-spacing:.04em;color:var(--gold)}
.vg-sub{margin:0;font-size:12.5px;color:var(--muted)}
.vg-keep{--vc:var(--gain);--vc-bg:rgba(175,196,106,.06)}
.vg-config{--vc:#8F8FF5;--vc-bg:rgba(143,143,245,.06)}
.vg-grid:not([hidden]){display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:12px}
.vcard{background:linear-gradient(180deg,#1B1814,#161411);border:1px solid var(--line-2);border-top:2px solid var(--vc);border-radius:var(--r-s);cursor:pointer;display:flex;flex-direction:column;gap:8px;padding:0 0 11px;position:relative;box-shadow:0 0 0 1px #000;transition:border-color .15s,box-shadow .2s;min-width:0}
.vcard:hover{border-color:var(--gold-line);border-top-color:var(--vc);box-shadow:0 0 0 1px #000,0 0 16px -8px var(--gold-glow)}
.vc-head{display:flex;align-items:center;gap:10px;padding:9px 14px 8px;background:linear-gradient(180deg,var(--vc-bg),transparent);border-bottom:1px solid var(--line)}
.vc-label{margin:0;font:600 15px/1.25 var(--display);font-variant:small-caps;letter-spacing:.03em;color:var(--text);flex:1;min-width:0;overflow-wrap:anywhere}
.vc-head>.th{--s:32px}
.vc-metrics{margin:0 14px;font-size:13px;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}
.vc-m-n{font:600 12px var(--display);font-variant:small-caps;letter-spacing:.06em;color:var(--text-2)}
.vc-m-v{font:600 15px var(--display)}
.vc-m.gain .vc-m-v{color:var(--gain)}
.vc-m.loss .vc-m-v{color:var(--loss)}
.vc-m.flat .vc-m-v{color:var(--muted)}
.vc-m .sep{display:inline-block;width:0;overflow:hidden;vertical-align:top}
.vcard .verdict{margin:0 14px;padding:5px 9px;font-size:12.5px;border-left-color:var(--vc);background:var(--vc-bg)}
.vcard .verdict-v{color:var(--vc);font-weight:600}
.vcard .top-sides,.vcard .top-mods,.vcard .chips{margin:0 14px}
.vcard .top-sides{font-size:12.5px;padding-top:8px;gap:3px}
.vcard .top-mods{font-size:12.5px}
.vcard.done .vc-label{opacity:.45;text-decoration:line-through;text-decoration-color:var(--muted)}
.vcard.sel{border-color:var(--gold)}
@media (max-width:1100px){.vg-grid{grid-template-columns:1fr}}

@media (max-width:1500px){
  .list-head,.row:not([hidden]){grid-template-columns:28px 30px minmax(0,2fr) 96px 96px 96px minmax(0,1.3fr)}
}
@media (max-width:1100px){
  .head{grid-template-columns:1fr}
  .top-grid{grid-template-columns:1fr}
  .top-label{min-height:0}
  .keys{position:absolute;left:-9999px}
}
/* phone (<=640px): single column, no sideways page scroll; desktop rules above stay untouched */
@media (max-width:640px){
  .bar-in{padding:0 14px;height:52px;gap:12px}
  .brand-name{font-size:18px}
  main{padding:18px 14px 56px}
  .head{grid-template-columns:minmax(0,1fr);gap:20px}
  .who-skill{font-size:28px}
  .who-vs{font-size:15px}
  .basis div{flex-wrap:wrap}
  .basis dd,.att-text,.summary-list li{overflow-wrap:anywhere}
  .att{flex-wrap:wrap;gap:2px 12px}
  .block-head h2{font-size:21px}
  .top-head{padding:12px 14px 11px}
  .top-metrics,.top-sides,.top-mods,.top .chips,.verdict{margin-left:14px;margin-right:14px}
  .metric-val,.p-metrics .metric-val{font-size:26px}
  .vg-grid{grid-template-columns:minmax(0,1fr)}
  .mods-2col{grid-template-columns:minmax(0,1fr)}
  .mods-2col .m-you,.mods-2col .m-guide,.mods-2col .m-both{grid-column:1}
  .mods-2col .mods-cap.m-you{margin-top:6px}
  .toolbar{gap:10px}
  .search{margin-left:0;flex:1 1 100%}
  .search-input,.search-input:focus{width:100%}
  .list-head{position:absolute;left:-9999px}
  .row:not([hidden]){grid-template-columns:28px 26px minmax(0,1fr) minmax(0,1fr);gap:4px 10px;align-items:start;padding:10px 12px}
  .row>:nth-child(1){grid-column:1;grid-row:1}
  .row>:nth-child(2){grid-column:2;grid-row:1;padding-top:2px}
  .row>:nth-child(3){grid-column:3/-1;grid-row:1}
  .row>:nth-child(4){grid-column:3/-1;grid-row:2}
  .row>:nth-child(5){grid-column:3;grid-row:3;text-align:left}
  .row>:nth-child(6){grid-column:4;grid-row:3;text-align:left}
  .row>:nth-child(7){grid-column:3/-1;grid-row:4}
  .row>:nth-child(5)::before{content:"DPS ";color:var(--muted);font-size:12px}
  .row>:nth-child(6)::before{content:"EHP ";color:var(--muted);font-size:12px}
  .row>:nth-child(7):empty{padding:0;height:0}
  .row .c-flags{padding:2px 0 0}
  .fold summary{flex-wrap:wrap;gap:4px 12px}
  .fold-title{font-size:17px}
  .fold-body{padding:0 2px 20px}
  .fold-body .tbl-wrap,.fold-body pre{max-width:100%}
  .checklist{columns:1}
  .panel{width:100vw}
  .p-head{padding:16px 14px 14px;gap:10px}
  .p-title h2{font-size:22px}
  .p-body{padding:16px 14px 32px}
  .p-metrics{padding:12px 14px}
  .p-sides,.cmp{grid-template-columns:minmax(0,1fr)}
  .tt{max-width:100%;overflow-wrap:anywhere}
}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{transition:none!important;animation:none!important}
  .dbar-fill{transform:scaleX(1)}
}
`;R();var hi=["Unique ID:","Charm Slots:","League:","Crafted:","Prefix:","Suffix:","Variant:","Selected Variant:","ArmourBasePercentile:","EvasionBasePercentile:","EnergyShieldBasePercentile:","WardBasePercentile:"],yi=["Item Level:","Quality:","Sockets:","LevelReq:","Armour:","Evasion:","Energy Shield:","Ward:","Spirit:","Radius:","Limited to:","Charm:","Uses:"],Jc=["rune","enchant","fractured","desecrated","crafted","mutated"];function br(e){let t=[];for(let o of e.matchAll(/\{([^}]+)\}/g)){let s=(o[1]??"").toLowerCase();Jc.includes(s)&&t.push(s)}let n=e.replace(/\{[^}]+\}/g,"").replace(/\s+/g," ").trim();return{text:n,norm:n.toLowerCase(),badges:t}}function gi(e){return e.startsWith("Implicits:")||e.startsWith("Rune:")||hi.some(t=>e.startsWith(t))||yi.some(t=>e.startsWith(t))}function vr(e){if(!e?.text)return null;let t=e.text.split(/\r?\n/).map(h=>h.trim()).filter(h=>h.length>0);if(t.length===0)return null;let n=0,o=(e.rarity||"NORMAL").toUpperCase();t[0]?.startsWith("Rarity:")&&(o=t[0].slice(7).trim().toUpperCase(),n++);let s=e.name||"\u2014",i="",l=h=>t[h]??"";n<t.length&&!gi(l(n))&&(s=l(n++)),(o==="RARE"||o==="UNIQUE")&&n<t.length&&!gi(l(n))&&(i=l(n++));let c={rarity:o,name:s,base:i,meta:[],runes:[],implicits:[],explicits:[],corrupted:!1},u=0,g=!1;for(;n<t.length;n++){let h=l(n);h==="Corrupted"?c.corrupted=!0:g?c.implicits.length<u?c.implicits.push(br(h)):c.explicits.push(br(h)):h.startsWith("Implicits:")?(u=Number.parseInt(h.slice(10).trim(),10)||0,g=!0):h.startsWith("Rune:")?c.runes.push(h.slice(5).trim()):yi.some(y=>h.startsWith(y))?c.meta.push(h):hi.some(y=>h.startsWith(y))||c.explicits.push(br(h))}return c}function Qc(e){let t=e.replace(/^your /,"").replace(/ Swap$/,"").trim();return/^Jewel socket\b/.test(t)?"Jewel":/^Ring\b/.test(t)?"Ring":/^Charm\b/.test(t)?"Charm":/^Flask\b/.test(t)?"Flask":["Body Armour","Gloves","Boots","Helmet","Belt","Amulet"].includes(t)?t:null}var Xc=[["Armour","Armour",/\bArmour\b/i],["Evasion","Evasion Rating",/\bEvasion\b/i],["Energy Shield","Energy Shield",/\bEnergy Shield\b/i],["Ward","Ward",/\bWard\b/i]],Zc=["Spirit","Charm","Uses","Radius","Limited to"],mi=e=>{let t=e.indexOf(":");return[e.slice(0,t).trim(),e.slice(t+1).trim()]};function eu(e,t){let n=Number.parseFloat(e.get("Quality")??""),o=[];n>0&&o.push(["Quality",`+${n}%`,1]);let s=i=>t.some(l=>i.test(l.text)&&/(increased|^\+\d+ to)/i.test(l.text));for(let[i,l,c]of Xc){let u=e.get(i);u!==void 0&&o.push([l,u,n>0||s(c)?1:0])}for(let i of Zc){let l=e.get(i);l!==void 0&&o.push([i,l,0])}return o}function bi(e,t,n){let o=new Map(t.meta.map(mi)),s=new Map((n?.meta??[]).map(mi)),i=S=>{let A=o.get(S),_=s.get(S);return A!==void 0&&_!==void 0&&_!==A?A:void 0},l=[...t.implicits,...t.explicits],c=eu(o,l),u=i("Item Level");u!==void 0&&c.push(["Item Level",u,0]);let g=Number.parseInt(i("LevelReq")??"",10),h=(o.get("Sockets")??"").split(/[\s-]+/).filter(Boolean),y=S=>S.badges.includes("rune"),w=l.filter(y);if(w.length===0&&t.runes.length>0){let S=`Runes: ${t.runes.join(", ")}`;w.push({text:S,norm:S.toLowerCase(),badges:["rune"]})}return{rarity:t.rarity,name:t.name,base:t.base,cls:Qc(e),props:c,req:g>0?`Level ${g}`:null,sockets:h.length,runeMods:w,implicits:t.implicits.filter(S=>!y(S)),explicits:t.explicits.filter(S=>!y(S)),corrupted:t.corrupted}}R();R();R();function wr(e){if(e?.topWarning)return`The guide and your build use different hits of ${e.gem} (stat set: guide "${e.guide.label}", yours "${e.user.label}"), so the DPS numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.`}R();function vi(e,t){let n=[];return t.gems.length>0&&n.push(`${e} ${t.gems.length===1?"gem":"gems"} ${t.gems.join(", ")}`),t.items.length>0&&n.push(`${e} ${t.items.length===1?"item":"items"} ${t.items.join(", ")}`),n}function kr(e,t=sn()){if(!e)return;let n=[...vi("guide",e.guide),...vi("your",e.user)];if(n.length!==0)return`Path of Building 2 (pin ${t}) does not recognise: ${n.join("; ")}. Numbers involving them are missing or wrong; the build may be from a newer game version.`}function tu(e,t){return e<t?-1:e>t?1:0}function wi(e,t){let n=Math.max(Math.abs(e.dpsPercent),Math.abs(e.ehpPercent));return Math.max(Math.abs(t.dpsPercent),Math.abs(t.ehpPercent))-n||tu(e.key,t.key)}var ki="Your weapon sets are numbered the other way round from the guide's.";R();R();function Nt(e,t){if(e.target!==null){let o=t?.[String(e.target)]?.trim();if(o)return o}if(e.name.trim()!=="")return e.name;let n=new Set;for(let o of e.nodes)n.add(t?.[String(o)]?.trim()||`node ${o}`);return[...n].join(", ")}function Si(e,t){let n=/^node:(\d+)$/.exec(e);return n?.[1]!==void 0&&t?.[n[1]]?.trim()||e}function Lt(e){return e===1?"weapon set 1":e===2?"weapon set 2":"main tree"}function Ut(e,t){return t?.[String(e.nodeId)]?.trim()||e.name||`node ${e.nodeId}`}var xi=4,nu=8;function Qe(e){return[...new Set(e.filter(t=>t.length>0))]}function Sr(e){return e.replace(/Player$/,"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/\s+/g," ").trim()}function Ri(e){return e.endsWith(" Swap")?2:1}function Ci(e){return e?[e.name]:[]}function Ai(e){let t=e.split(`
`).map(i=>i.trim()).filter(i=>i.length>0),n=t.findIndex(i=>/^Implicits:\s*\d+$/.test(i)),o=n===-1?0:Number(t[n].replace(/\D/g,""));return(n===-1?t.slice(3):t.slice(n+1)).map((i,l)=>({line:i.replace(/^(\{[^}]*\})+/,"").trim(),implicit:l<o})).filter(i=>i.line.length>0&&i.line!=="Corrupted"&&i.line!=="Mirrored")}function ru(e,t){let n=[];for(let o=0;o<Math.max(e.length,t.length);o++)o<e.length&&n.push(e[o]),o<t.length&&n.push(t[o]);return n}var Pi=e=>e!=null&&/^Rarity:\s*UNIQUE\s*$/m.test(e.text);function ou(e,t){let n=e?Ai(e.text):[],o=t?Ai(t.text):[],s=new Set(n.map(u=>u.line)),i=new Set(o.map(u=>u.line)),l=(u,g,h,y)=>u.filter(w=>w.implicit===h&&!g.has(w.line)).map(w=>`${y}${w.line}`),c=u=>ru(l(n,i,u,"Guide has: "),l(o,s,u,"You have: "));return{explicit:c(!1),implicit:c(!0)}}function su(e,t){let n=0,o=0;return e.filter(s=>s.startsWith("Guide has: ")?++n<=t:++o<=t)}function _i(e){return e===null?["not set"]:typeof e=="boolean"?[e?"on":"off"]:[String(e)]}function Ei(e){return e===1?"weapon set 1":e===2?"weapon set 2":"main tree"}function Mi(e){return e.set1&&e.set2?"both weapon sets":e.set1?"weapon set 1":e.set2?"weapon set 2":"no weapon set"}function $i(e,t,n){let o=ou(t,n);return{label:e,guide:Ci(t),user:Ci(n),mods:[...o.explicit,...o.implicit],groups:{...o,unique:Pi(t)&&Pi(n)}}}function Ii(e){return e?e.gems.filter(t=>t.enabled).map(t=>t.name):[]}function iu(e,t){let n={guide:[],user:[],mods:[]};switch(e.kind){case"item":return $i(e.slot,e.guide,e.user);case"jewel":return $i(`Jewel (socket ${e.nodeId})`,e.guide,e.user);case"anoint":return{label:`Anoint on ${e.slot}`,guide:[e.notable],user:[],mods:[]};case"skill-group":return{label:`Skill group: ${e.name||(e.key?Sr(e.key):"unnamed")}`,guide:Ii(e.guide),user:Ii(e.user),mods:[]};case"support":{let o=e.groupKey?Sr(e.groupKey):"a skill group",s=e.measuredBy==="loop"&&e.note?/^swap (.+) for (.+)$/.exec(e.note):null,i=e.guide?[e.guide.name]:s?[s[2]]:e.op==="add"?[e.name]:[],l=e.user?[e.user.name]:s?[s[1]]:e.op==="remove"?[e.name]:[];return{label:`Support gems in ${o}`,guide:i,user:l,mods:[]}}case"gem-level":{let o=s=>`${e.name} level ${s.effectiveLevel}${s.corruptLevel?` (${s.level} ${s.corruptLevel>0?"+":"-"}${Math.abs(s.corruptLevel)} corruption)`:""}, quality ${s.quality}`;return{label:`Gem level: ${e.name}`,guide:[o(e.guide)],user:[o(e.user)],mods:[]}}case"tree":{let o=t.tree?.nodeNames??{},s=Nt({...e,nodes:e.name?e.nodes:e.nodes.slice(0,3)},o),i=e.nodes.length>1?`${s} (${e.nodes.length} nodes)`:s;return{label:`Passives: ${s}`,guide:e.op==="add"?[i]:[],user:e.op==="remove"?[i]:[],mods:[]}}case"ascendancy":return{label:`Ascendancy: ${e.name}`,guide:e.op==="add"?[e.name]:[],user:e.op==="remove"?[e.name]:[],mods:[]};case"attribute":return{label:`Attribute choice: ${e.name}`,guide:e.guide?[e.guide]:[],user:e.user?[e.user]:[],mods:[]};case"config":{let o=t.config.find(i=>i.key===e.key);return{label:`Config: ${o&&o.label.trim()&&o.label.trim()!==e.key?o.label.trim():Sr(e.key)}`,guide:_i(e.guide),user:_i(e.user),mods:[]}}case"custom-mods":return{label:"Custom mods",guide:e.guide.map(o=>o.title),user:e.user.map(o=>o.title),mods:[]};case"weapon-set-node":return{label:`Weapon-set allocation: ${Ut(e,t.tree?.nodeNames)}`,guide:[Ei(e.guide)],user:[Ei(e.user)],mods:[]};case"weapon-set-group":return{label:`Weapon-set skill group: ${e.name||e.key||"unnamed"}`,guide:[Mi(e.guide)],user:[Mi(e.user)],mods:[]};default:return{label:"",...n}}}function au(e){let t=e.filter(l=>l.kind==="item"),n=Qe(t.map(l=>l.slot)),o=Qe(t.filter(l=>l.userSlot!==void 0).map(l=>`your set ${Ri(l.userSlot)} = guide's set ${Ri(l.slot)}`)),s=n.every(l=>l.startsWith("Weapon ")),i=n.length>1&&s?"Weapons":n.join(" + ");return o.length>0?`${i} (${o.join(", ")})`:i}function lu(e){let t=Qe(e.flatMap(n=>n.kind==="jewel"?[String(n.nodeId)]:[]));return`${t.length===1?"Jewel":"Jewels"} (${t.length===1?"socket":"sockets"} ${t.join(", ")})`}function du(e,t){let n=e.indexOf(":"),o=e.slice(0,n),s=e.slice(n+1);return o==="slot"?s:o==="node"?`Passive: ${t}`:o==="jewel"?`Jewel (socket ${s})`:t}function cu(e){let t=e.filter(n=>n.mods.length>0);if(t.length>0&&t.every(n=>n.groups?.unique===!0)){let n=su(t.flatMap(s=>s.groups?.explicit??[]),nu),o=t.flatMap(s=>s.groups?.implicit??[]);return[...n,...o.slice(0,Math.max(0,xi-n.length))]}return e.flatMap(n=>n.mods).slice(0,xi)}function gn(e,t,n,o){let s=n??[];if(e.source==="compare"){let y=t.units.filter(S=>(S.measuredBy==="compare"||S.measuredBy==="loop"?S.rowKeys??[]:[]).includes(e.key)),w=y.filter(S=>S.measuredBy==="compare");if(s=w.length>0?w:y,s.length===0&&e.key.startsWith("slot:")){let S=e.key.slice(5);s=t.units.filter(A=>A.kind==="item"&&A.slot===S)}}s=s.filter(y=>y.kind!==void 0);let i=s.map(y=>iu(y,t)),l=[];s.some(y=>y.kind==="item")&&l.push(au(s)),s.some(y=>y.kind==="jewel")&&l.push(lu(s));for(let y=0;y<s.length;y++){let w=s[y].kind;w!=="item"&&w!=="jewel"&&l.push(i[y].label)}let c=Qe(l).join("; ");c.length===0&&(c=du(e.key,o?.name??e.name)),c=c.replaceAll("`","'");let u=cu(i),g=Qe(i.flatMap(y=>y.guide)),h=Qe(i.flatMap(y=>y.user));if(s.length>0&&g.length===0&&h.length===0){for(let y of s){let w="name"in y&&typeof y.name=="string"?y.name:"";w&&("op"in y&&y.op==="remove"?h.push(w):g.push(w))}g=Qe(g),h=Qe(h)}return{label:c,guide:g,user:h,...u.length>0?{mods:u}:{}}}var uu="This product isn't affiliated with or endorsed by Grinding Gear Games in any way.",ji=["Life, mana and energy shield leech are not measured.","Regeneration (life, mana and energy shield regen) is not measured.","Movement speed is not measured.","Skills, Spirit effects or situational mechanics that the pinned Path of Building 2 engine does not model, or evaluates as 0, are not reflected in the numbers."],Ti=3,pu=["illegal","ambiguous","ambiguous-replacement"];function bn(e){if(e.quest==="guide-unset")return"quest-unset";if(e.key.startsWith("config:")&&e.quest!=="guide-sets")return"check-config";if(e.flags.some(s=>pu.includes(s)))return"unclear";let t=Math.abs(e.dpsPercent),n=Math.abs(e.ehpPercent);return t===n?"unclear":(t>n?e.dpsPercent:e.ehpPercent)>0?"adopt":"keep-yours"}function Rr(e){let t=[],n=[],o=[];for(let s of e){let i=bn(s);i==="adopt"&&t.length<Ti?t.push(s):i==="keep-yours"&&n.length<Ti?n.push(s):i==="check-config"&&o.push(s)}return{top:t,keepYours:n,configChecks:o}}function zi(e,t,n){let o=Cr(e),s=Vi(e),i=Xi(e,o),l=Rr(i);return{notice:uu,tool:vs(),limits:[...ji],version:t,compare:e,...o!==void 0?{spirit:o}:{},...s!==void 0?{tree:s}:{},topDifferences:l.top,keepYours:l.keepYours,configChecks:l.configChecks,rankedDifferences:i,...n!==void 0?{llmNotes:n}:{}}}function re(e){return`${e>=0?"+":""}${e.toFixed(1)} %`}function Q(e){return Number.isFinite(e)?Math.round(e).toString().replace(/\B(?=(\d{3})+(?!\d))/g,","):String(e)}function se(e){return e.replace(/\r?\n[\t ]*/g," ").replace(/\t/g," ").replace(/\|/g,"\\|")}function hn(e){return e===null?"unset":`\`${String(e)}\``}function Fi(e,t){return t==="none"?"n/a":Q(e[t])}function Bi(e,t){if(t==="FullDPS")return"";let n=e.minion;if(!n)return"";let o=t==="none"?"n/a":Q(t==="TotalDPS"?n.TotalDPS:n.CombinedDPS);return`; ${n.name?`minion ${n.name}`:"minion"}: ${o}`}function fu(e){let t=[["Guide config",e.guideConfig],["Realistic",e.realistic],["PoB default",e.pobDefault]],n=["### Profiles","","| Profile | Guide CombinedDPS | Guide TotalEHP | User CombinedDPS | User TotalEHP |","| --- | ---: | ---: | ---: | ---: |"];for(let[o,s]of t)n.push(`| ${o} | ${Q(s.guide.CombinedDPS)} | ${Q(s.guide.TotalEHP)} | ${Q(s.user.CombinedDPS)} | ${Q(s.user.TotalEHP)} |`);return n}function Di(e){let t=e.verdict??bn(e),n=Math.abs(e.dpsPercent)>Math.abs(e.ehpPercent),o=n?e.ehpPercent:e.dpsPercent,s=n?"EHP":"DPS",i=Number(o.toFixed(1));return t==="check-config"?"   - Verdict: a PoB config setting, not a build difference: check your PoB config":t==="adopt"?i<0?`   - Verdict: adopt the guide's version (trade-off: costs ${s} ${re(o)})`:"   - Verdict: adopt the guide's version":t==="keep-yours"?i>0?`   - Verdict: yours is better, keep it (the guide's would gain ${s} ${re(o)})`:"   - Verdict: yours is better, keep it":"   - Verdict: unclear"}function qi(e,t){let n=t.detail;if(!n)return[`${e}. ${t.name}`,`   - On your build: DPS ${re(t.dpsPercent)}, EHP ${re(t.ehpPercent)}`,Di(t),...t.flags.length>0?[`   - Flags: ${t.flags.join(", ")}`]:[]];let o=s=>s.length>0?s.join(", "):"(none)";return[`${e}. ${n.label}`,`   - Guide: ${o(n.guide)}`,`   - You: ${o(n.user)}`,`   - On your build: DPS ${re(t.dpsPercent)}, EHP ${re(t.ehpPercent)}`,Di(t),...(n.mods??[]).map(s=>`   - Mod: ${s}`),...t.flags.length>0?[`   - Flags: ${t.flags.join(", ")}`]:[]]}function gu(e,t,n,o=0){let s=t.top,i=e.basis.rowsConfig==="realistic"?" (loaded config)":"",l=["## Summary","",`- **DPS stat:** \`${e.dpsStat}\`${e.dpsComparable?"":" (not comparable)"}`,`- **Guide main skill:** ${e.mainSkill.guide.gem||"(none)"} (group ${e.mainSkill.guide.group}, ${e.dpsStat}: ${Fi(e.mainSkill.guide,e.dpsStat)}${Bi(e.mainSkill.guide,e.dpsStat)})${i}`,`- **User main skill:** ${e.mainSkill.user.gem||"(none)"} (group ${e.mainSkill.user.group}, ${e.dpsStat}: ${Fi(e.mainSkill.user,e.dpsStat)}${Bi(e.mainSkill.user,e.dpsStat)})${i}`];if(e.profiles&&l.push("",...fu(e.profiles)),l.push("","### Top differences",""),s.length===0)l.push(n===0?"No nonzero differences.":"No difference where the guide's version improves your build.");else{l.push("Numbers: the guide's version applied to your build, under the preset above.","");for(let c=0;c<s.length;c++)l.push(...qi(c+1,s[c]))}return l.push(...mu(t)),o>0&&l.push("",`Quest rewards: the guide doesn't specify them, so your ${o} ${o===1?"choice is":"choices are"} not compared.`),l}function mu(e){let t=[],n=[["### Yours is better (keep it)",e.keepYours],["### Check your PoB config",e.configChecks]];for(let[o,s]of n)if(s.length!==0){t.push("",o,"");for(let i=0;i<s.length;i++)t.push(...qi(i+1,s[i]))}return t}function hu(e){let t=e.label.trim();if(t.length>0&&t!==e.key)return se(t);let n=mr(e.key);return n?se(n):""}function yu(e){if(e.length===0)return["No config differences."];let t=["| Option | Key | Guide | User |","| --- | --- | --- | --- |"];for(let n of e)t.push(`| ${hu(n)} | \`${se(n.key)}\` | ${se(hn(n.guide))} | ${se(hn(n.user))} |`);return t}function bu(e,t){let n=["### Realistic config rules",""];if(e.length===0&&t.length===0)return n.push("No realistic config rule rows."),n;n.push("| Build | Key | Status | Source |","| --- | --- | --- | --- |");for(let o of e)n.push(`| guide | \`${o.key}\` | ${o.status} | ${se(o.source)} |`);for(let o of t)n.push(`| user | \`${o.key}\` | ${o.status} | ${se(o.source)} |`);return n}function vu(e){let t=e.config.filter(o=>!o.same),n=["## Config","",...yu(t)];return e.realisticConfig&&n.push("",...bu(e.realisticConfig.guide.rows,e.realisticConfig.user.rows)),e.stageReview&&n.push("",...wu(e.stageReview)),e.statSetReview&&n.push("",...ku(e.statSetReview)),n}function Ni(e){return e===null?"not saved (PoB uses 1)":String(e)}function wu(e){let t=e.dpsStat==="none"?"\u2014":`${e.dpsStat} ${re(e.dpsPercent)} at stage ${e.measuredStage}`;return["### Saved skill stages","","| Key | Status | Gem | Guide saved stage | Your saved stage | Your build at the guide's stage |","| --- | --- | --- | --- | --- | --- |",`| \`${e.key}\` | review | ${se(e.gem)} | ${Ni(e.guide.saved)} | ${Ni(e.user.saved)} | ${t} |`]}function Li(e){let t=se(e.label);return e.saved===null?`${t}, not saved (PoB uses 1)`:t}function ku(e){let n=e.dpsPercent===0&&e.dps!==0?`0 \u2192 ${Q(e.dps)}`:re(e.dpsPercent),o=e.dpsStat==="none"?"\u2014":`${e.dpsStat} ${n} with ${se(e.guide.label)}`;return["### Saved stat sets","","| Key | Status | Gem | Guide stat set | Your stat set | Your build with the guide's stat set |","| --- | --- | --- | --- | --- | --- |",`| \`${e.key}\` | review | ${se(e.gem)} | ${Li(e.guide)} | ${Li(e.user)} | ${o} |`]}function Hi(e,t){return e<t?-1:e>t?1:0}function Ui(e){let t=new Map;for(let n of e){let o=t.get(n.name);o?o.push(n):t.set(n.name,[n])}return t}function Su(e,t,n){let o=new Set(n.map(s=>`group:${s.group}`));for(let s of e.units)if(s.kind==="skill-group"&&s.op==="add"&&s.name===t&&s.measuredBy==="compare")for(let i of s.rowKeys)o.add(i);return o}function xu(e,t,n){let o=Su(e,t,n);return e.rows.some(s=>!s.zero&&(s.dpsPercent!==0||s.ehpPercent!==0)&&(o.has(s.key)||s.key.startsWith("group:")&&s.name===t))}function Ru(e,t,n,o){let s=n.length>0?n.reduce((g,h)=>g+h.reserved,0):null,i=o.length>0?o.reduce((g,h)=>g+h.reserved,0):null,l=n.length>0,c=o.length>0,u=l&&c?"both":l?"guide":"user";if(u==="guide"){let g=!xu(e,t,n);return{skill:t,guideReserved:s,userReserved:i,guideGroups:n,userGroups:o,side:u,note:g?"guide only; PoB measures 0 % for it: check the guide":"guide only",...g?{zeroCompareAdd:!0}:{}}}return{skill:t,guideReserved:s,userReserved:i,guideGroups:n,userGroups:o,side:u,note:u==="user"?"user only":""}}function Cr(e){if(!e.spirit)return;let{guide:t,user:n}=e.spirit,o=Ui(t.groups),s=Ui(n.groups),l=[...new Set([...o.keys(),...s.keys()])].sort(Hi).map(u=>Ru(e,u,o.get(u)??[],s.get(u)??[])),c=[];if(t.unreserved<0){let u=t.reserved-t.total;c.push(`Guide reserves ${Q(t.reserved)} Spirit of ${Q(t.total)} in PoB (${Q(u)} over); some of these skills may be off in game.`)}if(n.unreserved<0){let u=n.reserved-n.total;c.push(`User reserves ${Q(n.reserved)} Spirit of ${Q(n.total)} in PoB (${Q(u)} over); some of these skills may be off in game.`)}return{guide:t,user:n,rows:l,warnings:c}}function Gi(e,t){if(e===null||t.length===0)return"\u2014";if(t.length===1){let o=t[0];return o.reservedPercent&&o.reservedPercent>0?`${Q(e)} (${o.reservedPercent}%)`:Q(e)}let n=t.map(o=>o.reservedPercent&&o.reservedPercent>0?`${Q(o.reserved)} (${o.reservedPercent}%)`:Q(o.reserved)).join(" + ");return`${Q(e)} (${n})`}function Cu(e){let t=["## Spirit","","| Skill | Guide Spirit | User Spirit | Note |","| --- | ---: | ---: | --- |"];for(let n of e.rows)t.push(`| ${se(n.skill)} | ${Gi(n.guideReserved,n.guideGroups)} | ${Gi(n.userReserved,n.userGroups)} | ${se(n.note)} |`);if(t.push(`| **Total** | ${Q(e.guide.total)} | ${Q(e.user.total)} | |`,`| **Reserved** | ${Q(e.guide.reserved)} | ${Q(e.user.reserved)} | |`,`| **Unreserved** | ${Q(e.guide.unreserved)} | ${Q(e.user.unreserved)} | |`),e.warnings.length>0){t.push("");for(let n of e.warnings)t.push(n)}return t}var Au="Main-tree passive points exclude ClassStart/AscendClassStart and subtract min(weapon set 1, weapon set 2), matching PoB2.",Pu="Guide paths: sum of each node's own row; nodes can interact, so the path's real value may differ. User paths are not measured.";function _u(e,t){let n=Math.min(e.length,t.length);for(let o=0;o<n;o++){let s=e[o]-t[o];if(s!==0)return s}return e.length-t.length}function Oi(e){return e.measured?Math.max(Math.abs(e.dpsPercent??0),Math.abs(e.ehpPercent??0)):-1}function Eu(e,t){if(e.build!==t.build)return e.build==="guide"?-1:1;if(e.build==="guide"){let s=Oi(t)-Oi(e);if(s!==0)return s}let n=t.points-e.points;if(n!==0)return n;let o=Hi(e.path,t.path);return o!==0?o:_u(e.nodeIds,t.nodeIds)}function Mu(e){return e>0?`+${e}`:String(e)}function $u(e,t,n){let o=(e.target!==null?t?.[String(e.target)]?.trim():"")||e.name.trim();if(o.length>0)return o;let s=new Set,i=[];for(let l of e.nodes){let c=t?.[String(l)]?.trim()||n.get(`node:${l}`)?.name.trim()||"",u=c.length>0?c:`node ${l}`;s.has(u)||(s.add(u),i.push(u))}return i.join(", ")}function Iu(e,t,n){let o=$u(e,t,n),s=e.op==="add"?"guide":"user",i=e.nodes.length,l=[...e.nodes];if(e.measuredBy==="compare"){let c=0,u=0;for(let g of e.rowKeys){let h=n.get(g);h&&(c+=h.dpsPercent,u+=h.ehpPercent)}return{path:o,build:s,points:i,nodeIds:l,dpsPercent:c,ehpPercent:u,measured:!0,measuredBy:"compare"}}return e.measuredBy==="loop"?{path:o,build:s,points:i,nodeIds:l,dpsPercent:e.dpsPct,ehpPercent:e.ehpPct,measured:!0,measuredBy:"loop"}:{path:o,build:s,points:i,nodeIds:l,dpsPercent:null,ehpPercent:null,measured:!1,measuredBy:"none"}}function Vi(e){if(!e.tree)return;let{guide:t,user:n}=e.tree,o=[{label:"Level",guide:t.level,user:n.level,difference:n.level-t.level},{label:"Passive points (main tree)",guide:t.passivePoints,user:n.passivePoints,difference:n.passivePoints-t.passivePoints},{label:"Ascendancy points",guide:t.ascendancyPoints,user:n.ascendancyPoints,difference:n.ascendancyPoints-t.ascendancyPoints},{label:"Weapon set 1 points",guide:t.weaponSet1Points,user:n.weaponSet1Points,difference:n.weaponSet1Points-t.weaponSet1Points},{label:"Weapon set 2 points",guide:t.weaponSet2Points,user:n.weaponSet2Points,difference:n.weaponSet2Points-t.weaponSet2Points}],s=new Map(e.rows.map(l=>[l.key,l])),i=e.units.filter(l=>l.kind==="tree").map(l=>Iu(l,e.tree?.nodeNames,s)).sort(Eu);return{guide:t,user:n,summary:o,countingNote:Au,paths:i,pathsNote:Pu}}function Tu(e){let t=["## Tree","","| Stat | Guide | User | Difference |","| --- | ---: | ---: | ---: |"];for(let n of e.summary)t.push(`| ${se(n.label)} | ${Q(n.guide)} | ${Q(n.user)} | ${Mu(n.difference)} |`);if(t.push("",e.countingNote,"","### Paths only in one build",""),e.paths.length===0)return t.push("No paths unique to one build."),t;t.push("| Path | Build | Points | DPS % (sum of nodes) | EHP % (sum of nodes) | Measured |","| --- | --- | ---: | ---: | ---: | --- |");for(let n of e.paths){let o=n.dpsPercent===null?"\u2014":re(n.dpsPercent),s=n.ehpPercent===null?"\u2014":re(n.ehpPercent),i=n.measured?"yes":"no";t.push(`| ${se(n.path)} | ${n.build} | ${n.points} | ${o} | ${s} | ${i} |`)}return t.push("",e.pathsNote),t}function Fu(e){let t=[];return e.illegal&&t.push("illegal"),(e.ambiguous||e.ambiguousKeys&&e.ambiguousKeys.length>0)&&t.push("ambiguous"),t}var Bu=/^swap .+ for .+$/,Yi="\u2212";function Du(e,t){return Number(e.toFixed(1))===0&&Number(t.toFixed(1))===0}function Ar(e){return typeof e.setKey=="string"&&e.setKey.trim().length>0?e.setKey:null}function Nu(e){return"op"in e&&(e.op==="add"||e.op==="remove")&&typeof e.note=="string"&&Bu.test(e.note)}function Lu(e){return JSON.stringify([e.kind,e.kind==="support"?e.groupKey??null:null,Ar(e),e.note,e.dpsPct,e.ehpPct])}function Uu(e){let t=`${e.kind} ${e.note}`;return e.kind==="support"&&e.groupKey?`${t} in ${e.groupKey}`:t}function Wi(e){let t=new Set,n=[];for(let o of e)o&&!t.has(o)&&(t.add(o),n.push(o));return n}function Gu(e){return e.kind==="support"||e.kind==="gem-level"?e.groupKey??"group":e.kind==="item"||e.kind==="anoint"?Zi(e)??yn(e):""}function Ou(e){if(e[0]?.kind==="jewel"){let t=Wi(e.map(n=>n.kind==="jewel"?String(n.nodeId):""));return t.length===0?"":`${t.length===1?"socket":"sockets"} ${t.join(", ")}`}return Wi(e.map(Gu)).join(", ")}function mn(e,t){return e==="remove"?`${Yi}${t}`:e==="add"?`+${t}`:t}function Ki(e,t,n){return e&&!t?`${Yi}${e.name}`:!e&&t?`+${t.name}`:e&&t?`${e.name} -> ${t.name}`:n}function Wu(e,t){switch(e.kind){case"support":return mn(e.op,e.name);case"skill-group":return mn(e.op,e.name||e.key||"unnamed");case"tree":return mn(e.op,Nt(e,t));case"ascendancy":return mn(e.op,e.name);case"item":return Ki(e.user,e.guide,yn(e));case"jewel":return Ki(e.user,e.guide,`socket ${e.nodeId}`);case"anoint":return`+${e.notable}`;case"gem-level":return`${e.name} (${e.causes.join(", ")})`;case"attribute":return`${e.name} ${e.user??"none"} -> ${e.guide??"none"}`;case"config":return`\`${e.key}\``;case"custom-mods":return"custom-mods";case"weapon-set-node":return`${Ut(e,t)} (yours ${Lt(e.user)}, guide ${Lt(e.guide)})`;case"weapon-set-group":return e.name||e.key||"unnamed"}}function Ku(e,t){let n=e[0],o=Ou(e),s=e.map(l=>Wu(l,t)).join(", ");return`${o?`${n.kind} set in ${o}`:`${n.kind} set`}: ${s}`}function ju(e,t,n){let o=Lu(e),s=n.get(o),i=e.op==="add"?"remove":"add",l=s?.findIndex(u=>u.op===i)??-1;if(s&&l>=0){let u=s.splice(l,1)[0];u!==void 0&&(t[u.idx]={kind:"swap",unit:e});return}let c=t.length;t.push({kind:"single",unit:e}),s?s.push({op:e.op,idx:c}):n.set(o,[{op:e.op,idx:c}])}function Ji(e){return e.measuredBy==="loop"&&!e.outsideMetric&&(e.mainSkillChange!==void 0||!Du(e.dpsPct,e.ehpPct))}function zu(e){let t=[],n=new Map,o=new Map;for(let s of e){if(!Ji(s))continue;let i=Ar(s);if(i!==null){let l=n.get(i);if(l)l.units.push(s);else{let c={kind:"set",setKey:i,units:[s]};n.set(i,c),t.push(c)}continue}Nu(s)?ju(s,t,o):t.push({kind:"single",unit:s})}return t}function qu(e,t,n,o){if(!(e.kind!=="skill-group"||e.op!=="add"&&e.op!=="remove"||!e.name)&&(n.has(e.name)||n.set(e.name,t),e.op==="remove")){let s=o.get(e.name);s?s.push(t):o.set(e.name,[t])}}function Hu(e,t,n){let o=e.kind==="set"?e.units:[e.unit],s=o[0],i=e.kind==="set"?Ku(e.units,n):e.kind==="swap"?Uu(e.unit):Pr(e.unit,n),l=`loop:${i}`,c=(t.get(l)??0)+1;t.set(l,c);let u=c===1?l:`${l}#${c}`,g=[];e.kind==="set"&&(g.push(e.setKey),e.units.some(S=>S.dpsPct!==s.dpsPct||S.ehpPct!==s.ehpPct)&&g.push("set members disagree"));let h=o.find(w=>w.mainSkillChange)?.mainSkillChange;return h&&g.push(ea(h)),{entry:{source:"loop",key:u,name:i,category:s.kind,dpsPercent:s.dpsPct,ehpPercent:s.ehpPct,flags:g,tag:ta(s,n)},units:o}}function Vu(e,t){let n=zu(e),o=new Map,s=new Map,i=new Map,l=new Map;return{entries:n.map(u=>{let{entry:g,units:h}=Hu(u,o,t);l.set(g,h);for(let y of h)qu(y,g,s,i);return g}),entryUnits:l,skillEntryByName:s,removeSkillEntriesByName:i}}function Yu(e){let t=[];Number(e.dpsPercent.toFixed(1))!==0&&t.push(`DPS ${re(e.dpsPercent)}`),Number(e.ehpPercent.toFixed(1))!==0&&t.push(`EHP ${re(e.ehpPercent)}`);let n=t.length>0?t.join(", "):`DPS ${re(e.dpsPercent)}, EHP ${re(e.ehpPercent)}`;return`folded ${e.key} (${n})`}function Ju(e,t,n,o){for(let s of e){if(s.kind!=="skill-group"||s.op!=="add"&&s.op!=="remove"||!s.name||s.measuredBy!=="compare")continue;let i=s.rowKeys.map(l=>t.get(l)).find(l=>l!==void 0);if(i&&(n.has(s.name)||n.set(s.name,i),s.op==="remove")){let l=o.get(s.name);l?l.push(i):o.set(s.name,[i])}}}function Qu(e,t){if(!e)return;let n=e.rows.filter(s=>s.side==="guide"&&s.guideReserved!==null).map(s=>`${s.skill} (${Q(s.guideReserved)})`);if(n.length===0)return;let o=`guide spends Spirit on: ${n.join(", ")}`;for(let s of e.rows)if(s.side==="user")for(let i of t.get(s.skill)??[])i.flags.push(o)}function Xu(e,t,n){let o=new Set;for(let s of e){if(s.kind!=="config"||s.measuredBy!=="compare"||!s.ifSkill?.length)continue;let i=s.ifSkill.map(l=>n.get(l)).find(l=>l!==void 0);if(i)for(let l of s.rowKeys){let c=t.get(l);c&&(o.add(l),i.flags.push(Yu(c)))}}return o}function Qi(e,t,n){let o=e.get(t);o?o.includes(n)||o.push(n):e.set(t,[n])}function Zu(e,t){for(let n of e)if(n.kind==="item"&&n.measuredBy==="none"&&n.reason==="ambiguous-replacement"){let o=t.get(`slot:${n.slot}`);o&&!o.flags.includes("ambiguous-replacement")&&o.flags.push("ambiguous-replacement")}}function ep(e){return e.startsWith("group:")||e.startsWith("slot:")}function tp(e){return e.measuredBy==="loop"&&(e.rowKeys?.length??0)>0}function np(e,t){for(let n of e)n.startsWith("group:")&&t.add(n)}function rp(e,t,n){let o=new Map;for(let s of e){if(!tp(s))continue;let i=s.rowKeys.filter(ep);if(i.length===0)continue;if(Ji(s)){np(i,t);continue}let l=Ar(s)??Pr(s,n);for(let c of i)Qi(o,c,l)}return o}function op(e){let t=new Set;for(let n of e)for(let o of n.rowKeys??[])o.startsWith("slot:")&&t.add(o);return[...t]}function sp(e,t,n){let o=new Set,s=new Map;for(let i of e){let l=op(t.get(i)??[]).filter(g=>n.has(g));if(l.length===0)continue;o.add(i);let c=i.flags.length>0?`, ${i.flags.join(", ")}`:"",u=`loop: ${i.name} (DPS ${re(i.dpsPercent)}, EHP ${re(i.ehpPercent)}${c})`;for(let g of l)Qi(s,g,u)}return{folded:o,flagsBySlotKey:s}}function ip(e,t,n,o){let s=rp(e,n,o);for(let[i,l]of s){if(n.has(i))continue;let c=t.get(i);if(c)for(let u of l)c.flags.push(`loop unranked: ${u}`)}}function Xi(e,t){let n=t??Cr(e),o=e.rows.filter(M=>!M.zero),s=new Map(o.map(M=>[M.key,M])),i=o.map(M=>({source:"compare",key:M.key,name:M.name,category:M.category,dpsPercent:M.dpsPercent,ehpPercent:M.ehpPercent,flags:Fu(M)})),l=new Map(i.map(M=>[M.key,M])),{entries:c,entryUnits:u,skillEntryByName:g,removeSkillEntriesByName:h}=Vu(e.units,e.tree?.nodeNames);Ju(e.units,l,g,h);let y=Xu(e.units,s,g);Qu(n,h),Zu(e.units,l);let w=new Set(y);for(let M of o)Dt(M.key,e.weaponSetMapping)&&w.add(M.key);ip(e.units,l,w,e.tree?.nodeNames);let{folded:S,flagsBySlotKey:A}=sp(c,u,l);for(let[M,Z]of A){let fe=l.get(M);if(fe)for(let ce of Z)fe.flags.includes(ce)||fe.flags.push(ce)}let _=w.size>0?i.filter(M=>!w.has(M.key)):i,N=S.size>0?c.filter(M=>!S.has(M)):c,L=[..._,...N].sort(wi),K=new Map(e.config.map(M=>[M.key,M.setBy!=="user"]));L.forEach(M=>{M.key.startsWith("config:quest")&&(M.quest=K.get(M.key.slice(7))?"guide-sets":"guide-unset"),M.verdict=bn(M)});let E=Rr(L);return[...E.top,...E.keepYours,...E.configChecks].forEach(M=>{M.detail=gn(M,e,u.get(M),s.get(M.key))}),L}function ap(e){let t=e.rows.filter(o=>!o.zero&&Dt(o.key,e.weaponSetMapping));if(t.length===0)return[];let n=["## Unranked rows","","Compare pairs Weapon 1 with Weapon 1, so under a swapped weapon-set mapping these rows put the guide's weapon in the other set's slot; they are not ranked.","","| Key | Name | DPS % | EHP % | Reason |","| --- | --- | ---: | ---: | --- |"];for(let o of t)n.push(`| \`${o.key}\` | ${se(o.name)} | ${re(o.dpsPercent)} | ${re(o.ehpPercent)} | swap-slot |`);return n}function lp(e){let t=["## Ranked differences","","Positive values indicate a gain if you adopt the guide's element.",""];if(e.length===0)return t.push("No nonzero differences."),t;t.push("| Key | Name | Category | DPS % | EHP % | Flags |","| --- | --- | --- | ---: | ---: | --- |");for(let n of e)if(n.source==="compare")t.push(`| \`${n.key}\` | ${se(n.name)} | ${se(n.category)} | ${re(n.dpsPercent)} | ${re(n.ehpPercent)} | ${se(n.flags.join(", "))} |`);else{let o=[n.tag??"loop",...n.flags].join(", ");t.push(`| loop | ${se(n.name)} | ${se(n.category)} | ${re(n.dpsPercent)} | ${re(n.ehpPercent)} | ${se(o)} |`)}return t}var xr=e=>/\sswap$/i.test(e);function Zi(e){return!e.userSlot||xr(e.slot)===xr(e.userSlot)?null:xr(e.userSlot)?"guide's main weapon set vs your swap set":"guide's swap weapon set vs your main set"}function yn(e){let t=Zi(e);return t?`${e.slot} (${t})`:e.userSlot?`${e.slot} / user ${e.userSlot}`:e.slot}function Pr(e,t){switch(e.kind){case"tree":{let n=Nt(e,t);return`tree (${e.op}): ${n} (${e.nodes.length} node${e.nodes.length===1?"":"s"})`}case"ascendancy":return`ascendancy (${e.op}): ${e.name} (${e.nodeId})`;case"attribute":return`attribute: ${e.name} (${e.nodeId}) ${e.user??"none"} -> ${e.guide??"none"}`;case"item":return`item (${yn(e)}): ${e.user?.name??"empty"} -> ${e.guide?.name??"empty"}`;case"anoint":return`anoint (${yn(e)}): ${e.notable} on ${e.user?.name??"empty"}`;case"jewel":return`jewel (socket ${e.nodeId}): ${e.user?.name??"empty"} -> ${e.guide?.name??"empty"}`;case"skill-group":return`skill-group (${e.op}): ${e.name||e.key||"unnamed"}`;case"support":return`support (${e.op}): ${e.name} in ${e.groupKey??"group"}`;case"gem-level":return`gem-level: ${e.name} (${e.causes.join(", ")})`;case"config":return`config: \`${e.key}\` (${hn(e.user)} -> ${hn(e.guide)})`;case"custom-mods":return"custom-mods";case"weapon-set-node":return`weapon-set allocation: ${Ut(e,t)} \u2014 yours ${Lt(e.user)}, guide ${Lt(e.guide)}`;case"weapon-set-group":return`weapon-set-group: ${e.name||e.key||"unnamed"}`}}function ea(e){return`main skill changed: ${e.before} -> ${e.after}`}function ta(e,t){if(e.measuredBy==="compare")return`compare (${e.rowKeys.map(o=>Si(o,t)).join(", ")})`;if(e.measuredBy==="loop"){let o=[];e.outsideMetric&&o.push("outside metric"),e.note&&o.push(e.note),e.mainSkillChange&&o.push(ea(e.mainSkillChange));let s=o.length>0?`, ${o.join(", ")}`:"";return`loop (DPS ${re(e.dpsPct)}, EHP ${re(e.ehpPct)}${s})`}return`not measured (${e.reason==="other"&&e.note?`${e.reason}: ${e.note}`:e.reason})`}function dp(e,t){let n=["## Checklist",""];if(e.length===0)return n.push("No differences."),n;for(let o of e){let s=`${Pr(o,t)} \u2014 ${ta(o,t)}`.replace(/\r?\n/g," ");n.push(`- ${s}`)}return n}function cp(e,t){let n=Rr(t);return{top:e.topDifferences??n.top,keepYours:e.keepYours??n.keepYours,configChecks:e.configChecks??n.configChecks}}function up(e){let t=e.basis.guideSets;return t?an.map(n=>{let o=t.available[n],s=o.length===0?"(none)":o.map(i=>`${i.id} "${i.title}"${i.id===t.used[n]?" (compared)":""}`).join(", ");return`Guide ${ln[n].label}s: ${s}`.replace(/\r?\n/g," ")}):[]}function pp(e,t){let{guide:n,user:o}=e.mainSkill,s=[];n.switchedFrom&&s.push(`Guide main skill: ${n.gem} (the skill your build uses; the guide's PoB is saved with ${n.switchedFrom.gem}).`);let i=[...t],l=kr(e.unrecognised);l!==void 0&&i.push(l);let c=wr(e.statSetReview);return c!==void 0&&i.push(c),e.dpsComparable||i.push(`Main skills differ (guide: ${n.gem||"(none)"}, yours: ${o.gem||"(none)"}): this may not be the same build.`),i.length>0&&s.push("",...i.map(u=>`> \u26A0 ${u}`)),s}function na(e){let{compare:t,version:n,llmNotes:o,notice:s}=e,l=t.basis.rowsConfig==="realistic"?"realistic profile (both builds)":"each build's loaded config",c=e.spirit??Cr(t),u=e.tree??Vi(t),g=e.rankedDifferences??Xi(t,c),h=cp(e,g),y=[],w=["# PoE2 Guide Check","",`Config: ${t.basis.config}`,`Preset: ${t.basis.preset}`,`Rows measured under: ${l}`],S=t.basis.ehpWeaponSet;S&&w.push(`EHP measured in: guide weapon set ${S.guide.measured} (saved: ${S.guide.saved}), your weapon set ${S.user.measured} (saved: ${S.user.saved})`),w.push(...up(t)),w.push(...pp(t,n.warnings)),t.weaponSetMapping==="swapped"&&w.push("",ki),y.push(w.join(`
`)),y.push(gu(t,h,g.length,g.filter(_=>bn(_)==="quest-unset").length).join(`
`)),y.push(vu(t).join(`
`)),c&&y.push(Cu(c).join(`
`)),u&&y.push(Tu(u).join(`
`)),y.push(lp(g).join(`
`));let A=ap(t);return A.length>0&&y.push(A.join(`
`)),y.push(dp(t.units,t.tree?.nodeNames).join(`
`)),o!==void 0&&o.trim().length>0&&y.push(["## LLM notes","",o.trim()].join(`
`)),y.push(["## Limits","",...(e.limits??ji).map(_=>`- ${_}`)].join(`
`)),e.tool&&y.push(Ft(e.tool)),y.push(s),`${y.join(`

`)}
`}function G(e){return e.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function fp(e){return JSON.stringify(e).replace(/</g,"\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029")}function je(e){return e.split(/(`[^`]*`)/g).map(t=>t.length>=2&&t.startsWith("`")&&t.endsWith("`")?`<code>${G(t.slice(1,-1))}</code>`:G(t).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")).join("")}function ra(e){return e.replace(/`/g,"")}function Ot(e){let t=e.trim().replace(/^\|/,"").replace(/\|$/,""),n=[],o="";for(let s=0;s<t.length;s++){let i=t[s];i==="\\"&&t[s+1]==="|"?(o+="|",s++):i==="|"?(n.push(o.trim()),o=""):o+=i}return n.push(o.trim()),n}function Mr(e){let t=[],n=0,o="";for(let s of e)s==="("&&n++,s===")"&&(n=Math.max(0,n-1)),s===","&&n===0?(o.trim()&&t.push(o.trim()),o=""):o+=s;return o.trim()&&t.push(o.trim()),t}function gp(e){return e>0?"gain":e<0?"loss":"flat"}function kt(e){let t=Number.parseFloat(e.replace(/\s*%$/,"").replace("\u2212","-"));return gp(Number.isFinite(t)?t:0)}function mp(e,t){let n=Ot(e[0]??""),o=e.slice(2).map(Ot),s=e[1]?Ot(e[1]):[];n[0]==="Key"&&o.length>0&&o.every(u=>/^`?[a-z]+:/i.test(u[0]??""))&&(n=n.slice(1),o=o.map(u=>u.slice(1)),s=s.slice(1));let i=s.map(u=>u.endsWith(":")?"num":""),l=(u,g,h)=>`<${u}${i[h]?` class="${i[h]}"`:""}>${je(g)}</${u}>`,c=o.map(u=>`<tr>${u.map((g,h)=>l("td",g,h)).join("")}</tr>`).join("");return`<div class="tbl-wrap"><table class="tbl ${t}"><thead><tr>${n.map((u,g)=>l("th",u,g)).join("")}</tr></thead><tbody>${c}</tbody></table></div>`}function Gt(e,t=""){let n=[],o=0;for(;o<e.length;){let s=e[o]??"",i=s.trim();if(i==="")o++;else if(i.startsWith("|")){let l=[];for(;o<e.length&&(e[o]??"").trim().startsWith("|");)l.push(e[o++]??"");n.push(mp(l,t))}else if(s.startsWith("### "))n.push(`<h4>${je(s.slice(4))}</h4>`),o++;else if(s.startsWith("- ")){let l=[];for(;o<e.length&&(e[o]??"").startsWith("- ");)l.push((e[o++]??"").slice(2));n.push(`<ul class="md-list">${l.map(c=>`<li>${je(c)}</li>`).join("")}</ul>`)}else s.startsWith("> ")?(n.push(`<p class="md-quote">${je(s.slice(2))}</p>`),o++):(n.push(`<p class="md-p">${je(s)}</p>`),o++)}return n.join(`
`)}function hp(e,t,n){let o=e.replace(/\r\n/g,`
`).split(`
`);for(;o.length>0&&(o.at(-1)??"").trim()==="";)o.pop();for((o.at(-1)??"").trim()===t.trim()&&o.pop();o.length>0&&(o.at(-1)??"").trim()==="";)o.pop();n!==void 0&&(o.at(-1)??"").trim()===n&&o.pop();let s=new Map,i=[],l=[];s.set("",l);for(let h of o)if(h.startsWith("## ")){let y=h.slice(3).trim();l=[],s.set(y,l),i.push(y)}else l.push(h);let c=[],u=[],g=[];for(let h of s.get("")??[]){if(!h.trim()||h.startsWith("# "))continue;let y=/^(Config|Preset|Rows measured under|Guide (?:passive tree|skill set|item set|config set)s): (.*)$/.exec(h);y?c.push({label:y[1]??"",value:y[2]??""}):h.startsWith("> ")?u.push(h.slice(2)):g.push(h)}return{meta:c,warnings:u,notes:g,order:i,sections:s,notice:t}}function yp(e){let t=[],n=[],o=[],s=[],i=[],l=[],c=[],u="bullets";for(let g of e)if(g.startsWith("Quest rewards: "))c.push(g);else if(g.startsWith("### Profiles"))u="profiles";else if(g.startsWith("### Top differences"))u="top";else if(g.startsWith("### Yours is better")||g.startsWith("### Check your PoB config"))u="more",l.push({heading:g.slice(4).trim(),entries:[]});else if(g.trim())if(u==="bullets")g.startsWith("- ")?t.push(g.slice(2)):o.push(g);else if(u==="profiles")n.push(g);else{let h=/^(\d+)\. (.*)$/.exec(g),y=/^\s+- ([^:]+): (.*)$/.exec(g),w=u==="more"?l.at(-1)?.entries??[]:i,S=w.at(-1);h?w.push({title:g,lines:[]}):y&&S?S.lines.push({label:y[1]??"",value:y[2]??""}):s.push(g)}else continue;return{bullets:t,other:o,profiles:n,topIntro:s,tops:i,groups:l,notes:c}}function bp(e){let t=[],n=[],o=[],s=0;for(let i of e)if(i.trim().startsWith("|")){if(s++,s===1&&(o=Ot(i).map(ra)),s<=2)continue;let l=Ot(i);n.push({key:ra(l[0]??""),name:l[1]??"",category:l[2]??"",dps:l[3]??"",ehp:l[4]??"",flags:l[5]??""})}else i.trim()&&t.push(i);return{intro:t,head:o,rows:n}}function vp(e){let t=e.category.toLowerCase(),n="gems";return t==="item"||t==="jewel"||t==="anoint"?n="items":t==="tree"||t==="ascendancy"||t==="attribute"||t.startsWith("weapon-set-node")?n="tree":t==="config"&&(n="config"),e.source==="loop"?`${n} loop`:n}function wp(e,t,n){let o=[];if(e.source==="compare"){if(t.forEach((s,i)=>{(s.measuredBy==="compare"||s.measuredBy==="loop"?s.rowKeys??[]:[]).includes(e.key)&&o.push(i)}),o.length===0&&e.key.startsWith("slot:")){let s=e.key.slice(5);t.forEach((i,l)=>{i.kind==="item"&&i.slot===s&&o.push(l)})}return o}return t.forEach((s,i)=>{if(s.measuredBy!=="loop")return;let l=s.setKey;l&&e.flags.includes(l)&&o.push(i)}),o.length>0||t.forEach((s,i)=>{s.measuredBy==="loop"&&n[i]===e.name&&o.push(i)}),o}function kp(e){let t=e.filter(l=>l.kind==="item"||l.kind==="jewel");if(t.length===0)return null;let n=(l,c)=>l.kind==="jewel"?`Jewel socket ${l.nodeId}`:c==="user"&&l.userSlot&&l.userSlot!==l.slot?`your ${l.userSlot}`:l.slot,o=t.map(l=>vr(l.guide)),s=t.map(l=>vr(l.user)),i=l=>t.map((c,u)=>{let g=n(c,l),h=(l==="guide"?o:s)[u]??null,y=(l==="guide"?s:o)[u]??null;return{slot:g,item:h?bi(g,h,y):null}});return{guide:i("guide"),user:i("user")}}function Sp(e,t,n){if(e.detail)return e.detail;try{return gn(e,t,e.source==="loop"?n:void 0,t.rows.find(o=>o.key===e.key))}catch{return{label:e.name,guide:[],user:[]}}}function Er(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619)>>>0;return t.toString(36)}function xp(e){let{guide:t,user:n}=e.compare.mainSkill,o=e.tree??e.compare.tree,s=Er(JSON.stringify([t.gem,t.group,t.CombinedDPS,t.TotalDPS,t.FullDPS,o?.guide??null,e.version.tree.guide])),i=Er(JSON.stringify([n.gem,n.group,e.version.tree.user,e.compare.basis.configSetId?.user??null]));return`poe2gc:checklist:${s}:${i}`}function Rp(e,t,n,o=""){let s=Math.min(50,Math.abs(e)/t*50),i=e>=0?"pos":"neg";return`<span class="dbar ${o}" aria-hidden="true"><span class="dbar-cap l"></span><span class="dbar-cap r"></span><span class="dbar-fill ${i} ${kt(n)}" style="--w:${s.toFixed(3)}%"></span></span>`}function $r(e){return e.map(t=>`<span class="chip${t==="illegal"?" chip-warn":""}">${G(t)}</span>`).join('<span class="fsep">, </span>')}function Ir(e){return`<label class="done-toggle" title="Mark done (x)"><input type="checkbox" data-done="${G(e)}" aria-label="Mark done"><span class="done-box"></span></label>`}function Cp(e,t,n,o,s){return e.map((i,l)=>{let c=t[o[l]??-1];if(!c)return"";let u=s[c.i]??c.key,g=M=>i.lines.filter(Z=>Z.label===M).map(Z=>Z.value),h=g("On your build")[0]??"",y=/^DPS (.+?), EHP (.+)$/.exec(h),w=y?.[1]??c.dps,S=y?.[2]??c.ehp,A=/^(\d+\.) (.*)$/.exec(i.title),_=M=>g(M).map(Z=>`<div class="side"><span class="side-k">${M}:</span> <span class="side-v">${G(Z)}</span></div>`).join(""),N=g("Mod"),L=g("Flags").flatMap(Mr),K=new Set(["Guide","You","On your build","Mod","Flags","Verdict"]),E=i.lines.filter(M=>!K.has(M.label)).map(M=>`<div class="side"><span class="side-k">${G(M.label)}:</span> <span class="side-v">${G(M.value)}</span></div>`).join(""),V=(M,Z,fe,ce)=>`<span class="metric ${kt(Z)}"><span class="metric-name">${M}</span> ${Rp(fe,n,Z,"dbar-lg")} <span class="metric-val">${G(Z)}${ce?"":'<span class="sep">,</span>'}</span></span>`;return`<article class="top" data-top="${l}" data-key="${G(u)}" data-i="${c.i}" tabindex="0" aria-label="Open difference ${l+1}">
<header class="top-head"><h3 class="top-label"><span class="top-rank">${G(A?.[1]??"")}</span> <span>${G(A?.[2]??i.title)}</span></h3>${Ir(c.id)}</header>
<div class="top-metrics"><span class="on-build">On your build:</span> ${V("DPS",w,c.dpsV,!1)} ${V("EHP",S,c.ehpV,!0)}</div>
${sa(g("Verdict")[0],"adopt")}
<div class="top-sides">${_("Guide")}${_("You")}${E}</div>
${N.length>0?`${oa(N,"top-mods")}`:""}
${L.length>0?`<div class="chips"><span class="chips-k">Flags:</span> ${$r(L)}</div>`:""}
</article>`}).join(`
`)}function oa(e,t){let n=c=>c.startsWith("You have:")?"you":c.startsWith("Guide has:")?"guide":"",o=e.some(c=>n(c)==="you")&&e.some(c=>n(c)==="guide"),s=c=>{let u=n(c);return o&&u?`<li class="m-${u}">${G(c.slice(u==="you"?9:10).trim())}</li>`:`<li${o?` class="m-${u||"both"}"`:""}><span class="mod-k">Mod:</span> ${G(c)}</li>`};if(!o)return`<ul class="${t}">${e.map(s).join("")}</ul>`;let i=c=>e.filter(u=>(n(u)||"both")===c),l=(c,u)=>`<li class="mods-cap m-${c}" aria-hidden="true">${u}</li>`;return`<ul class="${t} mods-2col">${l("guide","Guide")}${i("guide").map(s).join("")}${l("you","You")}${i("you").map(s).join("")}${i("both").map(s).join("")}</ul>`}function sa(e,t){return e===void 0?"":`<p class="verdict v-${t}"><span class="verdict-k">Verdict:</span> <span class="verdict-v">${G(e)}</span></p>`}function Ap(e,t,n,o,s){let i=_=>e.lines.filter(N=>N.label===_).map(N=>N.value),l=/^(\d+\.) (.*)$/.exec(e.title),c=/^DPS (.+?), EHP (.+)$/.exec(i("On your build")[0]??""),u=c?.[1]??t.dps,g=c?.[2]??t.ehp,h=new Set(["Guide","You","On your build","Mod","Flags","Verdict"]),y=(_,N)=>`<div class="side"><span class="side-k">${G(_)}:</span> <span class="side-v">${G(N)}</span></div>`,w=[...i("Guide").map(_=>y("Guide",_)),...i("You").map(_=>y("You",_)),...e.lines.filter(_=>!h.has(_.label)).map(_=>y(_.label,_.value))].join(""),S=i("Mod"),A=i("Flags").flatMap(Mr);return`<article class="vcard vc-${o}" data-key="${G(s)}" data-i="${t.i}" tabindex="0" aria-label="Open difference ${G(t.name)}">
<header class="vc-head"><h4 class="vc-label"><span class="top-rank">${G(l?.[1]??`${n+1}.`)}</span> <span>${G(l?.[2]??e.title)}</span></h4>${Ir(t.id)}</header>
<div class="vc-metrics"><span class="on-build">On your build:</span> <span class="vc-m ${kt(u)}"><span class="vc-m-n">DPS</span> <span class="vc-m-v">${G(u)}</span><span class="sep">,</span></span> <span class="vc-m ${kt(g)}"><span class="vc-m-n">EHP</span> <span class="vc-m-v">${G(g)}</span></span></div>
${sa(i("Verdict")[0],o)}
<div class="top-sides vc-sides">${w}</div>
${S.length>0?`${oa(S,"top-mods vc-mods")}`:""}
${A.length>0?`<div class="chips"><span class="chips-k">Flags:</span> ${$r(A)}</div>`:""}
</article>`}function Pp(e,t,n,o){let s=l=>o.findIndex(c=>c===l||c.source===l.source&&c.key===l.key);return[{head:"Yours is better",list:"keep-yours",kind:"keep",sub:"Your version wins here: the guide's would not improve your build.",entries:t.keepYours},{head:"Check your PoB config",list:"config",kind:"config",sub:"A setting to check in PoB, not a build difference.",entries:t.configChecks}].map(l=>{let c=e.find(g=>g.heading.startsWith(l.head));if(!c||c.entries.length===0)return"";let u=c.entries.map((g,h)=>{let y=n[s(l.entries[h])];return y?Ap(g,y,h,l.kind,o[y.i]?.key??y.key):""}).join(`
`);return`<section class="vgroup vg-${l.kind}" data-list="${l.list}">
<div class="vg-head"><h3 class="vg-title">${G(c.heading)}</h3><p class="vg-sub">${G(l.sub)}</p></div>
<div class="vg-grid">${u}</div>
</section>`}).join(`
`)}function _p(e){let t=`${e.key} ${e.name} ${e.category} ${e.flags.join(" ")} ${e.detail.label}`.toLowerCase();return`<li class="row" data-row="${e.key.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}" data-i="${e.i}" data-dps="${e.dpsV}" data-ehp="${e.ehpV}" data-type="${e.type}" data-search="${G(t)}" tabindex="-1">
${Ir(e.id)}
<span class="c-rank">${e.i+1}</span>
<span class="c-name"><span class="row-name">${G(e.name)}</span></span>
<span class="c-cat">${G(e.category)}</span>
<span class="c-m ${kt(e.dps)}"><span class="num">${G(e.dps)}</span></span>
<span class="c-m ${kt(e.ehp)}"><span class="num">${G(e.ehp)}</span></span>
<span class="c-flags">${$r(e.flags)}</span>
</li>`}function Ep(e,t,n,o=!1){return`<details class="fold"${o?" open":""}><summary><span class="fold-title">${G(e)}</span><span class="fold-meta">${t}</span><span class="fold-chev" aria-hidden="true"></span></summary><div class="fold-body">${n}</div></details>`}var Mp=[["all","All"],["items","Items"],["gems","Gems & skill groups"],["tree","Tree"],["config","Config"],["loop","Loop"]],_r=["Config","Spirit","Tree","Checklist","Limits"],$p=new Set(["Summary","Ranked differences"]);function Tr(e,t=ti()){let{compare:n}=e,o=na(e),s=hp(o,e.notice,e.tool?Ft(e.tool):void 0),i=yp(s.sections.get("Summary")??[]),l=bp(s.sections.get("Ranked differences")??[]),c=(s.sections.get("Checklist")??[]).filter(x=>x.startsWith("- ")).map(x=>x.slice(2)),u=c.length===n.units.length?c.map(x=>x.split(" \u2014 ")[0]??""):[],g=e.rankedDifferences.map((x,Y)=>{let ue=l.rows[Y],Be=wp(x,n.units,u),Oe=Be.flatMap(he=>n.units[he]??[]);return{i:Y,id:`${x.source}|${x.key}`,key:ue?.key??x.key,name:ue?.name??x.name,category:ue?.category??x.category,dps:ue?.dps??"",ehp:ue?.ehp??"",dpsV:x.dpsPercent,ehpV:x.ehpPercent,flags:Mr(ue?.flags??""),type:vp(x),detail:Sp(x,n,Oe),items:kp(Oe),checklist:Be.flatMap(he=>u.length>0?c[he]??[]:[]),...(e.keepYours??[]).some(he=>he===x||he.source===x.source&&he.key===x.key)?{keepNote:`Keep yours. With the guide's version instead: DPS ${ue?.dps??""}, EHP ${ue?.ehp??""}.`}:{}}}),h=Math.max(1,...g.flatMap(x=>[Math.abs(x.dpsV),Math.abs(x.ehpV)])),y=e.topDifferences.map(x=>e.rankedDifferences.findIndex(Y=>Y===x||Y.source===x.source&&Y.key===x.key)),w={all:g.length};for(let x of g)for(let Y of x.type.split(" "))w[Y]=(w[Y]??0)+1;let A=(s.sections.get("Spirit")??[]).filter(x=>x.trim()&&!x.trim().startsWith("|")),_=[...s.warnings.map(x=>({kind:x.startsWith("Main skills differ")?"Main skill":"Version",text:x})),...s.notes.map(x=>({kind:x.startsWith("Guide main skill:")?"Main skill":"Weapon sets",text:x})),...A.map(x=>({kind:"Spirit",text:x}))],N=n.basis.rowsConfig==="realistic",L=n.mainSkill.guide.gem||"Guide check",K=s.sections.get("Config")??[],E=K.findIndex(x=>x.startsWith("### ")),V=Math.max(0,(E===-1?K:K.slice(0,E)).filter(x=>x.startsWith("|")).length-2),M=c.length===0?Gt(s.sections.get("Checklist")??[]):`<ul class="checklist">${c.map(x=>`<li><label><input type="checkbox" data-done="check|${Er(x)}"><span class="done-box"></span><span class="cl-text">${je(x)}</span></label></li>`).join("")}</ul>`,Z={Config:V>0?`${V} option${V===1?"":"s"}`:"",Spirit:A.length>0?`${A.length} warning${A.length===1?"":"s"}`:"",Checklist:c.length>0?`<span class="cl-progress">0</span> of ${c.length} done`:""},fe=[...s.order.filter(x=>!$p.has(x)&&!_r.includes(x)),..._r.filter(x=>s.sections.has(x))].map(x=>{let Y=x==="Checklist"?M:Gt(s.sections.get(x)??[]);return Ep(x,Z[x]??"",Y,!_r.includes(x))}),ce=l.head.length>0?l.head:[],be=(x,Y)=>G(ce[x]??Y),ie=g.length===0?Gt(l.intro):`<div class="toolbar">
<div class="filters" role="group" aria-label="Filter by type">${Mp.map(([x,Y])=>`<button type="button" class="filter${x==="all"?" on":""}" data-filter="${x}" aria-pressed="${x==="all"}">${Y}<span class="fcount">${w[x]??0}</span></button>`).join("")}</div>
<div class="sort" role="group" aria-label="Sort by"><span class="sort-k">Sort</span><button type="button" class="sort-btn" data-sort="dps" aria-pressed="false">DPS change<span class="sort-dir" aria-hidden="true"></span></button><button type="button" class="sort-btn" data-sort="ehp" aria-pressed="false">EHP change<span class="sort-dir" aria-hidden="true"></span></button></div>
<div class="search"><input type="search" class="search-input" placeholder="Search by name or key" aria-label="Search differences"><kbd>/</kbd></div>
<div class="progress"><span class="progress-n">0</span> of ${g.length} done</div>
</div>
<div class="list-head" aria-hidden="true"><div></div><div>#</div><div>${be(1,"Name")} / ${be(0,"Key")}</div><div>${be(2,"Category")}</div><div>${be(3,"DPS %")}</div><div>${be(4,"EHP %")}</div><div>${be(5,"Flags")}</div></div>
<ol class="list">${g.map(x=>_p(x)).join(`
`)}</ol>`,me={storageKey:xp(e),maxAbs:h,rows:g.map(({i:x,type:Y,...ue})=>ue)};return`<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>PoE2 Guide Check: ${G(L)}</title>
<style>${fi}</style>
</head>
<body>
<header class="bar"><div class="bar-in">
<div class="brand"><span class="brand-mark" aria-hidden="true"></span><span class="brand-name">Guide Check</span><span class="brand-sub">PoE2</span></div>
<div class="keys" aria-hidden="true"><span><kbd>/</kbd> search</span><span><kbd>j</kbd><kbd>k</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>x</kbd> done</span><span><kbd>Esc</kbd> close</span></div>
</div></header>
<main>
<section class="head">
<div class="who">
<h1><span class="who-skill">${G(L)}</span><span class="who-vs">Guide <span class="vs">vs</span> your build</span></h1>
<dl class="basis">${s.meta.map(x=>`<div><dt>${G(x.label)}:</dt> <dd>${G(x.value)}</dd></div>`).join("")}</dl>
<p class="notice">${G(s.notice)}</p>
</div>
<div class="summary">
<ul class="summary-list">${i.bullets.map(x=>`<li>${je(x)}</li>`).join("")}</ul>
${Gt(i.other)}
${i.profiles.length>0?`<h4 class="profiles-cap">Profiles</h4>${Gt(i.profiles,`tbl-profiles${N?" hl-realistic":""}`)}`:""}
</div>
</section>
${_.length>0?`<div class="attention" role="note">${_.map(x=>`<p class="att"><span class="att-kind">${x.kind}</span> <span class="att-text">${je(x.text)}</span></p>`).join("")}</div>`:""}
<section class="top-wrap">
<div class="block-head"><h2>Top differences</h2>${i.tops.length>0?`<p class="block-note">${i.topIntro.map(G).join(" ")}</p>`:""}</div>
${i.tops.length>0?`<div class="top-grid">${Cp(i.tops,g,h,y,e.rankedDifferences.map(x=>x.key))}</div>`:`<p class="empty">${i.topIntro.map(G).join(" ")}</p>`}
${Pp(i.groups,{keepYours:e.keepYours??[],configChecks:e.configChecks??[]},g,e.rankedDifferences)}
${i.notes.map(x=>`<p class="summary-note">${je(x)}</p>`).join("")}
</section>
<section class="ranked">
<div class="block-head"><h2>Ranked differences <span class="count">${g.length}</span></h2>${g.length>0?`<p class="block-note">${l.intro.map(G).join(" ")}</p>`:""}</div>
${ie}
</section>
<section class="folds">
${fe.join(`
`)}
</section>
</main>
${e.tool?`<footer class="notice tool-footer">${G(Ft(e.tool))}</footer>`:""}
<div class="scrim"></div>
<aside class="panel" aria-hidden="true" aria-label="Difference detail">
<div class="p-head"><div class="p-title"><h2></h2><div class="p-sub"></div></div><button type="button" class="p-close" aria-label="Close detail">Close <kbd>Esc</kbd></button></div>
<div class="p-body"></div>
</aside>
<script type="application/json" id="poe2gc-data">${fp(me)}<\/script>
<script>${pi}<\/script>
${ui({md:o,mainSkill:{guide:n.mainSkill.guide.gem??"",user:n.mainSkill.user.gem??""},treeVersion:e.version.tree.user??"",rows:me.rows},t)}</body>
</html>
`}R();async function Ip(e={}){var t=e,n=!!globalThis.window,o=!!globalThis.WorkerGlobalScope,s=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";if(s){let{createRequire:r}=await Promise.resolve().then(()=>(Ae(),$o));var i=r(self.location.href)}var l="./this.program",c=(r,a)=>{throw a},u=self.location.href,g="";function h(r){return t.locateFile?t.locateFile(r,g):g+r}var y,w;if(s){var S=i("node:fs");u.startsWith("file:")&&(g=i("node:path").dirname(i("node:url").fileURLToPath(u))+"/"),w=r=>{r=K(r)?new URL(r):r;var a=S.readFileSync(r);return a},y=async(r,a=!0)=>{r=K(r)?new URL(r):r;var d=S.readFileSync(r,a?void 0:"utf8");return d},process.argv.length>1&&(l=process.argv[1].replace(/\\/g,"/")),process.argv.slice(2),c=(r,a)=>{throw process.exitCode=r,a}}else if(n||o){try{g=new URL(".",u).href}catch{}o&&(w=r=>{var a=new XMLHttpRequest;return a.open("GET",r,!1),a.responseType="arraybuffer",a.send(null),new Uint8Array(a.response)}),y=async r=>{var a=await fetch(r,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw new Error(a.status+" : "+a.url)}}var A=console.log.bind(console),_=console.error.bind(console),N=!1,L,K=r=>r.startsWith("file://");class E{}class V extends E{}function M(){return zt.buffer}function Z(){if(!ae?.buffer?.resizable){var r=M();t.HEAP8=ae=new Int8Array(r),Wt=new Int16Array(r),t.HEAPU8=oe=new Uint8Array(r),B=new Int32Array(r),H=new Uint32Array(r),to=new Float64Array(r),ye=new BigInt64Array(r)}}function fe(){var r=t.preRun;r&&(typeof r=="function"&&(r=[r]),F.push(...r)),C(F)}function ce(){!t.noFSInit&&!p.initialized&&p.init(),ze.init(),Pt.N(),p.ignorePermissions=!1}function be(){var r=t.postRun;r&&(typeof r=="function"&&(r=[r]),$.push(...r)),C($)}function ie(r){throw t.onAbort?.(r),r=`Aborted(${r})`,_(r),N=!0,r+=". Build with -sASSERTIONS for more info.",new WebAssembly.RuntimeError(r)}var me;function x(){return t.locateFile?h("lua_engine.wasm"):new URL("lua_engine.wasm",self.location.href).href}function Y(r){if(w)return w(r);throw"both async and sync fetching of the wasm failed"}async function ue(r){try{return await y(r)}catch{}return Y(r)}async function Be(r,a){try{var d=await ue(r),f=await WebAssembly.instantiate(d,a);return f}catch(m){_(`failed to asynchronously prepare wasm: ${m}`),ie(m)}}async function Oe(r,a,d){if(!r&&!s)try{var f=fetch(a,{credentials:"same-origin"}),m=await WebAssembly.instantiateStreaming(f,d);return m}catch(b){_(`wasm streaming compile failed: ${b}`),_("falling back to ArrayBuffer instantiation")}return Be(a,d)}function he(){var r={a:Ua};return r}class Xe{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`,this.status=a}}var ae,C=r=>{for(;r.length>0;)r.shift()(t)},$=[],F=[],O=!0,j=r=>co(r),ee=()=>po(),oe,Se=globalThis.TextDecoder&&new TextDecoder,ve=(r,a,d,f)=>{var m=a+d;if(f)return m;for(;r[a]&&!(a>=m);)++a;return a},xe=(r,a=0,d,f)=>{var m=ve(r,a,d,f);if(m-a>16&&r.buffer&&Se)return Se.decode(r.subarray(a,m));for(var b="";a<m;){var v=r[a++];if(!(v&128)){b+=String.fromCharCode(v);continue}var k=r[a++]&63;if((v&224)==192){b+=String.fromCharCode((v&31)<<6|k);continue}var P=r[a++]&63;if((v&240)==224?v=(v&15)<<12|k<<6|P:v=(v&7)<<18|k<<12|P<<6|r[a++]&63,v<65536)b+=String.fromCharCode(v);else{var I=v-65536;b+=String.fromCharCode(55296|I>>10,56320|I&1023)}}return b},it={},Me=(r,a,d)=>{var f=a==null&&r>=1024&&r<158144;if(f){var m=it[r];if(m!=null)return m}return m=r?xe(oe,r,a,d):"",f&&(it[r]=m),m},xt=(...r)=>p.createDataFile(...r),An=[],Pn=async(r,a)=>{typeof Browser<"u"&&Browser.init();for(var d of An)if(d.canHandle(a))return d.handle(r,a);return r},q={isAbs:r=>r.charAt(0)==="/",splitPath:r=>/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(r).slice(1),normalizeArray:(r,a)=>{for(var d=0,f=r.length-1;f>=0;f--){var m=r[f];m==="."?r.splice(f,1):m===".."?(r.splice(f,1),d++):d&&(r.splice(f,1),d--)}if(a)for(;d;d--)r.unshift("..");return r},normalize:r=>{var a=q.isAbs(r),d=r.slice(-1)==="/";return r=q.normalizeArray(r.split("/").filter(f=>!!f),!a).join("/"),!r&&!a&&(r="."),r&&d&&(r+="/"),(a?"/":"")+r},dirname:r=>{var a=q.splitPath(r),d=a[0],f=a[1];return!d&&!f?".":(f&&(f=f.slice(0,-1)),d+f)},basename:r=>r&&r.match(/([^\/]+|\/)\/*$/)[1],join:(...r)=>q.normalize(r.join("/")),join2:(r,a)=>q.normalize(r+"/"+a)},at={resolve:(...r)=>{for(var a="",d=!1,f=r.length-1;f>=-1&&!d;f--){var m=f>=0?r[f]:p.cwd();if(typeof m!="string")throw new TypeError("Arguments to path.resolve must be strings");if(!m)return"";a=m+"/"+a,d=q.isAbs(m)}return a=q.normalizeArray(a.split("/").filter(b=>!!b),!d).join("/"),(d?"/":"")+a||"."},relative:(r,a)=>{r=at.resolve(r).slice(1),a=at.resolve(a).slice(1);function d(I){for(var z=0;z<I.length&&I[z]==="";z++);for(var W=I.length-1;W>=0&&I[W]==="";W--);return z>W?[]:I.slice(z,W-z+1)}for(var f=d(r.split("/")),m=d(a.split("/")),b=Math.min(f.length,m.length),v=b,k=0;k<b;k++)if(f[k]!==m[k]){v=k;break}var P=[];for(k=v;k<f.length;k++)P.push("..");return P=P.concat(m.slice(v)),P.join("/")}},Wr=null,Kr=null,ga=async()=>Wr,Ze=0,jr=()=>{Ze--,t.monitorRunDependencies?.(Ze),Ze||Kr()},zr=()=>{Ze||(Wr=new Promise(r=>Kr=r)),Ze++,t.monitorRunDependencies?.(Ze)},ma=async r=>{var a=await y(r);return new Uint8Array(a)},ha=r=>r,_n=async(r,a,d,f,m,b,v,k)=>{var P=a?at.resolve(q.join2(r,a)):r;ha(`cp ${P}`),zr();try{var I=d;typeof d=="string"&&(I=await ma(d)),I=await Pn(I,P),k?.(),b||xt(r,a,I,f,m,v)}finally{jr()}},Rt=r=>{for(var a=0,d=0;d<r.length;++d){var f=r.codePointAt(d);f<=127?a++:f<=2047?a+=2:f<=65535?a+=3:(a+=4,d++)}return a},qr=(r,a,d,f)=>{if(!(f>0))return 0;for(var m=d,b=d+f-1,v=0;v<r.length;++v){var k=r.codePointAt(v);if(k<=127){if(d>=b)break;a[d++]=k}else if(k<=2047){if(d+1>=b)break;a[d++]=192|k>>6,a[d++]=128|k&63}else if(k<=65535){if(d+2>=b)break;a[d++]=224|k>>12,a[d++]=128|k>>6&63,a[d++]=128|k&63}else{if(d+3>=b)break;a[d++]=240|k>>18,a[d++]=128|k>>12&63,a[d++]=128|k>>6&63,a[d++]=128|k&63,v++}}return a[d]=0,d-m},En=(r,a,d)=>{var f=d>0?d:Rt(r)+1,m=new Array(f),b=qr(r,m,0,m.length);return a&&(m.length=b),m},Hr=r=>(typeof r=="string"&&(r=En(r,!0)),r.subarray||(r=new Uint8Array(r)),r),Mn=(r,a)=>{var d=0;return r&&(d|=365),a&&(d|=146),d},ya=r=>{if(typeof r!="string")return r;var a={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090},d=a[r];if(typeof d>"u")throw new Error(`Unknown file open mode: ${r}`);return d},Vr=()=>{ie()},U={ops_table:null,mount(r){return U.createNode(null,"/",16895,0)},createNode(r,a,d,f){if(p.isBlkdev(d)||p.isFIFO(d))throw new p.ErrnoError(63);U.ops_table||={dir:{node:{getattr:U.node_ops.getattr,setattr:U.node_ops.setattr,lookup:U.node_ops.lookup,mknod:U.node_ops.mknod,rename:U.node_ops.rename,unlink:U.node_ops.unlink,rmdir:U.node_ops.rmdir,readdir:U.node_ops.readdir,symlink:U.node_ops.symlink},stream:{llseek:U.stream_ops.llseek}},file:{node:{getattr:U.node_ops.getattr,setattr:U.node_ops.setattr},stream:{llseek:U.stream_ops.llseek,read:U.stream_ops.read,write:U.stream_ops.write,mmap:U.stream_ops.mmap,msync:U.stream_ops.msync}},link:{node:{getattr:U.node_ops.getattr,setattr:U.node_ops.setattr,readlink:U.node_ops.readlink},stream:{}},chrdev:{node:{getattr:U.node_ops.getattr,setattr:U.node_ops.setattr},stream:p.chrdev_stream_ops}};var m=p.createNode(r,a,d,f);return p.isDir(m.mode)?(m.node_ops=U.ops_table.dir.node,m.stream_ops=U.ops_table.dir.stream,m.contents={}):p.isFile(m.mode)?(m.node_ops=U.ops_table.file.node,m.stream_ops=U.ops_table.file.stream,m.usedBytes=0,m.contents=U.emptyFileContents??=new Uint8Array(0)):p.isLink(m.mode)?(m.node_ops=U.ops_table.link.node,m.stream_ops=U.ops_table.link.stream):p.isChrdev(m.mode)&&(m.node_ops=U.ops_table.chrdev.node,m.stream_ops=U.ops_table.chrdev.stream),m.atime=m.mtime=m.ctime=Date.now(),r&&(r.contents[a]=m,r.atime=r.mtime=r.ctime=m.atime),m},getFileDataAsTypedArray(r){return r.contents.subarray(0,r.usedBytes)},expandFileStorage(r,a){var d=r.contents.length;if(!(d>=a)){a=Math.max(a,d*(d<1048576?2:1.125)>>>0),d&&(a=Math.max(a,256));var f=U.getFileDataAsTypedArray(r);r.contents=new Uint8Array(a),r.contents.set(f)}},resizeFileStorage(r,a){if(r.usedBytes!=a){var d=r.contents;r.contents=new Uint8Array(a),r.contents.set(d.subarray(0,Math.min(a,r.usedBytes))),r.usedBytes=a}},node_ops:{getattr(r){var a={};return a.dev=p.isChrdev(r.mode)?r.id:1,a.ino=r.id,a.mode=r.mode,a.nlink=1,a.uid=0,a.gid=0,a.rdev=r.rdev,p.isDir(r.mode)?a.size=4096:p.isFile(r.mode)?a.size=r.usedBytes:p.isLink(r.mode)?a.size=r.link.length:a.size=0,a.atime=new Date(r.atime),a.mtime=new Date(r.mtime),a.ctime=new Date(r.ctime),a.blksize=4096,a.blocks=Math.ceil(a.size/a.blksize),a},setattr(r,a){for(let d of["mode","atime","mtime","ctime"])a[d]!=null&&(r[d]=a[d]);a.size!==void 0&&U.resizeFileStorage(r,a.size)},lookup(r,a){throw U.doesNotExistError||(U.doesNotExistError=new p.ErrnoError(44),U.doesNotExistError.stack="<generic error, no stack>"),U.doesNotExistError},mknod(r,a,d,f){return U.createNode(r,a,d,f)},rename(r,a,d){var f;try{f=p.lookupNode(a,d)}catch{}if(f&&p.isDir(r.mode))for(var m in f.contents)throw new p.ErrnoError(55);delete r.parent.contents[r.name],a.contents[d]=r,r.name=d,a.ctime=a.mtime=r.parent.ctime=r.parent.mtime=Date.now()},unlink(r,a){delete r.contents[a],r.ctime=r.mtime=Date.now()},rmdir(r,a){var d=p.lookupNode(r,a);for(var f in d.contents)throw new p.ErrnoError(55);delete r.contents[a],r.ctime=r.mtime=Date.now()},readdir(r){return[".","..",...Object.keys(r.contents)]},symlink(r,a,d){var f=U.createNode(r,a,41471,0);return f.link=d,f},readlink(r){if(!p.isLink(r.mode))throw new p.ErrnoError(28);return r.link}},stream_ops:{read(r,a,d,f,m){var b=r.node.contents;if(m>=r.node.usedBytes)return 0;var v=Math.min(r.node.usedBytes-m,f);return a.set(b.subarray(m,m+v),d),v},write(r,a,d,f,m,b){if(a.buffer===ae.buffer&&(b=!1),!f)return 0;var v=r.node;return v.mtime=v.ctime=Date.now(),b?(v.contents=a.subarray(d,d+f),v.usedBytes=f):!v.usedBytes&&!m?(v.contents=a.slice(d,d+f),v.usedBytes=f):(U.expandFileStorage(v,m+f),v.contents.set(a.subarray(d,d+f),m),v.usedBytes=Math.max(v.usedBytes,m+f)),f},llseek(r,a,d){var f=a;if(d===1?f+=r.position:d===2&&p.isFile(r.node.mode)&&(f+=r.node.usedBytes),f<0)throw new p.ErrnoError(28);return f},mmap(r,a,d,f,m){if(!p.isFile(r.node.mode))throw new p.ErrnoError(43);var b,v,k=r.node.contents;if(!(m&2)&&k.buffer===ae.buffer)v=!1,b=k.byteOffset;else{if(v=!0,b=Vr(),!b)throw new p.ErrnoError(48);k&&((d>0||d+a<k.length)&&(k.subarray?k=k.subarray(d,d+a):k=k.slice(d,d+a)),ae.set(k,b))}return{ptr:b,allocated:v}},msync(r,a,d,f,m){return U.stream_ops.write(r,a,0,f,d,!1),0}}},$n=[],ba=()=>{if(!$n.length){var r=null;if(s){var a=Buffer.alloc(256),d=0;try{d=S.readSync(process.stdin.fd,a,0,256)}catch(f){if(f.toString().includes("EOF"))d=0;else throw f}d>0&&(r=a.toString("utf-8",0,d))}else globalThis.window?.prompt&&(r=window.prompt("Input: "),r!==null&&(r+=`
`));if(!r)return null;$n=En(r,!0)}return $n.shift()},ze={ttys:[],init(){},shutdown(){},register(r,a){ze.ttys[r]={input:[],output:[],ops:a},p.registerDevice(r,ze.stream_ops)},stream_ops:{open(r){var a=ze.ttys[r.node.rdev];if(!a)throw new p.ErrnoError(43);r.tty=a,r.seekable=!1},close(r){r.tty.ops.fsync(r.tty)},fsync(r){r.tty.ops.fsync(r.tty)},read(r,a,d,f,m){if(!r.tty||!r.tty.ops.get_char)throw new p.ErrnoError(60);for(var b=0,v=0;v<f;v++){var k;try{k=r.tty.ops.get_char(r.tty)}catch{throw new p.ErrnoError(29)}if(k===void 0&&!b)throw new p.ErrnoError(6);if(k==null||(b++,a[d+v]=k,k===10))break}return b&&(r.node.atime=Date.now()),b},write(r,a,d,f,m){if(!r.tty||!r.tty.ops.put_char)throw new p.ErrnoError(60);try{for(var b=0;b<f;b++)r.tty.ops.put_char(r.tty,a[d+b])}catch{throw new p.ErrnoError(29)}return f&&(r.node.mtime=r.node.ctime=Date.now()),b}},default_tty_ops:{get_char(r){return ba()},put_char(r,a){a===null||a===10?(A(xe(r.output)),r.output=[]):a!=0&&r.output.push(a)},fsync(r){r.output?.length>0&&(A(xe(r.output)),r.output=[])},ioctl_tcgets(r){return{c_iflag:25856,c_oflag:5,c_cflag:191,c_lflag:35387,c_cc:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},ioctl_tcsets(r,a,d){return 0},ioctl_tiocgwinsz(r){return[24,80]}},default_tty1_ops:{put_char(r,a){a===null||a===10?(_(xe(r.output)),r.output=[]):a!=0&&r.output.push(a)},fsync(r){r.output?.length>0&&(_(xe(r.output)),r.output=[])}}},va=()=>{if(s){var r=i("node:crypto");return a=>(r.randomFillSync(a),0)}return a=>(crypto.getRandomValues(a),0)},In=r=>(In=va())(r),p={root:null,mounts:[],devices:{},streams:[],nextInode:1,nameTable:[],currentPath:"/",initialized:!1,ignorePermissions:!0,syncFSRequests:0,ErrnoError:class{name="ErrnoError";constructor(r){this.errno=r}},FSStream:class{shared={};get object(){return this.node}set object(r){this.node=r}get isRead(){return(this.flags&2097155)!==1}get isWrite(){return(this.flags&2097155)!==0}get isAppend(){return this.flags&1024}get flags(){return this.shared.flags}set flags(r){this.shared.flags=r}get position(){return this.shared.position}set position(r){this.shared.position=r}},FSNode:class{node_ops={};stream_ops={};readMode=365;writeMode=146;mounted=null;constructor(r,a,d,f){r||(r=this),this.parent=r,this.mount=r.mount,this.id=p.nextInode++,this.name=a,this.mode=d,this.rdev=f,this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&this.readMode)===this.readMode}set read(r){r?this.mode|=this.readMode:this.mode&=~this.readMode}get write(){return(this.mode&this.writeMode)===this.writeMode}set write(r){r?this.mode|=this.writeMode:this.mode&=~this.writeMode}get isFolder(){return p.isDir(this.mode)}get isDevice(){return p.isChrdev(this.mode)}addListener(r,a=!1){var d={cb:r,exclusive:a},f=this.listeners??=new Set;return f.add(d),{listeners:f,entry:d}}notifyListeners(r){if(this.listeners){var a;for(var d of this.listeners)d.exclusive?(a||=[]).push(d):d.cb(r);if(a){var f=(this.exclTurn||0)%a.length;this.exclTurn=f+1,a[f].cb(r)}}}},lookupPath(r,a={}){if(!r)throw new p.ErrnoError(44);a.follow_mount??=!0,q.isAbs(r)||(r=p.cwd()+"/"+r);e:for(var d=0;d<40;d++){for(var f=r.split("/").filter(I=>!!I),m=p.root,b="/",v=0;v<f.length;v++){var k=v===f.length-1;if(k&&a.parent)break;if(f[v]!=="."){if(f[v]===".."){if(b=q.dirname(b),p.isRoot(m)){r=b+"/"+f.slice(v+1).join("/"),d--;continue e}else m=m.parent;continue}b=q.join2(b,f[v]);try{m=p.lookupNode(m,f[v])}catch(I){if(I?.errno===44&&k&&a.noent_okay)return{path:b};throw I}if(p.isMountpoint(m)&&(!k||a.follow_mount)&&(m=m.mounted.root),p.isLink(m.mode)&&(!k||a.follow)){if(!m.node_ops.readlink)throw new p.ErrnoError(52);var P=m.node_ops.readlink(m);q.isAbs(P)||(P=q.dirname(b)+"/"+P),r=P+"/"+f.slice(v+1).join("/");continue e}}}return{path:b,node:m}}throw new p.ErrnoError(32)},getPath(r){for(var a;;){if(p.isRoot(r)){var d=r.mount.mountpoint;return a?d[d.length-1]!=="/"?`${d}/${a}`:d+a:d}a=a?`${r.name}/${a}`:r.name,r=r.parent}},hashName(r,a){for(var d=0,f=0;f<a.length;f++)d=(d<<5)-d+a.charCodeAt(f)|0;return(r+d>>>0)%p.nameTable.length},hashAddNode(r){var a=p.hashName(r.parent.id,r.name);r.name_next=p.nameTable[a],p.nameTable[a]=r},hashRemoveNode(r){var a=p.hashName(r.parent.id,r.name);if(p.nameTable[a]===r)p.nameTable[a]=r.name_next;else for(var d=p.nameTable[a];d;){if(d.name_next===r){d.name_next=r.name_next;break}d=d.name_next}},lookupNode(r,a){var d=p.mayLookup(r);if(d)throw new p.ErrnoError(d);for(var f=p.hashName(r.id,a),m=p.nameTable[f];m;m=m.name_next){var b=m.name;if(m.parent.id===r.id&&b===a)return m}return p.lookup(r,a)},createNode(r,a,d,f){var m=new p.FSNode(r,a,d,f);return p.hashAddNode(m),m},destroyNode(r){p.hashRemoveNode(r)},isRoot(r){return r===r.parent},isMountpoint(r){return!!r.mounted},isFile(r){return(r&61440)===32768},isDir(r){return(r&61440)===16384},isLink(r){return(r&61440)===40960},isChrdev(r){return(r&61440)===8192},isBlkdev(r){return(r&61440)===24576},isFIFO(r){return(r&61440)===4096},isSocket(r){return(r&49152)===49152},flagsToPermissionString(r){var a=["r","w","rw"][r&3];return r&512&&(a+="w"),a},nodePermissions(r,a){return p.ignorePermissions?0:a.includes("r")&&!(r.mode&292)||a.includes("w")&&!(r.mode&146)||a.includes("x")&&!(r.mode&73)?2:0},mayLookup(r){if(!p.isDir(r.mode))return 54;var a=p.nodePermissions(r,"x");return a||(r.node_ops.lookup?0:2)},mayCreate(r,a){if(!p.isDir(r.mode))return 54;try{return p.lookupNode(r,a),20}catch{}return p.nodePermissions(r,"wx")},mayDelete(r,a,d){var f;try{f=p.lookupNode(r,a)}catch(b){return b.errno}var m=p.nodePermissions(r,"wx");if(m)return m;if(d){if(!p.isDir(f.mode))return 54;if(p.isRoot(f)||p.getPath(f)===p.cwd())return 10}else if(p.isDir(f.mode))return 31;return 0},mayOpen(r,a){if(!r)return 44;if(p.isLink(r.mode))return 32;var d=p.flagsToPermissionString(a);return p.isDir(r.mode)&&(d!=="r"||a&576)?31:p.nodePermissions(r,d)},checkOpExists(r,a){if(!r)throw new p.ErrnoError(a);return r},nextfd(){for(var r=0;r<=4096;r++)if(!p.streams[r])return r;throw new p.ErrnoError(33)},getStreamChecked(r){var a=p.getStream(r);if(!a)throw new p.ErrnoError(8);return a},getStream:r=>p.streams[r],createStream(r,a=-1){return r=Object.assign(new p.FSStream,r),a==-1&&(a=p.nextfd()),r.fd=a,p.streams[a]=r,r},closeStream(r){p.streams[r]=null},dupStream(r,a=-1){var d=p.createStream(r,a);return d.stream_ops?.dup?.(d),d},doSetAttr(r,a,d){var f=r?.stream_ops.setattr,m=f?r:a;f??=a.node_ops.setattr,p.checkOpExists(f,63);try{f(m,d)}catch(b){throw b instanceof RangeError?new p.ErrnoError(22):b}},chrdev_stream_ops:{open(r){var a=p.getDevice(r.node.rdev);r.stream_ops=a.stream_ops,r.stream_ops.open?.(r)},llseek(){throw new p.ErrnoError(70)}},major:r=>r>>8,minor:r=>r&255,makedev:(r,a)=>r<<8|a,registerDevice(r,a){p.devices[r]={stream_ops:a}},getDevice:r=>p.devices[r],getMounts(r){for(var a=[],d=[r];d.length;){var f=d.pop();a.push(f),d.push(...f.mounts)}return a},syncfs(r,a){typeof r=="function"&&(a=r,r=!1),p.syncFSRequests++,p.syncFSRequests>1&&_(`warning: ${p.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`);var d=p.getMounts(p.root.mount),f=0;function m(k){return p.syncFSRequests--,a(k)}function b(k){if(k)return b.errored?void 0:(b.errored=!0,m(k));++f>=d.length&&m(null)}for(var v of d)v.type.syncfs?v.type.syncfs(v,r,b):b(null)},mount(r,a,d){var f=d==="/",m=!d,b;if(f&&p.root)throw new p.ErrnoError(10);if(!f&&!m){var v=p.lookupPath(d,{follow_mount:!1});if(d=v.path,b=v.node,p.isMountpoint(b))throw new p.ErrnoError(10);if(!p.isDir(b.mode))throw new p.ErrnoError(54)}var k={type:r,opts:a,mountpoint:d,mounts:[]},P=r.mount(k);return P.mount=k,k.root=P,f?p.root=P:b&&(b.mounted=k,b.mount&&b.mount.mounts.push(k)),P},unmount(r){var a=p.lookupPath(r,{follow_mount:!1});if(!p.isMountpoint(a.node))throw new p.ErrnoError(28);var d=a.node,f=d.mounted,m=p.getMounts(f);for(var[b,v]of Object.entries(p.nameTable))for(;v;){var k=v.name_next;m.includes(v.mount)&&p.destroyNode(v),v=k}d.mounted=null;var P=d.mount.mounts.indexOf(f);d.mount.mounts.splice(P,1)},lookup(r,a){return r.node_ops.lookup(r,a)},mknod(r,a,d){var f=p.lookupPath(r,{parent:!0}),m=f.node,b=q.basename(r);if(!b)throw new p.ErrnoError(28);if(b==="."||b==="..")throw new p.ErrnoError(20);var v=p.mayCreate(m,b);if(v)throw new p.ErrnoError(v);if(!m.node_ops.mknod)throw new p.ErrnoError(63);return m.node_ops.mknod(m,b,a,d)},statfs(r){return p.statfsNode(p.lookupPath(r,{follow:!0}).node)},statfsStream(r){return p.statfsNode(r.node)},statfsNode(r){var a={bsize:4096,frsize:4096,blocks:1e6,bfree:5e5,bavail:5e5,files:p.nextInode,ffree:p.nextInode-1,fsid:42,flags:2,namelen:255};return r.node_ops.statfs&&Object.assign(a,r.node_ops.statfs(r.mount.opts.root)),a},create(r,a=438){return a&=4095,a|=32768,p.mknod(r,a,0)},mkdir(r,a=511){return a&=1023,a|=16384,p.mknod(r,a,0)},mkdirTree(r,a=511){var d=r.split("/"),f="";for(var m of d)if(m){(f||q.isAbs(r))&&(f+="/"),f+=m;try{p.mkdir(f,a)}catch(b){if(b.errno!=20)throw b}}},mkdev(r,a,d){return typeof d>"u"&&(d=a,a=438),a|=8192,p.mknod(r,a,d)},symlink(r,a){if(!at.resolve(r))throw new p.ErrnoError(44);var d=p.lookupPath(a,{parent:!0}),f=d.node;if(!f)throw new p.ErrnoError(44);var m=q.basename(a),b=p.mayCreate(f,m);if(b)throw new p.ErrnoError(b);if(!f.node_ops.symlink)throw new p.ErrnoError(63);return f.node_ops.symlink(f,m,r)},link(r,a,d){var f=p.lookupPath(a,{parent:!0}),m=f.node;if(!m)throw new p.ErrnoError(44);var b=q.basename(a),v=p.mayCreate(m,b);if(v)throw new p.ErrnoError(v);if(!m.node_ops.link)throw new p.ErrnoError(34);return m.node_ops.link(m,b,r,d)},rename(r,a){var d=q.dirname(r),f=q.dirname(a),m=q.basename(r),b=q.basename(a),v,k,P;if(v=p.lookupPath(r,{parent:!0}),k=v.node,v=p.lookupPath(a,{parent:!0}),P=v.node,!k||!P)throw new p.ErrnoError(44);if(k.mount!==P.mount)throw new p.ErrnoError(75);var I=p.lookupNode(k,m),z=at.relative(r,f);if(z.charAt(0)!==".")throw new p.ErrnoError(28);if(z=at.relative(a,d),z.charAt(0)!==".")throw new p.ErrnoError(55);var W;try{W=p.lookupNode(P,b)}catch{}if(I!==W){var T=p.isDir(I.mode),D=p.mayDelete(k,m,T);if(D)throw new p.ErrnoError(D);if(D=W?p.mayDelete(P,b,T):p.mayCreate(P,b),D)throw new p.ErrnoError(D);if(!k.node_ops.rename)throw new p.ErrnoError(63);if(p.isMountpoint(I)||W&&p.isMountpoint(W))throw new p.ErrnoError(10);if(P!==k&&(D=p.nodePermissions(k,"w"),D))throw new p.ErrnoError(D);p.hashRemoveNode(I);try{k.node_ops.rename(I,P,b),W&&p.hashRemoveNode(W),I.parent=P}catch(te){throw te}finally{p.hashAddNode(I)}}},rmdir(r){var a=p.lookupPath(r,{parent:!0}),d=a.node,f=q.basename(r),m=p.lookupNode(d,f),b=p.mayDelete(d,f,!0);if(b)throw new p.ErrnoError(b);if(!d.node_ops.rmdir)throw new p.ErrnoError(63);if(p.isMountpoint(m))throw new p.ErrnoError(10);d.node_ops.rmdir(d,f),p.destroyNode(m)},readdir(r){var a=p.lookupPath(r,{follow:!0}),d=a.node,f=p.checkOpExists(d.node_ops.readdir,54);return f(d)},unlink(r){var a=p.lookupPath(r,{parent:!0}),d=a.node;if(!d)throw new p.ErrnoError(44);var f=q.basename(r),m=p.lookupNode(d,f),b=p.mayDelete(d,f,!1);if(b)throw new p.ErrnoError(b);if(!d.node_ops.unlink)throw new p.ErrnoError(63);if(p.isMountpoint(m))throw new p.ErrnoError(10);d.node_ops.unlink(d,f),p.destroyNode(m)},readlink(r){var a=p.lookupPath(r),d=a.node;if(!d)throw new p.ErrnoError(44);if(!d.node_ops.readlink)throw new p.ErrnoError(28);return d.node_ops.readlink(d)},stat(r,a=!1){var d=p.lookupPath(r,{follow:!a}),f=d.node,m=p.checkOpExists(f.node_ops.getattr,63);return m(f)},fstat(r){var a=p.getStreamChecked(r),d=a.node,f=a.stream_ops.getattr,m=f?a:d;return f??=d.node_ops.getattr,p.checkOpExists(f,63),f(m)},lstat(r){return p.stat(r,!0)},doChmod(r,a,d,f=!1){p.doSetAttr(r,a,{mode:d&4095|a.mode&-4096,ctime:Date.now(),dontFollow:f})},chmod(r,a,d=!1){var f;if(typeof r=="string"){var m=p.lookupPath(r,{follow:!d});f=m.node}else f=r;p.doChmod(null,f,a,d)},lchmod(r,a){p.chmod(r,a,!0)},fchmod(r,a){var d=p.getStreamChecked(r);p.doChmod(d,d.node,a,!1)},doChown(r,a,d=!1){p.doSetAttr(r,a,{timestamp:Date.now(),dontFollow:d})},chown(r,a,d,f=!1){var m;if(typeof r=="string"){var b=p.lookupPath(r,{follow:!f});m=b.node}else m=r;p.doChown(null,m,f)},lchown(r,a,d){p.chown(r,a,d,!0)},fchown(r,a,d){var f=p.getStreamChecked(r);p.doChown(f,f.node,!1)},doTruncate(r,a,d){if(p.isDir(a.mode))throw new p.ErrnoError(31);if(!p.isFile(a.mode))throw new p.ErrnoError(28);var f=p.nodePermissions(a,"w");if(f)throw new p.ErrnoError(f);p.doSetAttr(r,a,{size:d,timestamp:Date.now()})},truncate(r,a){if(a<0)throw new p.ErrnoError(28);var d;if(typeof r=="string"){var f=p.lookupPath(r,{follow:!0});d=f.node}else d=r;p.doTruncate(null,d,a)},ftruncate(r,a){var d=p.getStreamChecked(r);if(a<0||(d.flags&2097155)===0)throw new p.ErrnoError(28);p.doTruncate(d,d.node,a)},utime(r,a,d,f=!1){var m=p.lookupPath(r,{follow:!f});p.doSetAttr(null,m.node,{atime:a,mtime:d,dontFollow:f})},open(r,a,d=438){if(r==="")throw new p.ErrnoError(44);a=ya(a),a&64?d=d&4095|32768:d=0;var f,m;typeof r=="object"?f=r:(m=r.endsWith("/"),{node:f,path:r}=p.lookupPath(r,{follow:!(a&131072),noent_okay:!0}));var b=!1;if(a&64)if(f){if(a&128)throw new p.ErrnoError(20)}else{if(m)throw new p.ErrnoError(31);f=p.mknod(r,d|511,0),b=!0}if(!f)throw new p.ErrnoError(44);if(p.isChrdev(f.mode)&&(a&=-513),a&65536&&!p.isDir(f.mode))throw new p.ErrnoError(54);if(!b){var v=p.mayOpen(f,a);if(v)throw new p.ErrnoError(v)}a&512&&!b&&p.truncate(f,0),a&=-131713;var k=p.createStream({node:f,path:p.getPath(f),flags:a,seekable:!0,position:0,stream_ops:f.stream_ops,ungotten:[],error:!1});return k.stream_ops.open&&k.stream_ops.open(k),b&&p.chmod(f,d&511),k},close(r){if(p.isClosed(r))throw new p.ErrnoError(8);r.getdents&&(r.getdents=null),r.node?.notifyListeners(32);try{r.stream_ops.close&&r.stream_ops.close(r)}catch(a){throw a}finally{p.closeStream(r.fd)}r.fd=null},isClosed(r){return r.fd===null},llseek(r,a,d){if(p.isClosed(r))throw new p.ErrnoError(8);if(!r.seekable||!r.stream_ops.llseek)throw new p.ErrnoError(70);if(d!=0&&d!=1&&d!=2)throw new p.ErrnoError(28);return r.position=r.stream_ops.llseek(r,a,d),r.ungotten=[],r.position},read(r,a,d,f,m){if(f<0||m<0)throw new p.ErrnoError(28);if(p.isClosed(r))throw new p.ErrnoError(8);if((r.flags&2097155)===1)throw new p.ErrnoError(8);if(p.isDir(r.node.mode))throw new p.ErrnoError(31);if(!r.stream_ops.read)throw new p.ErrnoError(28);var b=typeof m<"u";if(!b)m=r.position;else if(!r.seekable)throw new p.ErrnoError(70);var v=r.stream_ops.read(r,a,d,f,m);return b||(r.position+=v),v},write(r,a,d,f,m,b){if(f<0||m<0)throw new p.ErrnoError(28);if(p.isClosed(r))throw new p.ErrnoError(8);if((r.flags&2097155)===0)throw new p.ErrnoError(8);if(p.isDir(r.node.mode))throw new p.ErrnoError(31);if(!r.stream_ops.write)throw new p.ErrnoError(28);r.seekable&&r.flags&1024&&p.llseek(r,0,2);var v=typeof m<"u";if(!v)m=r.position;else if(!r.seekable)throw new p.ErrnoError(70);var k=r.stream_ops.write(r,a,d,f,m,b);return v||(r.position+=k),k},mmap(r,a,d,f,m){if(f&2&&!(m&2)&&(r.flags&2097155)!==2)throw new p.ErrnoError(2);if((r.flags&2097155)===1)throw new p.ErrnoError(2);if(!r.stream_ops.mmap)throw new p.ErrnoError(43);if(!a)throw new p.ErrnoError(28);return r.stream_ops.mmap(r,a,d,f,m)},msync(r,a,d,f,m){return r.stream_ops.msync?r.stream_ops.msync(r,a,d,f,m):0},ioctl(r,a,d){if(!r.stream_ops.ioctl)throw new p.ErrnoError(59);return r.stream_ops.ioctl(r,a,d)},readFile(r,a={}){a.flags??=0,a.encoding??="binary",a.encoding!=="utf8"&&a.encoding!=="binary"&&ie(`Invalid encoding type "${a.encoding}"`);var d=p.open(r,a.flags),f=p.stat(r),m=f.size,b=new Uint8Array(m);return p.read(d,b,0,m,0),a.encoding==="utf8"&&(b=xe(b)),p.close(d),b},writeFile(r,a,d={}){d.flags??=577;var f=p.open(r,d.flags,d.mode);a=Hr(a),p.write(f,a,0,a.byteLength,void 0,d.canOwn),p.close(f)},cwd:()=>p.currentPath,chdir(r){var a=p.lookupPath(r,{follow:!0});if(a.node===null)throw new p.ErrnoError(44);if(!p.isDir(a.node.mode))throw new p.ErrnoError(54);var d=p.nodePermissions(a.node,"x");if(d)throw new p.ErrnoError(d);p.currentPath=a.path},createDefaultDirectories(){p.mkdir("/tmp"),p.mkdir("/home"),p.mkdir("/home/web_user")},createDefaultDevices(){p.mkdir("/dev"),p.registerDevice(p.makedev(1,3),{read:()=>0,write:(f,m,b,v)=>v,llseek:()=>0}),p.mkdev("/dev/null",p.makedev(1,3)),ze.register(p.makedev(5,0),ze.default_tty_ops),ze.register(p.makedev(6,0),ze.default_tty1_ops),p.mkdev("/dev/tty",p.makedev(5,0)),p.mkdev("/dev/tty1",p.makedev(6,0));var r=new Uint8Array(1024),a=0,d=()=>(a||(In(r),a=r.byteLength),r[--a]);p.createDevice("/dev","random",d),p.createDevice("/dev","urandom",d),p.mkdir("/dev/shm"),p.mkdir("/dev/shm/tmp")},createSpecialDirectories(){p.mkdir("/proc");var r=p.mkdir("/proc/self");p.mkdir("/proc/self/fd"),p.mount({mount(){var a=p.createNode(r,"fd",16895,73);return a.stream_ops={llseek:U.stream_ops.llseek},a.node_ops={lookup(d,f){var m=+f,b=p.getStreamChecked(m),v={parent:null,mount:{mountpoint:"fake"},node_ops:{readlink:()=>b.path},id:m+1};return v.parent=v,v},readdir(){return Array.from(p.streams.entries()).filter(([d,f])=>f).map(([d,f])=>d.toString())}},a}},{},"/proc/self/fd")},createStandardStreams(r,a,d){r?p.createDevice("/dev","stdin",r):p.symlink("/dev/tty","/dev/stdin"),a?p.createDevice("/dev","stdout",null,a):p.symlink("/dev/tty","/dev/stdout"),d?p.createDevice("/dev","stderr",null,d):p.symlink("/dev/tty1","/dev/stderr"),p.open("/dev/stdin",0),p.open("/dev/stdout",1),p.open("/dev/stderr",1)},staticInit(){p.nameTable.length=4096,p.mount(U,{},"/"),p.createDefaultDirectories(),p.createDefaultDevices(),p.createSpecialDirectories()},init(r,a,d){p.initialized=!0,r??=t.stdin,a??=t.stdout,d??=t.stderr,p.createStandardStreams(r,a,d)},quit(){p.initialized=!1;for(var r of p.streams)r&&p.close(r)},analyzePath(r,a=!1){try{var d=p.lookupPath(r,{follow:!a});r=d.path}catch{}var f={isRoot:!1,exists:!1,error:0,name:null,path:null,object:null,parentExists:!1,parentPath:null,parentObject:null};try{d=p.lookupPath(r,{parent:!0}),f.parentExists=!0,f.parentPath=d.path,f.parentObject=d.node,f.name=q.basename(r),d=p.lookupPath(r,{follow:!a}),f.exists=!0,f.path=d.path,f.object=d.node,f.name=d.node.name,f.isRoot=d.path==="/"}catch(m){f.error=m.errno}return f},createPath(r,a,d,f){r=typeof r=="string"?r:p.getPath(r);for(var m=a.split("/").reverse();m.length;){var b=m.pop();if(b){var v=q.join2(r,b);try{p.mkdir(v)}catch(k){if(k.errno!=20)throw k}r=v}}return v},createFile(r,a,d,f,m){var b=q.join2(typeof r=="string"?r:p.getPath(r),a),v=Mn(f,m);return p.create(b,v)},createDataFile(r,a,d,f,m,b){var v=a;r&&(r=typeof r=="string"?r:p.getPath(r),v=a?q.join2(r,a):r);var k=Mn(f,m),P=p.create(v,k);if(d){d=Hr(d),p.chmod(P,k|146);var I=p.open(P,577);p.write(I,d,0,d.length,0,b),p.close(I),p.chmod(P,k)}},createDevice(r,a,d,f){var m=q.join2(typeof r=="string"?r:p.getPath(r),a),b=Mn(!!d,!!f);p.createDevice.major??=64;var v=p.makedev(p.createDevice.major++,0);return p.registerDevice(v,{open(k){k.seekable=!1},close(k){f?.buffer?.length&&f(10)},read(k,P,I,z,W){for(var T=0,D=0;D<z;D++){var te;try{te=d()}catch{throw new p.ErrnoError(29)}if(te===void 0&&!T)throw new p.ErrnoError(6);if(te==null)break;T++,P[I+D]=te}return T&&(k.node.atime=Date.now()),T},write(k,P,I,z,W){for(var T=0;T<z;T++)try{f(P[I+T])}catch{throw new p.ErrnoError(29)}return z&&(k.node.mtime=k.node.ctime=Date.now()),T}}),p.mkdev(m,b,v)},forceLoadFile(r){if(r.isDevice||r.isFolder||r.link||r.contents)return!0;if(globalThis.XMLHttpRequest)ie("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.");else try{r.contents=w(r.url)}catch{throw new p.ErrnoError(29)}},createLazyFile(r,a,d,f,m){class b{lengthKnown=!1;chunks=[];get(T){if(!(T>this.length-1||T<0)){var D=T%this.chunkSize,te=T/this.chunkSize|0;return this.getter(te)[D]}}setDataGetter(T){this.getter=T}cacheLength(){var T=new XMLHttpRequest;T.open("HEAD",d,!1),T.send(null),T.status>=200&&T.status<300||T.status===304||ie(`Couldn't load ${d}. Status: ${T.status}`);var D=Number(T.getResponseHeader("Content-length")),te,Re=(te=T.getResponseHeader("Accept-Ranges"))&&te==="bytes",We=(te=T.getResponseHeader("Content-Encoding"))&&te==="gzip",we=1048576;Re||(we=D);var $e=(De,ct)=>{De>ct&&ie(`invalid range (${De}, ${ct}) or no bytes requested!`),ct>D-1&&ie(`only ${D} bytes available! programmer error!`);var le=new XMLHttpRequest;return le.open("GET",d,!1),D!==we&&le.setRequestHeader("Range",`bytes=${De}-${ct}`),le.responseType="arraybuffer",le.overrideMimeType&&le.overrideMimeType("text/plain; charset=x-user-defined"),le.send(null),le.status>=200&&le.status<300||le.status===304||ie(`Couldn't load ${d}. Status: ${le.status}`),le.response!==void 0?new Uint8Array(le.response||[]):En(le.responseText??"",!0)},_t=this;_t.setDataGetter(De=>{var ct=De*we,le=(De+1)*we-1;return le=Math.min(le,D-1),typeof _t.chunks[De]>"u"&&(_t.chunks[De]=$e(ct,le)),typeof _t.chunks[De]>"u"&&ie("doXHR failed!"),_t.chunks[De]}),(We||!D)&&(we=D=1,D=this.getter(0).length,we=D,A("LazyFiles on gzip forces download of the whole file when length is accessed")),this._length=D,this._chunkSize=we,this.lengthKnown=!0}get length(){return this.lengthKnown||this.cacheLength(),this._length}get chunkSize(){return this.lengthKnown||this.cacheLength(),this._chunkSize}}if(globalThis.XMLHttpRequest){o||ie("Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc");var v=new b,k={isDevice:!1,contents:v}}else k={isDevice:!1,url:d};var P=p.createFile(r,a,k,f,m);k.contents?P.contents=k.contents:k.url&&(P.contents=null,P.url=k.url),Object.defineProperties(P,{usedBytes:{get:function(){return this.contents.length}}});var I={};for(let[W,T]of Object.entries(P.stream_ops))I[W]=(...D)=>(p.forceLoadFile(P),T(...D));function z(W,T,D,te,Re){var We=W.node.contents;if(Re>=We.length)return 0;var we=Math.min(We.length-Re,te);if(We.slice)for(var $e=0;$e<we;$e++)T[D+$e]=We[Re+$e];else for($e=0;$e<we;$e++)T[D+$e]=We.get(Re+$e);return we}return I.read=(W,T,D,te,Re)=>(p.forceLoadFile(P),z(W,T,D,te,Re)),I.mmap=(W,T,D)=>{p.forceLoadFile(P);var te=Vr();if(!te)throw new p.ErrnoError(48);return z(W,ae,te,T,D),{ptr:te,allocated:!0}},P.stream_ops=I,P}},B,ye,H,X={currentUmask:18,calculateAt(r,a,d=!1){if(q.isAbs(a))return a;var f;if(r===-100)f=p.cwd();else{var m=X.getStreamFromFD(r);f=m.path}if(a.length==0){if(!d)throw new p.ErrnoError(44);return f}return f+"/"+a},writeStat(r,a){H[r>>2]=a.dev,H[r+4>>2]=a.mode,H[r+8>>2]=a.nlink,H[r+12>>2]=a.uid,H[r+16>>2]=a.gid,H[r+20>>2]=a.rdev,ye[r+24>>3]=BigInt(a.size),B[r+32>>2]=4096,B[r+36>>2]=a.blocks;var d=a.atime.getTime(),f=a.mtime.getTime(),m=a.ctime.getTime();return ye[r+40>>3]=BigInt(Math.floor(d/1e3)),H[r+48>>2]=d%1e3*1e3*1e3,ye[r+56>>3]=BigInt(Math.floor(f/1e3)),H[r+64>>2]=f%1e3*1e3*1e3,ye[r+72>>3]=BigInt(Math.floor(m/1e3)),H[r+80>>2]=m%1e3*1e3*1e3,ye[r+88>>3]=BigInt(a.ino),0},writeStatFs(r,a){H[r+4>>2]=a.bsize,H[r+60>>2]=a.bsize,ye[r+8>>3]=BigInt(a.blocks),ye[r+16>>3]=BigInt(a.bfree),ye[r+24>>3]=BigInt(a.bavail),ye[r+32>>3]=BigInt(a.files),ye[r+40>>3]=BigInt(a.ffree),H[r+48>>2]=a.fsid,H[r+64>>2]=a.flags,H[r+56>>2]=a.namelen},doMsync(r,a,d,f,m){if(!p.isFile(a.node.mode))throw new p.ErrnoError(43);if(f&2)return 0;var b=oe.subarray(r,r+d);p.msync(a,b,m,d,f)},getStreamFromFD(r){var a=p.getStreamChecked(r);return a},varargs:void 0,getStr(r){var a=Me(r);return a}},Wt,Kt=()=>{var r=B[+X.varargs>>2];return X.varargs+=4,r},qe=(r,a,d)=>qr(r,oe,a,d),Yr=0,jt=r=>r<-9007199254740992||r>9007199254740992?NaN:Number(r),wa=[0,31,60,91,121,152,182,213,244,274,305,335],ka=[0,31,59,90,120,151,181,212,243,273,304,334],Sa=r=>r%4===0&&(r%100!==0||r%400===0),Jr=r=>{var a=Sa(r.getFullYear()),d=a?wa:ka,f=d[r.getMonth()]+r.getDate()-1;return f},Qr=r=>{if(r instanceof Xe||r=="unwind")return L;c(1,r)},Xr=()=>O||Yr>0,Zr=r=>{L=r,Xr()||(t.onExit?.(r),N=!0),c(r,new Xe(r))},xa=()=>{if(!Xr())try{io(L)}catch(r){Qr(r)}},Ra=(r,...a)=>{if(!N)try{return r(...a)}catch(d){Qr(d)}finally{xa()}},Ct=new Map,Tn=()=>performance.now(),Ca=r=>r>=0&&r<=3,eo=()=>Date.now(),to,Fn=[],Aa=(r,a)=>{Fn.length=0;for(var d;d=oe[r++];){var f=d!=105;f&=d!=112,a+=f&&a%8?4:0,Fn.push(d==112?H[a>>2]:d==106?ye[a>>3]:d==105?B[a>>2]:to[a>>3]),a+=f?8:4}return Fn},Pa=(r,a,d)=>{var f=Aa(a,d);return Na[r](...f)},_a=(r,a)=>Math.ceil(r/a)*a,Ea=()=>2147483648,Ma=r=>{var a=zt.buffer.byteLength,d=(r-a+65535)/65536|0;try{return zt.grow(d),Z(),1}catch{}},Bn={},$a=()=>l,At=()=>{if(!At.strings){var r=(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:r,_:$a()};for(var d in Bn)Bn[d]===void 0?delete a[d]:a[d]=Bn[d];var f=[];for(var d in a)f.push(`${d}=${a[d]}`);At.strings=f}return At.strings},Ia=(r,a,d,f)=>{for(var m=0,b=0;b<d;b++){var v=H[a>>2],k=H[a+4>>2];a+=8;try{var P=p.read(r,ae,v,k,f)}catch(I){if(m>0&&I instanceof p.ErrnoError&&(I.errno==6||I.errno==6))break;throw I}if(P<0)return-1;if(m+=P,P<k)break;typeof f<"u"&&(f+=P)}return m},Ta=(r,a,d,f)=>{if(d==1)return p.write(r,ae,H[a>>2],H[a+4>>2],f);for(var m=0,b=0,v=a;b<d;b++,v+=8)m+=H[v+4>>2];var k=new Uint8Array(m),P=0;for(b=0;b<d;b++,a+=8){var I=H[a>>2],z=H[a+4>>2];k.set(oe.subarray(I,I+z),P),P+=z}return p.write(r,k,0,m,f)},no=[],Fa=r=>{var a=no[r];return a||(no[r]=a=fo.get(r)),a},ro=r=>{var a=t["_"+r];return a},oo=r=>uo(r),Ba=r=>{var a=Rt(r)+1,d=oo(a);return qe(r,d,a),d},Da=(r,a)=>{ae.set(r,a)},so=(r,a,d,f)=>{var m={string:T=>{var D=0;return T!=null&&T!==0&&(D=Ba(T)),D},array:T=>{var D=oo(T.length);return Da(T,D),D}};function b(T){return a==="string"?Me(T):a==="boolean"?!!T:T}var v=ro(r),k=[],P=0;if(f)for(var I=0;I<f.length;I++){var z=m[d[I]];z?(P||(P=ee()),k[I]=z(f[I])):k[I]=f[I]}var W=v(...k);return W=(function(T){return P&&j(P),b(T)})(W),W},lt=Kt,io=r=>{L=r,Zr(r)};p.createPreloadedFile=(r,a,d,f,m,b,v,k,P,I)=>{_n(r,a,d,f,m,k,P,I).then(b).catch(v)},p.preloadFile=_n,p.staticInit(),t.noExitRuntime&&(O=t.noExitRuntime),t.print&&(A=t.print),t.printErr&&(_=t.printErr),t.arguments&&t.arguments,t.thisProgram&&(l=t.thisProgram);var dt=t.preInit;if(dt)for(typeof dt=="function"&&(t.preInit=dt=[dt]);dt.length>0;)dt.shift()();t.addRunDependency=zr,t.removeRunDependency=jr,t.ccall=so,t.cwrap=(r,a,d,f)=>{var m=!d||d.every(v=>v==="number"||v==="boolean"),b=a!=="string";return b&&m&&!f?ro(r):(...v)=>so(r,a,d,v)},t.UTF8ToString=Me,t.stringToUTF8=qe,t.lengthBytesUTF8=Rt,t.FS_preloadFile=_n,t.FS_unlink=(...r)=>p.unlink(...r),t.FS_createPath=(...r)=>p.createPath(...r),t.FS_createDevice=(...r)=>p.createDevice(...r),t.FS=p,t.FS_createDataFile=xt,t.FS_createLazyFile=(...r)=>p.createLazyFile(...r);var Na={178649:(r,a)=>{t.onProtoStdout&&t.onProtoStdout(Me(r,a))},178727:()=>{t.onMeasureTick&&t.onMeasureTick()}},ao,lo,co,uo,po,zt,fo;function La(r){t._lua_checkstack=r.O,t._lua_xmove=r.P,t._lua_atpanic=r.Q,t._lua_version=r.R,t._lua_absindex=r.S,t._lua_gettop=r.T,t._lua_settop=r.U,t._lua_remove=r.V,t._lua_insert=r.W,t._lua_replace=r.X,t._lua_copy=r.Y,t._lua_pushvalue=r.Z,t._lua_type=r._,t._lua_typename=r.$,t._lua_iscfunction=r.aa,t._lua_isnumber=r.ba,t._lua_isstring=r.ca,t._lua_isuserdata=r.da,t._lua_rawequal=r.ea,t._lua_arith=r.fa,t._lua_compare=r.ga,t._lua_tonumberx=r.ha,t._lua_tointegerx=r.ia,t._lua_tounsignedx=r.ja,t._lua_toboolean=r.ka,t._lua_tolstring=r.la,t._lua_rawlen=r.ma,t._lua_tocfunction=r.na,t._lua_touserdata=r.oa,t._lua_tothread=r.pa,t._lua_topointer=r.qa,t._lua_pushnil=r.ra,t._lua_pushnumber=r.sa,t._lua_pushinteger=r.ta,t._lua_pushunsigned=r.ua,t._lua_pushlstring=r.va,t._lua_pushstring=r.wa,t._lua_pushvfstring=r.xa,t._lua_pushfstring=r.ya,t._lua_pushcclosure=r.za,t._lua_pushboolean=r.Aa,t._lua_pushlightuserdata=r.Ba,t._lua_pushthread=r.Ca,t._lua_getglobal=r.Da,t._lua_gettable=r.Ea,t._lua_getfield=r.Fa,t._lua_rawget=r.Ga,t._lua_rawgeti=r.Ha,t._lua_rawgetp=r.Ia,t._lua_createtable=r.Ja,t._lua_getmetatable=r.Ka,t._lua_getuservalue=r.La,t._lua_setglobal=r.Ma,t._lua_settable=r.Na,t._lua_setfield=r.Oa,t._lua_rawset=r.Pa,t._lua_rawseti=r.Qa,t._lua_rawsetp=r.Ra,t._lua_setmetatable=r.Sa,t._lua_setuservalue=r.Ta,t._lua_getctx=r.Ua,t._lua_callk=r.Va,t._lua_pcallk=r.Wa,t._lua_load=r.Xa,t._lua_dump=r.Ya,t._lua_status=r.Za,t._lua_gc=r._a,t._lua_error=r.$a,t._lua_next=r.ab,t._lua_concat=r.bb,t._lua_len=r.cb,t._lua_getallocf=r.db,t._lua_setallocf=r.eb,t._lua_newuserdata=r.fb,t._lua_getupvalue=r.gb,t._lua_setupvalue=r.hb,t._lua_upvalueid=r.ib,t._lua_upvaluejoin=r.jb,t._luaL_traceback=r.kb,t._lua_getstack=r.lb,t._lua_getinfo=r.mb,t._luaL_argerror=r.nb,t._luaL_error=r.ob,t._luaL_where=r.pb,t._luaL_fileresult=r.qb,t._luaL_execresult=r.rb,t._luaL_newmetatable=r.sb,t._luaL_setmetatable=r.tb,t._luaL_testudata=r.ub,t._luaL_checkudata=r.vb,t._luaL_checkoption=r.wb,t._luaL_optlstring=r.xb,t._luaL_checklstring=r.yb,t._luaL_checkstack=r.zb,t._luaL_checktype=r.Ab,t._luaL_checkany=r.Bb,t._luaL_checknumber=r.Cb,t._luaL_optnumber=r.Db,t._luaL_checkinteger=r.Eb,t._luaL_checkunsigned=r.Fb,t._luaL_optinteger=r.Gb,t._luaL_optunsigned=r.Hb,t._luaL_prepbuffsize=r.Ib,t._luaL_addlstring=r.Jb,t._luaL_addstring=r.Kb,t._luaL_pushresult=r.Lb,t._luaL_pushresultsize=r.Mb,t._luaL_addvalue=r.Nb,t._luaL_buffinit=r.Ob,t._luaL_buffinitsize=r.Pb,t._luaL_ref=r.Qb,t._luaL_unref=r.Rb,t._luaL_loadfilex=r.Sb,t._luaL_loadbufferx=r.Tb,t._luaL_loadstring=r.Ub,t._luaL_getmetafield=r.Vb,t._luaL_callmeta=r.Wb,t._luaL_len=r.Xb,t._luaL_tolstring=r.Yb,t._luaL_setfuncs=r.Zb,t._luaL_checkversion_=r._b,t._luaL_getsubtable=r.$b,t._luaL_requiref=r.ac,t._luaL_gsub=r.bc,t._luaL_newstate=r.cc,t._lua_newstate=r.dc,t._free=r.ec,t._luaopen_base=r.fc,t._luaopen_bit32=r.gc,t._luaopen_coroutine=r.hc,t._lua_newthread=r.ic,t._lua_resume=r.jc,t._lua_yieldk=r.kc,t._luaopen_debug=r.lc,t._lua_gethookmask=r.mc,t._lua_gethook=r.nc,t._lua_gethookcount=r.oc,t._lua_getlocal=r.pc,t._lua_sethook=r.qc,t._lua_setlocal=r.rc,t._luaL_openlibs=r.sc,t._luaopen_package=r.tc,t._luaopen_table=r.uc,t._luaopen_io=r.vc,t._luaopen_os=r.wc,t._luaopen_string=r.xc,t._luaopen_math=r.yc,t._lua_close=r.zc,t._luaopen_utf8=r.Ac,t._malloc=r.Bc,t._wasm_engine_init=r.Cc,t._wasm_engine_send_line=r.Dc,t._wasm_engine_destroy=r.Ec,t._emscripten_builtin_malloc=r.Gc,ao=r.Hc,t.___libc_malloc=r.Ic,t._strndup=r.Jc,t.__ZdaPv=r.Kc,t.__ZdaPvm=r.Lc,t.__ZdlPv=r.Mc,t.__ZdlPvm=r.Nc,t.__Znam=r.Oc,t.__ZnamSt11align_val_t=r.Pc,t.__Znwm=r.Qc,t.__ZnwmSt11align_val_t=r.Rc,t.___libc_calloc=r.Sc,t.___libc_free=r.Tc,t.___libc_realloc=r.Uc,t._emscripten_builtin_calloc=r.Vc,t._emscripten_builtin_free=r.Wc,t._emscripten_builtin_realloc=r.Xc,t._free_aligned_sized=r.Yc,t._free_sized=r.Zc,t._malloc_size=r._c,t._malloc_usable_size=r.$c,t._reallocf=r.ad,lo=r.bd,co=r.cd,uo=r.dd,po=r.ed,zt=r.M,fo=r.Fc}var Ua={b:(r,a,d,f)=>ie(`Assertion failed: ${Me(r)}, at: `+[a?Me(a):"unknown filename",d,f?Me(f):"unknown function"]),n:function(r){try{return r=X.getStr(r),p.chdir(r),0}catch(a){if(typeof p>"u"||a.name!=="ErrnoError")throw a;return-a.errno}},H:function(r,a,d){try{if(r===a||d&-524289)return-28;var f=X.getStreamFromFD(r);if(a<0||a>=4096)return-8;var m=p.getStream(a);m&&p.close(m);var b=p.dupStream(f,a);return d&524288&&(b.flags|=524288),b.fd}catch(v){if(typeof p>"u"||v.name!=="ErrnoError")throw v;return-v.errno}},e:function(r,a,d){X.varargs=d;try{var f=X.getStreamFromFD(r);switch(a){case 0:var m=Kt();if(m<0)return-28;for(;p.streams[m];)m++;var b;return b=p.dupStream(f,m),b.fd;case 1:case 2:return 0;case 3:return f.flags;case 4:return m=Kt(),f.flags=f.flags&-289793|m&289792,0;case 12:return m=lt(),Wt[m+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(v){if(typeof p>"u"||v.name!=="ErrnoError")throw v;return-v.errno}},g:()=>0,i:()=>0,h:()=>0,j:()=>0,K:function(r,a,d){X.varargs=d;try{var f=X.getStreamFromFD(r);switch(a){case 21509:return f.tty?0:-59;case 21505:if(!f.tty)return-59;if(f.tty.ops.ioctl_tcgets){var m=f.tty.ops.ioctl_tcgets(f),b=lt();B[b>>2]=m.c_iflag||0,B[b+4>>2]=m.c_oflag||0,B[b+8>>2]=m.c_cflag||0,B[b+12>>2]=m.c_lflag||0;for(var v=0;v<32;v++)ae[b+v+17]=m.c_cc[v]||0;return 0}return 0;case 21510:case 21511:case 21512:return f.tty?0:-59;case 21506:case 21507:case 21508:if(!f.tty)return-59;if(f.tty.ops.ioctl_tcsets){b=lt();var k=B[b>>2],P=B[b+4>>2],I=B[b+8>>2],z=B[b+12>>2],W=[];for(v=0;v<32;v++)W.push(ae[b+v+17]);return f.tty.ops.ioctl_tcsets(f.tty,a,{c_iflag:k,c_oflag:P,c_cflag:I,c_lflag:z,c_cc:W})}return 0;case 21519:return f.tty?(b=lt(),B[b>>2]=0,0):-59;case 21520:return f.tty?-28:-59;case 21537:case 21531:return b=lt(),p.ioctl(f,a,b);case 21523:if(!f.tty)return-59;if(f.tty.ops.ioctl_tiocgwinsz){var T=f.tty.ops.ioctl_tiocgwinsz(f.tty);b=lt(),Wt[b>>1]=T[0],Wt[b+2>>1]=T[1]}return 0;case 21524:return f.tty?0:-59;case 21515:return f.tty?0:-59;default:return-28}}catch(D){if(typeof p>"u"||D.name!=="ErrnoError")throw D;return-D.errno}},f:function(r,a,d,f){X.varargs=f;try{a=X.getStr(a),a=X.calculateAt(r,a);var m=f?Kt():0;return d&64&&(m&=~X.currentUmask),p.open(a,d,m).fd}catch(b){if(typeof p>"u"||b.name!=="ErrnoError")throw b;return-b.errno}},u:function(r,a,d,f){try{if(a=X.getStr(a),a=X.calculateAt(r,a),f<=0)return-28;var m=p.readlink(a),b=Math.min(f,Rt(m)),v=ae[d+b];return qe(m,d,f+1),ae[d+b]=v,b}catch(k){if(typeof p>"u"||k.name!=="ErrnoError")throw k;return-k.errno}},w:function(r,a,d,f){try{return a=X.getStr(a),f=X.getStr(f),a=X.calculateAt(r,a),f=X.calculateAt(d,f),p.rename(a,f),0}catch(m){if(typeof p>"u"||m.name!=="ErrnoError")throw m;return-m.errno}},x:function(r){try{return r=X.getStr(r),p.rmdir(r),0}catch(a){if(typeof p>"u"||a.name!=="ErrnoError")throw a;return-a.errno}},k:function(r,a,d){try{if(a=X.getStr(a),a=X.calculateAt(r,a),!d)p.unlink(a);else if(d===512)p.rmdir(a);else return-28;return 0}catch(f){if(typeof p>"u"||f.name!=="ErrnoError")throw f;return-f.errno}},o:()=>ie(""),z:()=>{O=!1,Yr=0},v:r=>{if(s){if(!r)return 1;var a=Me(r);if(!a.length)return 0;var d=i("node:child_process"),f=d.spawnSync(a,[],{shell:!0,stdio:"inherit"}),m=(b,v)=>b<<8|v;return f.status===null?m(0,(b=>{switch(b){case"SIGHUP":return 1;case"SIGQUIT":return 3;case"SIGFPE":return 8;case"SIGKILL":return 9;case"SIGALRM":return 14;case"SIGTERM":return 15;default:return 2}})(f.signal)):m(f.status,0)}return r?-52:0},q:()=>{throw new V},A:function(r,a){r=jt(r);var d=new Date(r*1e3);if(isNaN(d.getTime()))return 1;B[a>>2]=d.getUTCSeconds(),B[a+4>>2]=d.getUTCMinutes(),B[a+8>>2]=d.getUTCHours(),B[a+12>>2]=d.getUTCDate(),B[a+16>>2]=d.getUTCMonth(),B[a+20>>2]=d.getUTCFullYear()-1900,B[a+24>>2]=d.getUTCDay();var f=Date.UTC(d.getUTCFullYear(),0,1,0,0,0,0),m=(d.getTime()-f)/864e5|0;return B[a+28>>2]=m,0},B:function(r,a){r=jt(r);var d=new Date(r*1e3);if(isNaN(d.getTime()))return 1;B[a>>2]=d.getSeconds(),B[a+4>>2]=d.getMinutes(),B[a+8>>2]=d.getHours(),B[a+12>>2]=d.getDate(),B[a+16>>2]=d.getMonth(),B[a+20>>2]=d.getFullYear()-1900,B[a+24>>2]=d.getDay();var f=Jr(d)|0;B[a+28>>2]=f,B[a+36>>2]=-d.getTimezoneOffset()*60;var m=new Date(d.getFullYear(),0,1),b=new Date(d.getFullYear(),6,1).getTimezoneOffset(),v=m.getTimezoneOffset(),k=(b!=v&&d.getTimezoneOffset()==Math.min(v,b))|0;return B[a+32>>2]=k,0},C:function(r){var a=(()=>{var d=new Date(B[r+20>>2]+1900,B[r+16>>2],B[r+12>>2],B[r+8>>2],B[r+4>>2],B[r>>2],0);if(isNaN(d.getTime()))return-1;var f=B[r+32>>2],m=d.getTimezoneOffset(),b=new Date(d.getFullYear(),0,1),v=new Date(d.getFullYear(),6,1).getTimezoneOffset(),k=b.getTimezoneOffset(),P=Math.min(k,v);if(f<0)f=+(v!=k&&P==m);else if(f>0!=(P==m)){var I=Math.max(k,v),z=f>0?P:I;if(d.setTime(d.getTime()+6e4*(z-m)),isNaN(d.getTime()))return-1}B[r+32>>2]=f,B[r+24>>2]=d.getDay();var W=Jr(d)|0;return B[r+28>>2]=W,B[r>>2]=d.getSeconds(),B[r+4>>2]=d.getMinutes(),B[r+8>>2]=d.getHours(),B[r+12>>2]=d.getDate(),B[r+16>>2]=d.getMonth(),B[r+20>>2]=d.getYear(),d.getTime()/1e3})();return BigInt(a)},r:(r,a)=>{if(Ct.has(r)&&(clearTimeout(Ct.get(r)),Ct.delete(r)),!a)return 0;var d=setTimeout(()=>{Ct.delete(r),Ra(ao,r,Tn())},a);return Ct.set(r,d),0},D:(r,a,d,f)=>{var m=new Date().getFullYear(),b=new Date(m,0,1),v=new Date(m,6,1),k=b.getTimezoneOffset(),P=v.getTimezoneOffset(),I=Math.max(k,P);H[r>>2]=I*60,B[a>>2]=+(k!=P);var z=D=>{var te=D>=0?"-":"+",Re=Math.abs(D),We=String(Math.floor(Re/60)).padStart(2,"0"),we=String(Re%60).padStart(2,"0");return`UTC${te}${We}${we}`},W=z(k),T=z(P);P<k?(qe(W,d,17),qe(T,f,17)):(qe(W,f,17),qe(T,d,17))},m:function(r,a,d){if(a=jt(a),!Ca(r))return 28;var f;r===0?f=eo():f=Tn();var m=Math.round(f*1e6);return ye[d>>3]=BigInt(m),0},l:(r,a,d)=>Pa(r,a,d),c:eo,a:Tn,s:r=>{var a=oe.length;r>>>=0;var d=Ea();if(r>d)return!1;for(var f=1;f<=4;f*=2){var m=a*(1+.2/f);m=Math.min(m,r+100663296);var b=Math.min(d,_a(Math.max(r,m),65536)),v=Ma(b);if(v)return!0}return!1},F:(r,a)=>{var d=0,f=0;for(var m of At()){var b=a+d;H[r+f>>2]=b,d+=qe(m,b,1/0)+1,f+=4}return 0},G:(r,a)=>{var d=At();H[r>>2]=d.length;var f=0;for(var m of d)f+=Rt(m)+1;return H[a>>2]=f,0},L:io,d:function(r){try{var a=X.getStreamFromFD(r);return p.close(a),0}catch(d){if(typeof p>"u"||d.name!=="ErrnoError")throw d;return d.errno}},J:function(r,a,d,f){try{var m=X.getStreamFromFD(r),b=Ia(m,a,d);return H[f>>2]=b,0}catch(v){if(typeof p>"u"||v.name!=="ErrnoError")throw v;return v.errno}},E:function(r,a,d,f){a=jt(a);try{if(isNaN(a))return 22;var m=X.getStreamFromFD(r);return p.llseek(m,a,d),ye[f>>3]=BigInt(m.position),m.getdents&&!a&&d===0&&(m.getdents=null),0}catch(b){if(typeof p>"u"||b.name!=="ErrnoError")throw b;return b.errno}},I:function(r,a,d,f){try{var m=X.getStreamFromFD(r),b=Ta(m,a,d);return H[f>>2]=b,0}catch(v){if(typeof p>"u"||v.name!=="ErrnoError")throw v;return v.errno}},p:function(r,a,d){var f=ee();try{Fa(r)(a,d)}catch(m){if(j(f),!(m instanceof E))throw m;lo(1,0)}},y:Zr,t:(r,a)=>In(oe.subarray(r,r+a))},Pt;return Pt=await(async function(){function r(m){return Pt=m.exports,La(Pt),Z(),Pt}var a=he(),d=t.instantiateWasm;if(d)return new Promise(m=>{d(a,(b,v)=>{m(r(b))})});me??=x();var f=await Oe(void 0,me,a);return f.module,r(f.instance)})(),await(async function(){fe(),Ze&&await ga();var r=t.setStatus;r&&(r("Running..."),await new Promise(a=>setTimeout(a,1)),setTimeout(r,1,"")),!N&&(ce(),t.onRuntimeInitialized?.(),be())})(),t}var ia=Ip;R();R();var de=class extends Error{code;data;constructor(t,n,o){super(n),this.name="EngineError",this.code=t,this.data=o}};function Tp(e){if(e===null||typeof e!="object"||!("buildId"in e))return{has:!1,value:void 0};let t=e.buildId;return{has:t!==void 0,value:t}}function Fp(e){if(e===null||typeof e!="object")return{};let{buildId:t,...n}=e;return n.sets!==null&&typeof n.sets=="object"?{...n,sets:{...n.sets}}:n}function Bp(e){if(e===null||typeof e!="object")return;let t=e.xml;if(typeof t!="string")return;let n;try{n=Pe(t)}catch(o){if(o instanceof ke){ys(t);return}throw o}Tt(n)}var Dp=new Set(["FullDPS","CombinedDPS","TotalDPS"]),vn=class{createLuaEngine;wasmBinary;vfsEntries;isCancelled;onBootProgress;onLoadProgress;onMeasureProgress;onMeasureStep;mod=null;alive=!1;isShutdown=!1;nextId=0;nextBuildId=0;loadedBuildId=null;builds=new Map;queue=Promise.resolve();stderrTail="";stdoutCarry="";pendingResponses=new Map;peakMemoryBytes=0;loadCount=0;measureActive=!1;measureDone=0;measureTotal=0;constructor(t){this.createLuaEngine=t.createLuaEngine,this.wasmBinary=t.wasmBinary,this.vfsEntries=t.vfsEntries,this.isCancelled=t.isCancelled??(()=>!1),this.onBootProgress=t.onBootProgress,this.onLoadProgress=t.onLoadProgress,this.onMeasureProgress=t.onMeasureProgress,this.onMeasureStep=t.onMeasureStep}get pid(){return-1}recordMemory(){if(this.mod){let t=this.mod.HEAP8.buffer.byteLength;t>this.peakMemoryBytes&&(this.peakMemoryBytes=t)}}get isAlive(){return this.alive&&this.mod!==null&&!this.isShutdown}get memoryBytes(){return this.mod?this.mod.HEAP8.buffer.byteLength:0}beginRun(){this.loadCount=0,this.measureActive=!1,this.measureDone=0,this.measureTotal=0,this.builds.clear(),this.loadedBuildId=null,this.pendingResponses.clear()}async boot(){if(this.alive&&this.mod)return;this.onBootProgress?.(0,3),this.stderrTail="",this.stdoutCarry="",this.pendingResponses.clear();let t=()=>{},n=new Promise((u,g)=>{t=g}),o=this.createLuaEngine({wasmBinary:this.wasmBinary,instantiateWasm:(u,g)=>(WebAssembly.instantiate(this.wasmBinary,u).then(h=>g(h.instance,h.module),t),{}),print:u=>{this.stderrTail=`${this.stderrTail}${u}
`.slice(-4e3)},printErr:u=>{this.stderrTail=`${this.stderrTail}${u}
`.slice(-4e3)}});o.catch(()=>{});let s=await Promise.race([o,n]);s.onProtoStdout=u=>{this.stdoutCarry+=u;let g=this.stdoutCarry.indexOf(`
`);for(;g!==-1;){let h=this.stdoutCarry.slice(0,g).replace(/\r$/,"");this.stdoutCarry=this.stdoutCarry.slice(g+1);try{let y=JSON.parse(h);y&&typeof y=="object"&&typeof y.id=="number"&&this.pendingResponses.set(y.id,{id:y.id,result:y.result,error:y.error})}catch{}g=this.stdoutCarry.indexOf(`
`)}},s.onMeasureTick=()=>{this.recordMemory(),this.measureActive&&(this.measureDone+=1,this.measureDone>this.measureTotal&&(this.measureTotal=this.measureDone),this.onMeasureProgress?.(this.measureDone,this.measureTotal))},this.mod=s,this.recordMemory(),this.onBootProgress?.(1,3);let i=new Set(["/"]),l=u=>{i.has(u)||(s.FS.mkdirTree(u),i.add(u))};l("/runtime"),l("/pob2/src");for(let[u,g]of this.vfsEntries){let h=u.lastIndexOf("/");h>0&&l(u.slice(0,h)),s.FS.writeFile(u,g)}this.recordMemory(),this.onBootProgress?.(2,3);let c=s.ccall("wasm_engine_init","number",["string","string","string","string","string"],["/app/prelude.lua","/app/lua/bridge.lua","/pob2","/runtime","/pob2/src"]);if(this.recordMemory(),c!==0)throw this.alive=!1,new de(-32001,`WASM engine failed to initialize (rc=${c})
${this.stderrTail.slice(-2e3)}`);this.alive=!0,this.loadedBuildId=null,this.onBootProgress?.(3,3)}async ready(){await this.boot()}kill(){if(this.isShutdown=!0,this.alive=!1,this.loadedBuildId=null,this.mod){try{this.mod._wasm_engine_destroy()}catch{}this.mod=null}}sendRaw(t,n,o=!1){if(this.isCancelled()&&!o)return Promise.reject(new de(-32001,"cancelled"));if(this.isShutdown&&!o)return Promise.reject(new de(-32001,"engine has been shut down"));if(!this.alive||!this.mod)return Promise.reject(new de(-32001,`engine is not running
${this.stderrTail.slice(-2e3)}`));let s=++this.nextId,i=JSON.stringify({jsonrpc:"2.0",id:s,method:t,params:n}),l=this.mod,c=l.lengthBytesUTF8(i),u=l._malloc(c+1);if(!u)return Promise.reject(new de(-32003,"WASM malloc failed for request payload"));let g,h=t==="comparePower";h&&(this.measureActive=!0);try{l.stringToUTF8(i,u,c+1),g=l._wasm_engine_send_line(u,c)}catch(w){this.alive=!1,this.loadedBuildId=null;let S=w instanceof Error?w.message:String(w),A=/memory|oom|out of bounds|allocation/i.test(S);return Promise.reject(new de(A?-32003:-32001,`WASM trap during ${t}: ${S}
${this.stderrTail.slice(-2e3)}`))}finally{h&&(this.measureActive=!1),l._free(u),this.recordMemory()}let y=this.pendingResponses.get(s);if(this.pendingResponses.delete(s),g===1)this.alive=!1,this.loadedBuildId=null;else if(g<0)return this.alive=!1,this.loadedBuildId=null,Promise.reject(new de(-32001,`WASM engine crashed during ${t} (rc=${g})
${this.stderrTail.slice(-2e3)}`));if(!y)return Promise.reject(new de(-32001,`WASM engine produced no response for ${t} (id=${s})
${this.stderrTail.slice(-2e3)}`));if(y.error){let w=y.error.data;w!==null&&typeof w=="object"&&w.rollbackFailed===!0&&(this.loadedBuildId=null);let S=y.error.code===-32e3?`${y.error.message}
--- stderr tail ---
${this.stderrTail.slice(-2e3)}`:`${y.error.code}: ${y.error.message}`;return Promise.reject(new de(y.error.code,S,w))}return Promise.resolve(y.result)}call(t,n){let o=this.queue.then(()=>this.callUnlocked(t,n));return this.queue=o.catch(()=>{}),o}async loadBuild(t){this.alive||await this.boot();let n=Fp(t);this.loadedBuildId=null,this.loadCount+=1,this.onLoadProgress?.(Math.min(this.loadCount,3),3);let o=await this.sendRaw("load",n),s=++this.nextBuildId;return this.builds.set(s,n),this.alive&&(this.loadedBuildId=s),{...o,buildId:s}}async ensureBuildLoaded(t){if(typeof t!="number"||!this.builds.has(t))throw new de(-32001,`unknown buildId ${String(t)}`);this.alive||await this.boot(),this.loadedBuildId!==t&&(this.loadedBuildId=null,await this.sendRaw("load",this.builds.get(t)),this.alive&&(this.loadedBuildId=t))}async callUnlocked(t,n){if(this.isCancelled())throw new de(-32001,"cancelled");if(this.isShutdown)throw new de(-32001,"engine has been shut down");if(Bp(n),t==="load")return this.loadBuild(n);let{has:o,value:s}=Tp(n);if(o?await this.ensureBuildLoaded(s):this.alive||await this.boot(),t==="loopMeasure"){let l=n?.units,c=Array.isArray(l)?l.length:0;c>0&&(this.measureTotal+=c,this.onMeasureProgress?.(this.measureDone,this.measureTotal),this.onMeasureStep?.("loop",c));let u=await this.sendRaw(t,n);return c>0&&(this.measureDone=Math.min(this.measureTotal,this.measureDone+c),this.onMeasureProgress?.(this.measureDone,this.measureTotal)),u}t==="compareCandidates"&&this.onMeasureStep?.("candidates",0);let i=await this.sendRaw(t,n);if(t==="compareCandidates"&&i&&typeof i=="object"){let l=i.candidates,c=i.sidebar,u=Array.isArray(l)?l.filter(y=>y.evaluated).length:0,h=Array.isArray(c)&&c.some(y=>Dp.has(y))?2:1;this.measureDone=0,this.measureTotal=Math.max(1,u*h),this.onMeasureProgress?.(0,this.measureTotal),this.onMeasureStep?.("power",this.measureTotal)}return i}async shutdown(){if(this.isShutdown=!0,this.alive&&this.mod&&await this.sendRaw("shutdown",void 0,!0).catch(()=>{}),this.mod){try{this.mod._wasm_engine_destroy()}catch{}this.mod=null}return this.alive=!1,0}};R();function Np(e){return/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(webp|png)$/i.test(e)&&!e.split("/").some(t=>t===""||t==="."||t==="..")}function aa(e){return`art/${e.split("/").map(encodeURIComponent).join("/")}`}function la(e,t){let n=new Set;return t({manifest:e,read(o){return n.add(o),null}}),[...n].filter(Np).sort()}function Lp(e,t){return{manifest:e,read:n=>t.get(n)??null}}async function da(e,t,n,o={}){let s=new Map,i=0,l=0,c=0,u=async()=>{for(;i<t.length&&!o.isCancelled?.();){let y=t[i++];try{let w=await n(y);s.set(y,w),c+=w.byteLength}catch{}l+=1,o.onFile?.(l,t.length)}},g=Math.max(1,Math.min(o.concurrency??6,t.length));await Promise.all(Array.from({length:g},u));let h=t.length-s.size;return t.length>0&&s.size===0?{art:ot,use:"none",failed:h,bytes:c}:{art:Lp(e,s),use:h>0?"partial":"full",failed:h,bytes:c}}R();var Fe=class extends Error{constructor(t){super(t),this.name="DecodeError"}},wn=512*1024,ca=2*1024*1024;function Up(e){let t=e.length%4,n=t===0?e:e+"=".repeat(4-t),o=atob(n),s=new Uint8Array(o.length);for(let i=0;i<o.length;i++)s[i]=o.charCodeAt(i);return s}async function Gp(e,t){let n=new DecompressionStream("deflate"),o=n.writable.getWriter(),s=o.write(e).then(()=>o.close()).catch(()=>{}),i=n.readable.getReader(),l=[],c=0;try{for(;;){let{done:h,value:y}=await i.read();if(h)break;if(c+=y.byteLength,c>t){await i.cancel().catch(()=>{});let w=new Error("BUFFER_TOO_LARGE");throw w.code="ERR_BUFFER_TOO_LARGE",w}l.push(y)}}finally{await s}let u=new Uint8Array(c),g=0;for(let h of l)u.set(h,g),g+=h.byteLength;return u}async function Fr(e){if(e.length>wn+1024)throw new Fe(`PoB code too long (limit ${wn/1024} KiB of text).`);let t=e.trim();if(t==="")throw new Fe("Empty PoB code: paste the code exported from Path of Building 2.");if(t.length>wn)throw new Fe(`PoB code too long (limit ${wn/1024} KiB of text).`);if(!/^[A-Za-z0-9_\-+/=\s]+$/.test(t))throw new Fe("Not a PoB code: it contains characters outside base64.");let n=t.replace(/\s+/g,"").replaceAll("-","+").replaceAll("_","/"),o;try{let s=Up(n),i=await Gp(s,ca);o=new TextDecoder("utf-8").decode(i)}catch(s){throw s.code==="ERR_BUFFER_TOO_LARGE"?new Fe(`PoB code too large after decompression (limit ${ca/1024/1024} MiB).`):new Fe("Corrupt PoB code: it does not decompress. Copy it again from Path of Building 2.")}if(!o.includes("<PathOfBuilding2"))throw new Fe("This is not a Path of Building 2 (PoE2) code.");return o}Ae();var ua="poe2gc-assets-09e8f1fc4dae",Kp=new Set(["pinnacle-boss","mapping","none"]),jp=8,zp=1536*1024*1024,pe=!1,Br=!1,Dr=0,st=null,kn=null,Nr=null,pa=new Map,qp=6,fa=null;function Ur(){return fa??=Yp(),fa}function Cn(e){self.postMessage(e)}var Gr=0,Or=0;function Ee(e,t,n,o){if(pe)return;e==="measure"&&(Gr=t,Or=n);let s={type:"progress",stage:e,done:t,total:n};o!==void 0&&(s.label=o),Cn(s)}function Hp(e,t){pe||Cn({type:"progress",stage:"measure",done:Gr,total:Or,step:e,units:t})}var Vp=new Set(["bad_code","bad_request","bad_set","unsupported_tree"]);function Sn(e,t){Cn({type:"error",code:e,message:t,reusable:Vp.has(e)})}function Lr(){let e=st;st=null,e&&e.kill()}function xn(e){let t="09e8f1fc4dae";return new URL(`${e}?v=${t}`,self.location.href).href}async function Yp(){try{if(typeof self.caches>"u")return null;let e=await self.caches.keys();for(let t of e)t.startsWith("poe2gc-assets-")&&t!==ua&&await self.caches.delete(t).catch(()=>{});return await self.caches.open(ua)}catch{return null}}async function Rn(e,t,n){if(t)try{let c=await t.match(e);if(c?.ok){let u=new Uint8Array(await c.arrayBuffer());return n(u.byteLength,u.byteLength),u}}catch{}let o;try{o=await fetch(e)}catch(c){throw new St(`Failed to fetch ${e}: ${c instanceof Error?c.message:String(c)}`)}if(!o.ok)throw new St(`HTTP ${o.status} fetching ${e}`);let s=Number(o.headers.get("content-length")??"0"),i=Number.isFinite(s)&&s>0?s:0,l;if(o.body){let c=o.body.getReader(),u=[],g=0;for(;;){if(pe)throw await c.cancel().catch(()=>{}),new Error("cancelled");let{done:y,value:w}=await c.read();if(y)break;u.push(w),g+=w.byteLength,n(w.byteLength,Math.max(i,g))}l=new Uint8Array(g);let h=0;for(let y of u)l.set(y,h),h+=y.byteLength}else l=new Uint8Array(await o.arrayBuffer()),n(l.byteLength,l.byteLength);if(t)try{await t.put(e,new Response(l.slice().buffer,{headers:{"content-type":"application/octet-stream"}}))}catch{}return l}var St=class extends Error{constructor(t){super(t),this.name="DownloadError"}};async function Jp(e){let t=new DecompressionStream("gzip"),n=t.writable.getWriter(),o=n.write(e).then(()=>n.close()).catch(()=>{}),s=t.readable.getReader(),i=[],l=0;try{for(;;){let{done:g,value:h}=await s.read();if(g)break;i.push(h),l+=h.byteLength}}finally{await o}let c=new Uint8Array(l),u=0;for(let g of i)c.set(g,u),u+=g.byteLength;return c}function Qp(e){if(e.byteLength<8||e[0]!==80||e[1]!==50||e[2]!==80||e[3]!==75)throw new St("Corrupt PoB2 data pack header");let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=new TextDecoder("utf-8"),o=t.getUint32(4,!0),s=8,i=new Array(o);for(let l=0;l<o;l++){let c=t.getUint16(s,!0);s+=2;let u=n.decode(e.subarray(s,s+c));s+=c;let g=t.getUint32(s,!0);s+=4;let h=e.subarray(s,s+g);s+=g,i[l]=[u,h]}return i}function Xp(e){let t=e instanceof Error?e.message:String(e);return e instanceof Fe?["bad_code",t]:e instanceof It?["unsupported_tree",t]:e instanceof ke?/guide .* (matches|ambiguous)/i.test(t)?["bad_set",t]:["bad_code",t]:e instanceof St?["download",t]:e instanceof de?e.code===-32002?["timeout",t]:e.code===-32003?["too_heavy",t]:["internal",t]:/out of memory|allocation failed|oom/i.test(t)?["too_heavy",t]:["internal",t]}async function Zp(){if(Nr)return Nr;let e=await Ur(),t=await Rn(xn("art/manifest.json"),e,()=>{}),n=yr(JSON.parse(new TextDecoder().decode(t)));return n&&(Nr=n),n}async function ef(e,t){let n={art:ot,use:"none",files:0,failed:0,bytes:0};try{let o=await e;if(!o||pe)return n;let s=la(o,t),i="Adding the game art";Ee("render",0,s.length,i);let l=await Ur(),c=0;return{...await da(o,s,async g=>{let h=pa.get(g);if(h)return h;let y=await Rn(xn(aa(g)),l,()=>{});return pa.set(g,y),c+=y.byteLength,y},{concurrency:qp,isCancelled:()=>pe,onFile:(g,h)=>Ee("render",g,h,i)}),files:s.length,bytes:c}}catch{return n}}async function tf(e){if(Br){Sn("internal","A run is already in progress in this worker.");return}Br=!0;try{await nf(e)}finally{Br=!1}}async function nf(e){if(pe=!1,Gr=0,Or=0,typeof WebAssembly>"u"||typeof DecompressionStream>"u"){Sn("unsupported_browser","WebAssembly and DecompressionStream are required.");return}let t=typeof e.guide=="string"?e.guide.trim():"",n=typeof e.user=="string"?e.user.trim():"";if(!t||!n){Sn("bad_request","Both guide and character codes are required.");return}let o=e.preset&&Kp.has(e.preset)?e.preset:"pinnacle-boss";try{let s=await Fr(t),i=await Fr(n);if(pe)return;if(!kn){Ee("download",0,1);let u=await Ur(),g=0,h=0,y=0,w=0,S=()=>{let K=g+y,E=Math.max(1,h+w);Ee("download",Math.min(K,E),E)},[A,_]=await Promise.all([Rn(xn("lua_engine.wasm"),u,(K,E)=>{g+=K,h=Math.max(h,E),S()}),Rn(xn("pob2-data.pack.gz"),u,(K,E)=>{y+=K,w=Math.max(w,E),S()})]);if(pe)return;let N=await Jp(_),L=Qp(N);jn(L),zn("/pins.json",JSON.stringify({pob2:{commit:"601768b"}})),kn={wasmBinary:A,vfsEntries:L}}if(Ee("download",1,1),pe)return;let l=st;if(l?.isAlive)l.beginRun(),Ee("boot",3,3);else{Lr(),l=new vn({createLuaEngine:ia,wasmBinary:kn.wasmBinary,vfsEntries:kn.vfsEntries,isCancelled:()=>pe,onBootProgress:(u,g)=>Ee("boot",u,g),onLoadProgress:(u,g)=>Ee("load",u,g),onMeasureProgress:(u,g)=>Ee("measure",u,g),onMeasureStep:Hp}),st=l;try{await l.boot()}catch(u){throw Lr(),u}}if(pe)return;let c=Zp().catch(()=>null);try{let u=await Xs(l,s,i,Js(o,void 0));if(pe)return;Ee("render",0,1);let g=ks(s,i),h=zi(u,g),y=performance.now(),w=await ef(c,E=>Tr(h,E));if(pe)return;let S=Math.round(performance.now()-y);Ee("render",0,1);let A=Tr(h,w.art),_=JSON.parse(JSON.stringify({...u,tool:h.tool})),N=l.peakMemoryBytes,L=l.memoryBytes;Dr+=1;let K=Dr>=jp||L>=zp;Ee("render",1,1),pe||Cn({type:"result",html:A,json:_,peakMemoryBytes:N,memoryBytes:L,runsServed:Dr,recycle:K,art:{use:w.use,files:w.files,failed:w.failed,bytes:w.bytes,ms:S}})}catch(u){throw Lr(),u}}catch(s){if(pe)return;let[i,l]=Xp(s);Sn(i,l)}}self.onmessage=e=>{let t=e.data;if(!(!t||typeof t!="object")){if(t.type==="cancel"){pe=!0,st&&(st.kill(),st=null);return}t.type==="run"&&tf(t)}};})();
