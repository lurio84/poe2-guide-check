"use strict";(()=>{var Ha=Object.defineProperty;var wo=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(o){throw n=[o],o}};var Va=(e,t)=>{for(var n in t)Ha(e,n,{get:t[n],enumerable:!0})};function Qa(e){let t="";for(let o=0;o<e.length;o+=32768)t+=String.fromCharCode(...e.subarray(o,o+32768));return btoa(t)}function Xa(e){let t=atob(e),n=new Uint8Array(t.length);for(let o=0;o<t.length;o++)n[o]=t.charCodeAt(o);return n}var Ya,Ja,Un,Qt,x=wo(()=>{"use strict";Ya=new TextEncoder,Ja=new TextDecoder;Un=class e extends Uint8Array{toString(t="utf8"){return t==="base64"?Qa(this):Ja.decode(this)}static from(t,n){if(typeof t=="string"){let o=n==="base64"?Xa(t):Ya.encode(t);return new e(o.buffer,o.byteOffset,o.byteLength)}return t instanceof ArrayBuffer?new e(t):ArrayBuffer.isView(t)?new e(t.buffer,t.byteOffset,t.byteLength):new e(t)}},Qt=globalThis;typeof Qt.Buffer>"u"&&(Qt.Buffer=Un);typeof Qt.process>"u"&&(Qt.process={env:{},platform:"browser",versions:{}})});var No={};Va(No,{basename:()=>Bo,createRequire:()=>Do,default:()=>Ul,dirname:()=>rn,existsSync:()=>mt,fileURLToPath:()=>yt,join:()=>Ae,readFileSync:()=>Le,registerVfs:()=>Hn,registerVfsText:()=>Vn,resolve:()=>ht,statSync:()=>nn});function Te(e){let t=e.replace(/\\/g,"/"),n=t.startsWith("/"),o=[];for(let s of t.split("/"))!s||s==="."||(s===".."?o.length>0&&o.pop():o.push(s));return(n?"/":"")+o.join("/")}function Hn(e){gt.clear(),ft.clear(),ft.add("/");for(let[t,n]of e){let o=Te(t);gt.set(o,n);let s=o.indexOf("/",1);for(;s!==-1;)ft.add(o.slice(0,s)),s=o.indexOf("/",s+1)}}function Vn(e,t){let n=Te(e);gt.set(n,new TextEncoder().encode(t));let o=n.indexOf("/",1);for(;o!==-1;)ft.add(n.slice(0,o)),o=n.indexOf("/",o+1)}function mt(e){let t=Te(e);return gt.has(t)||ft.has(t)}function Le(e,t){let n=Te(e),o=gt.get(n);if(!o){let i=new Error(`ENOENT: no such file in VFS: ${n}`);throw i.code="ENOENT",i}return(typeof t=="string"?t:t?.encoding)?Ll.decode(o):o}function nn(e){let t=Te(e);if(ft.has(t))return{isDirectory:()=>!0,isFile:()=>!1};if(gt.has(t))return{isDirectory:()=>!1,isFile:()=>!0};let n=new Error(`ENOENT: no such path in VFS: ${t}`);throw n.code="ENOENT",n}function Ae(...e){return Te(e.filter(Boolean).join("/"))}function ht(...e){let t="/";for(let n of e){if(!n)continue;let o=n.replace(/\\/g,"/");t=o.startsWith("/")?o:`${t}/${o}`}return Te(t)}function rn(e){let t=Te(e),n=t.lastIndexOf("/");return n<=0?"/":t.slice(0,n)}function Bo(e){let t=Te(e),n=t.lastIndexOf("/");return n===-1?t:t.slice(n+1)}function yt(e){let t=typeof e=="string"?e:e.href;try{return Te(new URL(t).pathname)}catch{return Te(t.replace(/^file:\/\//,""))}}function Do(e){return t=>{throw new Error("createRequire is not available in the browser worker")}}var Ll,gt,ft,Ul,_e=wo(()=>{"use strict";x();Ll=new TextDecoder("utf-8"),gt=new Map,ft=new Set(["/"]);Ul={existsSync:mt,readFileSync:Le,statSync:nn,join:Ae,resolve:ht,dirname:rn,basename:Bo,fileURLToPath:yt,createRequire:Do}});x();x();x();x();var Ye={"pinnacle-boss":{enemyIsBoss:"Pinnacle",multiplierNearbyEnemies:1,multiplierNearbyRareOrUniqueEnemies:1,conditionEnemyIsolated:!0,conditionKilledRecently:!1,conditionSurrounded:!1},mapping:{enemyIsBoss:"None",multiplierNearbyEnemies:5,multiplierNearbyRareOrUniqueEnemies:1,conditionEnemyIsolated:!1,conditionKilledRecently:!0,conditionSurrounded:!0}};x();var Co=["questAct 1ClearfellBeira","questAct 1FreythornKing In The Mists","questAct 1Ogham ManorCandlemass","questAct 2Spires of DesharSisters of Garukhan Shrine","questAct 3Azak BogIgnagduk","questAct 3Jiquani's MachinariumBlackjaw","questAct 4Eye of HinekoraSilent Hall","questInterlude 2Khari CrossingMolten Shrine","questInterlude 3Kriar VillageLythara"],Ao=["questAct 2Valley of the TitansMedallion","questAct 3Venom CryptsVenom Draught","questAct 4Eye of HinekoraTribal Medicine","questAct 4Halls Of The DeadTawhoa's Test","questAct 4Halls Of The DeadTasalio's Test","questAct 4Halls Of The DeadNgamahu's Test","questAct 4Abandoned PrisonGoddess of Justice","questInterlude 2QimahSeven Pillars"];function be(e,t){return e<t?-1:e>t?1:0}function Ne(e,t){let n=new Set;for(let o of e)if(t(o)){let s=o.name.trim();s.length>0&&n.add(s)}return[...n].sort(be)}function en(e,t){return e.passives.keystones.includes(t)}function Za(e,t){return t!==1&&t!==2?!0:e.skills.some(n=>n.weaponSet===t)}function _o(e,t,n){let o=[],s=[];for(let i of[...n].sort(be)){let l=t.filter(p=>p.name===i);if(l.length===0)continue;if(l.some(p=>Za(e,p.weaponSet))){o.push(i);continue}let c=[...new Set(l.map(p=>p.weaponSet))].sort((p,f)=>p-f);for(let p of c)s.push({name:i,weaponSet:p})}return{active:o,unusedSwap:s}}function pt(e,t){return _o(e,e.uniques,t)}function tt(e,t){return _o(e,e.passives.notables,t)}function Po(e){let t=[],n=new Set,o=[...e].sort((s,i)=>be(s.name,i.name)||s.weaponSet-i.weaponSet);for(let s of o){let i=`${s.name}\0${s.weaponSet}`;n.has(i)||(n.add(i),t.push(s))}return t.map(s=>`${s.name} in weapon set ${s.weaponSet}, no skill used from that set`).join("; ")}function ze(e){return{class:3,status:"review",source:Po(e)}}function So(e,t){return e.skills.some(n=>n.name===t)}function Gn(e,t){let n=new Set;for(let o of e)for(let s of o.supports)t(s,o)&&n.add(s);return[...n].sort(be)}var el=["Armour Breaker","Armour Piercing Rounds","Ferocious Roar","Resonating Shield"],tl=["Armour Break I","Armour Break II","Armour Break III","Mark for Death","Uul-Netol's Embrace"],nl=["Wylund's Stake"],ko=["Corrosion","Styrn's Ferocity"],rl=["Effigy of Cruelty","Sandstorm Visage"],ol=["Malice"],sl=["Lingering Illusion","Wing Blast"],il=["Killing Palm","Power Siphon","Devour","Profane Ritual"],al=["Cull the Weak","Mist Raven"],ll=["Disengage"],dl=["Crushing Fear"];function cl(e,t,n){return{Power:ul(e,t,n),Frenzy:pl(e,t,n),Endurance:fl(e,t)}}function ul(e,t,n){let o=n==="mapping",s=e.name,i=[];return(sl.includes(s)||o&&il.includes(s))&&i.push(s),s==="Siphoning Strike"&&t.skills.some(l=>l.ailments.Shock>0)&&i.push(s),e.skillTypes.includes("ComboStacking")&&e.supports.includes("Ailith's Chimes")&&i.push("Ailith's Chimes"),e.skillTypes.includes("Offering")&&e.supports.includes("Guatelitzi's Ablation")&&i.push("Guatelitzi's Ablation"),tt(t,["Infusion of Power"]).active.length>0&&e.skillTypes.includes("GeneratesInfusion")&&i.push("Infusion of Power"),i}function pl(e,t,n){let o=e.name,s=[];return o==="Combat Frenzy"&&t.skills.some(i=>i.ailments.Freeze>0||i.ailments.Electrocute>0||i.ailments.Pin>0)&&s.push(o),o==="Sniper's Mark"&&t.skills.some(i=>i.critChance>0)&&s.push(o),(ll.includes(o)||n==="mapping"&&al.includes(o))&&s.push(o),s}function fl(e,t){let n=[];e.name==="Magma Barrier"&&n.push(e.name);for(let o of e.supports)(o==="Perfected Endurance"||t.flags.CanArmourBreak&&(o==="Armour Break II"||o==="Armour Break III"))&&n.push(o);return n}function gl(e){return e==="Charge Profusion"||e.startsWith("Charge Profusion ")}function xo(e){return e==="Charge Profusion"||e==="Charge Profusion I"}function ml(e,t,n,o){let s=cl(t,n,o),l=s.Power.length+s.Frenzy.length+s.Endurance.length>0||o==="mapping"&&dl.includes(t.name)?t.supports.filter(gl):[],c=l.filter(xo);for(let p of["Power","Frenzy","Endurance"])e[p].push(...s[p]),s[p].length>0&&e[p].push(...c);e.Any.push(...l.filter(p=>!xo(p)))}var hl=["Voll's Protector","Redflare Conduit","Breath of the Mountains"],yl=["Valako's Roar"];function bl(e,t){let n={Any:[],Power:[],Frenzy:[],Endurance:[],unusedSwap:{Any:[],Power:[],Frenzy:[],Endurance:[]}};for(let p of e.skills)ml(n,p,e,t);let o=tt(e,["Infusion of Power"]);o.unusedSwap.length>0&&e.skills.some(p=>p.skillTypes.includes("GeneratesInfusion"))&&n.unusedSwap.Power.push(...o.unusedSwap);let s=tt(e,["Thaumaturgic Generator"]);n.Any.push(...s.active),n.unusedSwap.Any.push(...s.unusedSwap);let i=pt(e,hl);n.Power.push(...i.active),n.unusedSwap.Power.push(...i.unusedSwap);let l=pt(e,yl);n.Frenzy.push(...l.active),n.unusedSwap.Frenzy.push(...l.unusedSwap);let c=tt(e,["Cranial Impact"]);return n.Endurance.push(...c.active),n.unusedSwap.Endurance.push(...c.unusedSwap),n}var vl={Power:"Frenzy",Frenzy:"Endurance",Endurance:"Power"};function On(e,t,n){return{key:e,class:1,evaluate(o,s){if(en(o,"Conduit"))return null;let i=en(o,"Resonance"),l=bl(o,s),c=i?vl[t]:t,p=l[c],f=[...new Set([...p,...l.Any])].sort(be);if(f.length>0){let y=i&&p.length>0?" (Resonance)":"";return{status:"enabled",value:!0,source:`${t} Charges from ${f.join(", ")}${y}`}}if(o.flags[n])return{status:"enabled",value:!0,source:`${t} Charges (${n})`};let h=[...l.unusedSwap[c],...l.unusedSwap.Any];return h.length>0?ze(h):null}}}var wl=4,Sl=8,kl=4,xl=4;function Zt(e,t,n,o){let s=null,i=!1,l=!1;for(let f of e){let h=t(f);if(typeof h!="number"||!Number.isFinite(h)){l=!0;continue}if(h<=0)continue;i=!0;let y=f.name.trim();if(y.length===0||!Eo(f))continue;let w=zn(f.hitChance,h,f.hitRate,n);(!s||w>s.uptime||w===s.uptime&&be(y,s.name)<0)&&(s={name:y,uptime:w})}if(!i)return l?{class:3,status:"review",source:`${o} not measured (missing skill chance)`}:null;let c=l?"; some skills not measured (missing skill chance)":"";if(!s){let f=Ne(e,y=>{let w=t(y);return typeof w=="number"&&Number.isFinite(w)&&w>0});return{class:3,status:"review",source:`${f.length>0?`${o} uptime 0 % (${f.join(", ")}, non-hitting)`:`${o} uptime 0 % (non-hitting)`}${c}`}}let p=`${o} uptime ${Math.round(s.uptime*100)} % from ${s.name}${c}`;return s.uptime>=.5?{class:1,status:"enabled",value:!0,source:p}:{class:3,status:"review",source:p}}function Wn(e,t,n,o){return{key:e,class:1,evaluate(s){if(!s.flags[t])return null;let i=Zt(s.skills,l=>l.chances?.[n],xl,`${o} Exposure`);return i||{class:3,status:"review",source:`${o} Exposure uptime 0 % (${t}, no skill chance)`}}}}function Rl(e,t){return zn(e.hitChance,e.ailments[t],e.hitRate,e.ailmentDurations[t])}function zn(e,t,n,o){return!Number.isFinite(t)||!Number.isFinite(e)||!Number.isFinite(n)||!Number.isFinite(o)||t<=0||e<=0||n<=0||o<=0?0:1-(1-Math.max(0,Math.min(1,e/100*(t/100))))**(n*o)}var Cl=["Atalui's Bloodletting","Lifetap"],Ro=["Defiance Banner","Dread Banner","War Banner"],Al=["Aura","Buff","CreatesMinion","Herald","Mark","Minion","SummonsTotem"];function Eo(e){let t=e.skillTypes;return(t.includes("Attack")||t.includes("Damage"))&&!Al.some(n=>t.includes(n))}var _l=25,Pl=4;function El(e){let t=pt(e,["Blackheart"]);if(t.active.length===0)return t.unusedSwap.length>0?ze(t.unusedSwap):null;let n=null;for(let s of e.skills){let i=s.name.trim();if(i.length===0||!Eo(s))continue;let l=zn(s.hitChance,_l,s.hitRate,Pl);l<=0||(!n||l>n.uptime||l===n.uptime&&be(i,n.name)<0)&&(n={name:i,uptime:l})}if(!n)return{class:3,status:"review",source:"Intimidate from Blackheart, no hitting skill"};let o=`Intimidate uptime ${Math.round(n.uptime*100)} % from Blackheart (${n.name})`;return n.uptime>=.5?{class:1,status:"enabled",value:!0,source:o}:{class:3,status:"review",source:o}}function Mo(e,t,n){let o=null;for(let i of e){if(i.ailments[t]<=0)continue;let l=i.name.trim();if(l.length===0)continue;let c=Rl(i,t);(!o||c>o.uptime||c===o.uptime&&be(l,o.name)<0)&&(o={name:l,uptime:c})}if(!o)return null;let s=`${n} uptime ${Math.round(o.uptime*100)} % from ${o.name}`;return o.uptime>=.5?{class:1,status:"enabled",value:!0,source:s}:{class:3,status:"review",source:s}}function Xt(e,t,n){return{key:e,class:1,evaluate(o){return Mo(o.skills,t,n)}}}function Kn(e,t,n){return{key:e,class:1,evaluate(o,s){let i=Ne(o.skills,l=>l.ailments[t]>0);return i.length===0?null:s==="mapping"?{class:1,status:"enabled",value:!0,source:`${n} buildup from ${i.join(", ")}`}:{class:3,status:"review",source:`${n} buildup from ${i.join(", ")}`}}}}var tn=[{key:"multiplierRage",class:1,evaluate(e){return e.flags.CanGainRage?{status:"enabled",value:e.maxima.MaximumRage,source:"Rage generation (CanGainRage)"}:null}},{key:"multiplierCombo",class:1,evaluate(e){if(!e.mainSkill.skillTypes.includes("ComboStacking")||e.maxima.ComboStacksMax<=0)return null;let t=e.mainSkill.name.trim();return{status:"enabled",value:e.maxima.ComboStacksMax,source:t.length>0?`Combo stacking (${t})`:"Combo stacking"}}},{key:"multiplierWitheredStackCount",class:1,evaluate(e){let t=tt(e,["Wither Away"]);if(!e.flags.CanWither)return t.unusedSwap.length>0?ze(t.unusedSwap):null;let n=[...new Set([...Ne(e.skills,o=>o.name.includes("Wither")),...Gn(e.skills,o=>o.includes("Wither"))])].sort(be);return n.length>0?{status:"enabled",value:10,source:`Withered (10 stacks) from ${n.join(", ")}`}:t.active.length>0?{status:"enabled",value:1,source:"Withered (1 stack) from Wither Away"}:t.unusedSwap.length>0?ze(t.unusedSwap):{class:3,status:"review",source:"Withered from an unlisted source (CanWither)"}}},{key:"conditionEnemyCriticalWeakness",class:1,evaluate(e){let t=pt(e,rl),n=[...t.active,...ol.filter(o=>So(e,o))].sort(be);return n.length>0?{status:"enabled",value:!0,source:`Critical Weakness from ${n.join(", ")}`}:t.unusedSwap.length>0?ze(t.unusedSwap):e.flags.ApplyCriticalWeakness?{class:3,status:"review",source:"Critical Weakness from an unlisted source (ApplyCriticalWeakness)"}:null}},{key:"multiplierTailwind",class:1,evaluate(e){return e.flags.CanHaveTailwind?{class:3,status:"review",source:"Tailwind (CanHaveTailwind), lost when hit"}:null}},Xt("conditionEnemyShocked","Shock","Shock"),Xt("conditionEnemyIgnited","Ignite","Ignite"),{key:"conditionEnemyChilled",class:1,evaluate(e){let t=Ne(e.skills,n=>n.skillTypes.includes("ChillingArea")||n.skillTypes.includes("NonHitChill"));return t.length>0?{status:"enabled",value:!0,source:`Chill inflicted by ${t.join(", ")}`}:Mo(e.skills,"Chill","Chill")}},Xt("conditionEnemyBleeding","Bleed","Bleed"),Xt("conditionEnemyPoisoned","Poison","Poison"),Kn("conditionEnemyFrozen","Freeze","Freeze"),Kn("conditionEnemyElectrocuted","Electrocute","Electrocute"),Kn("conditionEnemyPinned","Pin","Pin"),On("usePowerCharges","Power","HaveMaximumPowerCharges"),On("useFrenzyCharges","Frenzy","HaveMaximumFrenzyCharges"),On("useEnduranceCharges","Endurance","HaveMaximumEnduranceCharges"),{key:"conditionEnemyArmourBroken",class:1,evaluate(e){let t=tt(e,["Anvil's Weight"]);if(!e.flags.CanArmourBreak)return t.unusedSwap.length>0?ze(t.unusedSwap):null;let n=(c,p)=>[...new Set([...Ne(e.skills,f=>c.includes(f.name.trim())),...Gn(e.skills,f=>p.includes(f))])].sort(be),o=pt(e,nl),s=[...n(el,tl),...o.active].sort(be);if(s.length>0)return{status:"enabled",value:!0,source:`Armour Break from ${s.join(", ")}`};let i=[...n(ko,ko),...t.active].sort(be),l=[...o.unusedSwap,...t.unusedSwap];if(i.length>0){let c=`Armour Break only from incidental sources (${i.join(", ")})`;return{class:3,status:"review",source:l.length>0?`${c}; ${Po(l)}`:c}}return l.length>0?ze(l):{class:3,status:"review",source:"Armour Break from an unlisted source (CanArmourBreak)"}}},Wn("conditionEnemyFireExposure","CanApplyFireExposure","FireExposure","Fire"),Wn("conditionEnemyColdExposure","CanApplyColdExposure","ColdExposure","Cold"),Wn("conditionEnemyLightningExposure","CanApplyLightningExposure","LightningExposure","Lightning"),{key:"buffOnslaught",class:1,evaluate(e){let t=pt(e,["The Fall of the Axe"]);return t.active.length>0?{status:"enabled",value:!0,source:"Onslaught from The Fall of the Axe"}:e.flags.Onslaught?{status:"enabled",value:!0,source:"Onslaught"}:t.unusedSwap.length>0?ze(t.unusedSwap):null}},{key:"buffArcaneSurge",class:1,evaluate(e){return e.skills.some(t=>t.supports.includes("Arcane Surge"))?{status:"enabled",value:!0,source:"Arcane Surge support"}:e.flags.ArcaneSurge?{status:"enabled",value:!0,source:"Arcane Surge (ArcaneSurge)"}:null}},{key:"buffUnholyMight",class:1,evaluate(e){return e.skills.some(t=>t.skillTypes.includes("Minion")&&t.supports.includes("Kurgal's Leash"))?{status:"enabled",value:!0,source:"Unholy Might from Kurgal's Leash"}:e.flags.UnholyMight?{status:"enabled",value:!0,source:"Unholy Might (UnholyMight)"}:null}},{key:"conditionEnemyBlinded",class:1,evaluate(e){return Zt(e.skills,t=>t.chances?.Blind,wl,"Blind")}},{key:"conditionEnemyDazed",class:1,evaluate(e){return Zt(e.skills,t=>t.chances?.Daze,Sl,"Daze")}},{key:"conditionImpaledRecently",class:1,evaluate(e){let t=Ne(e.skills,n=>(n.chances?.Impale??0)>0||n.supports.includes("Impale"));return t.length===0?null:{status:"enabled",value:!0,source:`Impale from ${t.join(", ")}`}}},{key:"conditionEnemyMaimed",class:1,evaluate(e){return Zt(e.skills,t=>t.supports.includes("Maim")?100:0,kl,"Maim")}},{key:"conditionLowLife",class:1,evaluate(e){return e.flags.LowLife?{status:"enabled",value:!0,source:"Low Life (LowLife)"}:null}},{key:"conditionFullLife",class:1,evaluate(e){return e.flags.FullLife?{status:"enabled",value:!0,source:"Full Life (FullLife)"}:null}},{key:"conditionEnemyHasOpenWeakness",class:1,evaluate(e,t){if(Ye[t].enemyIsBoss==="None")return null;let n=tt(e,["Predatory Instinct"]);return n.active.length>0?{status:"enabled",value:!0,source:"Open Weakness from Predatory Instinct"}:n.unusedSwap.length>0?ze(n.unusedSwap):null}},{key:"windDancerStacks",class:1,evaluate(e){return e.maxima.WindDancerStacksLimit<=0?null:{status:"enabled",value:e.maxima.WindDancerStacksLimit,source:"Wind Dancer"}}},{key:"conditionCritRecently",class:1,evaluate(e){if(en(e,"Resolute Technique"))return null;let t=Ne(e.skills,n=>(n.skillTypes.includes("Attack")||n.skillTypes.includes("Spell"))&&n.critChance>=10&&n.speed>0&&n.critChance/100*n.speed*4>=1);return t.length===0?null:{status:"enabled",value:!0,source:`Critical strikes from ${t.join(", ")}`}}},{key:"conditionHaveEnergyShield",class:1,evaluate(e){let t=e.maxima.EnergyShield;if(t<=0||en(e,"Eldritch Battery"))return null;let n=Math.max(0,e.maxima.Life??0),o=t/(n+t);if(o<.25){let s=o*100,i=Math.round(s);return{status:"review",source:`Energy Shield is ${i<25?String(i):(Math.round(s*10)/10<25?Math.round(s*10)/10:Math.floor(s*10)/10).toFixed(1)} % of Life + Energy Shield (under 25 %)`}}return{status:"enabled",value:!0,source:"Energy Shield"}}},{key:"conditionUsedWarcryRecently",class:1,evaluate(e){let t=Ne(e.skills,n=>n.skillTypes.includes("Warcry"));return t.length===0?null:{status:"enabled",value:!0,source:`Used a Warcry Recently (${t.join(", ")})`}}},{key:"flameWallAddedDamage",class:1,evaluate(e){if(!So(e,"Flame Wall")||!e.mainSkill.skillTypes.includes("Projectile"))return null;let t=e.mainSkill.name.trim();return{status:"enabled",value:!0,source:t.length>0?`Flame Wall with a Projectile main skill (${t})`:"Flame Wall with a Projectile main skill"}}},{key:"buffLifetap",class:1,evaluate(e){let t=Gn(e.skills,n=>Cl.includes(n));return t.length===0?null:{status:"enabled",value:!0,source:`Lifetap from ${t.join(", ")} support`}}},{key:"conditionEnemyIntimidated",class:1,evaluate(e){return El(e)}},{key:"bannerPlanted",class:1,evaluate(e){let t=Ne(e.skills,n=>Ro.includes(n.name));return t.length===0?null:{status:"enabled",value:!0,source:`Planted Banner (${t.join(", ")})`}}},{key:"bannerValour",class:1,evaluate(e){let t=Ne(e.skills,o=>Ro.includes(o.name)),n=e.maxima.MaximumValour??0;return t.length===0||n<=0?null:{status:"enabled",value:n,source:`Maximum Valour from ${t.join(", ")}`}}}];function Ml(e){if(e instanceof Error&&e.message.length>0)return e.message;let t=String(e);return t.length>0?t:"Rule evaluation failed"}function $o(e,t){for(let n of Co)e[n]=!0;for(let n of Ao){if(!Object.hasOwn(t,n))continue;let o=t[n];o!==void 0&&(e[n]=o)}}function $l(e,t,n,o,s,i){let l;try{l=e.evaluate(t,n,o)}catch(p){i.push({key:e.key,class:e.class,status:"not evaluated",source:Ml(p)});return}if(!l)return;if((l.class??e.class)===1&&l.status==="enabled"){s[e.key]=l.value,i.push({key:e.key,class:1,status:"enabled",source:l.source});return}i.push({key:e.key,class:3,status:"review",source:l.source})}var Il={DisableEHPGainOnBlock:!0};function Io(e){return{...Ye[e],...Il}}function To(e){let t={};for(let n of Object.keys(e).sort(be)){let o=e[n];o!==void 0&&(t[n]=o)}return t}function jn(e,t){let n=Io(e);return $o(n,t),To(n)}var Tl=new Set(["multiplierCombo","flameWallAddedDamage"]);function Fo(e){let t=0;for(let n of e.skills)n.comboStacksMax>t&&(t=n.comboStacksMax);return t}function Fl(e,t){let n=t.gem;if(typeof n!="string")return;let o=n.trim();if(t.skill!==void 0){let i=e.skills.find(l=>l.group===t.group&&l.skill===t.skill&&l.name.trim()===o);if(i!==void 0)return i}let s;for(let i of e.skills)i.group!==t.group||i.name.trim()!==o||(s===void 0||i.comboStacksMax>s.comboStacksMax)&&(s=i);return s}function Bl(e,t){let n=Fl(e,t);if(n===void 0)return;let o=n.comboStacksMax;return{...e,mainSkill:{name:n.name,skillTypes:n.skillTypes},maxima:{...e.maxima,ComboStacksMax:o>0?o:Fo(e)}}}function Dl(e,t,n){let o=`aligned main skill ${String(n.gem).trim()} (group ${n.group}) not found among the guide's skills`;return e==="multiplierCombo"?t.skills.some(i=>i.skillTypes.includes("ComboStacking"))||Fo(t)>0?{status:"review",source:`Combo stacking: ${o}`}:null:t.skills.some(s=>s.name==="Flame Wall")?{status:"review",source:`Flame Wall: ${o}`}:null}function Nl(e,t){let n=t.alignedMain;if(n===void 0)return{ruleSignals:e,rules:tn};let o=Bl(e,n);if(o!==void 0)return{ruleSignals:o,rules:tn};let s=tn.map(i=>Tl.has(i.key)?{...i,evaluate:l=>Dl(i.key,l,n)}:i);return{ruleSignals:e,rules:s}}function qn(e,t,n){let o=Io(t),s=[];$o(o,n.input);let{ruleSignals:i,rules:l}=Nl(e,n);for(let c of l)$l(c,i,t,n,o,s);for(let c of n.customMods)s.push({key:"customMods",class:3,status:"review",source:`Custom modifier: ${c}`});return{values:To(o),rows:s}}x();_e();_e();x();function on(){return{root:"/runtime",pob2:"/pob2",luajit:"",lua:"/app/lua"}}var Gl=/\bvar\s*=\s*"([^"]+)"/,Ol=/\bifSkill\s*=\s*"([^"]+)"/,Wl=/\bifSkill\s*=\s*\{([^}]*)\}/,Kl=/"([^"]+)"/g,Lo=new Map;function zl(e){if(e.startsWith("--"))return null;let t=Gl.exec(e)?.[1];if(!t)return null;let n=Ol.exec(e)?.[1];if(n)return[t,[n]];let o=Wl.exec(e)?.[1];if(o===void 0)return null;let s=Array.from(o.matchAll(Kl),i=>i[1]).filter(i=>!!i);return s.length>0?[t,s]:null}function jl(e){let t=new Map;for(let n of e.split(/\r?\n/)){let o=zl(n.trim());o&&t.set(o[0],o[1])}return t}function Uo(){let e=Ae(on().pob2,"src","Modules","ConfigOptions.lua"),t=Lo.get(e);return t||(t=jl(Le(e,"utf8")),Lo.set(e,t)),new Map(Array.from(t.entries(),([n,o])=>[n,[...o]]))}x();x();x();x();var pe=class extends Error{},ql=e=>e.replaceAll("&quot;",'"').replaceAll("&apos;","'").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"),Go=e=>e>=65&&e<=90||e>=97&&e<=122||e>=48&&e<=57||e===95||e===58||e===45,Hl=e=>e>=65&&e<=90||e>=97&&e<=122||e>=48&&e<=57||e===95,Oo=e=>e===32||e===9||e===10||e===13||e===12||e===11;function sn(e,t,n){let o=e.length;for(;t<o&&n(e.charCodeAt(t));)t++;return t}function Vl(e){let t={},n=e.length,o=0;for(;o<n;){o=sn(e,o,h=>!Go(h));let s=o;if(o=sn(e,o,Go),o===s)break;let i=o;if(o=sn(e,o,Oo),o>=n||e.charCodeAt(o)!==61)continue;o=sn(e,o+1,Oo);let l=e.charCodeAt(o);if(l!==34&&l!==39)continue;let c=o+1,p=e.indexOf(l===34?'"':"'",c);if(p===-1){o=c;continue}let f=e.slice(s,i);Object.hasOwn(t,f)||(t[f]=ql(e.slice(c,p))),o=p+1}return t}function Yl(e,t){let n=e.length;if(e.startsWith("<!--",t)){let o=e.indexOf("-->",t+4);return o===-1?n:o+3}if(e.startsWith("<![CDATA[",t)){let o=e.indexOf("]]>",t+9);return o===-1?n:o+3}if(e.startsWith("<Notes",t)&&(t+6>=n||!Hl(e.charCodeAt(t+6)))){let o=e.indexOf(">",t+6);if(o===-1)return n;if(o>t+6&&e.charCodeAt(o-1)===47)return o+1;let s=e.indexOf("</Notes>",o+1);return s===-1?n:s+8}return-1}function Ue(e){let t=e.length,n=[],o=0,s=0;for(;s<t;){let i=e.indexOf("<",s);if(i===-1)break;let l=Yl(e,i);l!==-1?(i>o&&n.push(e.slice(o,i)),n.push(" ".repeat(l-i)),o=l,s=l):s=i+1}return o===0?e:(o<t&&n.push(e.slice(o)),n.join(""))}function bt(e,t){return nt(Ue(e),t)}function nt(e,t){let n=new RegExp(String.raw`<${t}(?=[\s/>])[^<>]*>`,"g");return[...e.matchAll(n)].map(o=>Vl(o[0]))}function an(e,t){let n=nt(e,t)[0];if(!n)throw new pe(`PoB XML has no <${t}> element.`);return n}var ln=e=>e.map((t,n)=>({id:t.id??String(n+1),title:t.title??""}));function ke(e){let t=Ue(e),n=an(t,"Build"),o=an(t,"Tree"),s=an(t,"Skills"),i=an(t,"Items"),l=nt(t,"Config")[0]??{},c=nt(t,"Spec"),p=ln(c).map((w,k)=>({...w,treeVersion:c[k]?.treeVersion??""})),f=ln(nt(t,"SkillSet")),h=ln(nt(t,"ItemSet")),y=ln(nt(t,"ConfigSet"));if(p.length===0)throw new pe("PoB XML has no passive tree <Spec>.");return{level:Number(n.level??1),className:n.className??"",ascendClassName:n.ascendClassName??"None",targetVersion:n.targetVersion??"",mainSocketGroup:Number(n.mainSocketGroup??1),specs:p,skillSets:f,itemSets:h,configSets:y,active:{specId:o.activeSpec??"1",skillSetId:s.activeSkillSet??f[0]?.id??"1",itemSetId:i.activeItemSet??h[0]?.id??"1",configSetId:l.activeConfigSet??y[0]?.id??"1"}}}function Wo(e,t={}){let n=(o,s,i,l)=>{let c=o??s;if(!i.some(p=>p.id===c)){let p=i.map(f=>`${f.id} "${f.title}"`).join(", ");throw new pe(`No ${l} with id ${c}. Available: ${p}`)}return c};return{specId:n(t.specId,e.active.specId,e.specs,"passive tree"),skillSetId:n(t.skillSetId,e.active.skillSetId,e.skillSets,"skill set"),itemSetId:n(t.itemSetId,e.active.itemSetId,e.itemSets,"item set"),configSetId:n(t.configSetId,e.active.configSetId,e.configSets,"config set")}}x();var It=class extends pe{constructor(t){super(t),this.name="UnsupportedWeaponSetError"}},Jl=/<(Items|ItemSet)(?=[\s/>])[^<>]*>/g,Ql=/\sweaponSet\s*=\s*(?:"([^"]*)"|'([^']*)')/,Xl=/(\s)useSecondWeaponSet\s*=\s*(?:"[^"]*"|'[^']*')/g;function Ko(e){if(e===void 0)return null;let t=e.trim();if(!/^[+-]?\d+$/.test(t))return null;let n=Number(t);return Number.isSafeInteger(n)?n:null}function Zl(e){let t=Ql.exec(e);return t?Ko(t[1]??t[2]):null}function ed(e,t){let n=!1,o=e.replace(Xl,(s,i)=>n?"":(n=!0,`${i}useSecondWeaponSet="${t}"`));return n?o:e.replace(/(\s*\/?>)$/,` useSecondWeaponSet="${t}"$1`)}function rt(e){if(!e.includes("weaponSet"))return e;let t=Ue(e),n=[],o=0,s=!1;for(let i of t.matchAll(Jl)){let l=i.index,c=l+i[0].length,p=e.slice(l,c),f=Zl(p);if(f!==1&&f!==2)continue;let h=ed(p,f===2?"true":"false");h!==p&&(l>o&&n.push(e.slice(o,l)),n.push(h),o=c,s=!0)}return s?(o<e.length&&n.push(e.slice(o)),n.join("")):e}function Yn(e,t){if(!e.includes("weaponSet"))return;let n=bt(e,"Items")[0];if(!n)return;let o=bt(e,"ItemSet"),s;if(o.length===0)s=n.weaponSet;else{let i=n.activeItemSet??o[0]?.id??"1",l=o.find((c,p)=>(c.id??String(p+1))===i);s=l?l.weaponSet:n.weaponSet}if(Ko(s)===3)throw new It(`${t.label} has weapon set 3 active, which this tool does not support yet. In Path of Building 2, switch to weapon set 1 or 2 and export again.`)}x();var td=["Unique ID:","League:","Item Level:"];function Tt(e){let t=e.split(`
`).map(o=>o.trim()).filter(o=>o.length>0&&!td.some(s=>o.startsWith(s))),n=t.indexOf("Rarity: RARE");return n!==-1&&n+1<t.length&&t.splice(n+1,1),t.join(`
`)}function jo(e,t){return e===null||t===null?e===t:Tt(e.text)===Tt(t.text)}function qo(e,t){return e!==null&&t!==null&&e.name===t.name}function zo(e,t){return t==="swapped"?Ge[e]??e:e}function nd(e,t,n){let o=new Map,s=[],i=new Set;for(let p of t.slots){o.set(p.slot,p.item);let f=zo(p.slot,n);i.has(f)||(i.add(f),s.push(f))}let l=new Map;for(let p of e.slots)l.set(p.slot,p.item),i.has(p.slot)||(i.add(p.slot),s.push(p.slot));let c=[];for(let p of s){let f=zo(p,n),h=o.get(f)??null,y=l.get(p)??null;jo(h,y)||c.push({kind:"item",slot:p,...f!==p?{userSlot:f}:{},user:h,guide:y,sameName:qo(h,y)})}return c}function rd(e,t){let n=new Map(t.jewels.map(l=>[l.nodeId,l.item])),o=new Map(e.jewels.map(l=>[l.nodeId,l.item])),s=[...new Set([...n.keys(),...o.keys()])].sort((l,c)=>l-c),i=[];for(let l of s){let c=n.get(l)??null,p=o.get(l)??null;jo(c,p)||i.push({kind:"jewel",nodeId:l,user:c,guide:p,sameName:qo(c,p)})}return i}function Ho(e,t,n="identity"){return[...nd(e,t,n),...rd(e,t)]}x();function Vo(e){return{level:e.level,corruptLevel:e.corruptLevel,effectiveLevel:Math.max(e.level+e.corruptLevel,1),quality:e.quality}}function Ft(e){return e.skillId??e.name}function Pe(e){let t=new Map;return e.map((n,o)=>{let s=n.gems.find(h=>!h.support&&h.enabled),i=s?Ft(s):null,l=s?s.name:"",c=(t.get(i)??0)+1;t.set(i,c);let p=new Set(n.gems.map(Ft)),f=n.source!==null;return{index:o,key:i,name:l,occurrence:c,granted:f,gemKeys:p,group:n}})}function od(e,t){let n=0;for(let o of e)t.has(o)&&(n+=1);return n}function Jn(e,t){let n=new Map;for(let o of e){let s=t(o),i=n.get(s);i?i.push(o):n.set(s,[o])}return n}function sd(e,t,n,o,s){let i=[];for(let l of e)for(let c of t)i.push({guideIndex:l.index,userIndex:c.index,overlap:od(l.gemKeys,c.gemKeys)});i.sort((l,c)=>c.overlap-l.overlap||l.guideIndex-c.guideIndex||l.userIndex-c.userIndex);for(let l of i){if(s.has(l.guideIndex)||o.has(l.userIndex))continue;let c=n[l.guideIndex];c&&(s.add(l.guideIndex),o.set(l.userIndex,c))}}function ot(e,t){let n=c=>JSON.stringify([c.granted,c.key]),o=Jn(e,n),s=Jn(t,n),i=new Map,l=new Set;for(let[c,p]of o){let f=s.get(c);f&&sd(p,f,e,i,l)}return{guideForUser:i,pairedGuideIndices:l}}function id(e,t,n,o,s,i,l,c){s.enabled!==i.enabled&&l.push({kind:"support",op:"toggle",groupKey:e,groupOccurrence:t,gemKey:n,name:i.name,occurrence:o,guide:s,user:i});let p=Vo(s),f=Vo(i);if(p.effectiveLevel!==f.effectiveLevel||p.quality!==f.quality){let h=[];p.effectiveLevel!==f.effectiveLevel&&(p.level!==f.level&&h.push("level"),p.corruptLevel!==f.corruptLevel&&h.push("corruption")),p.quality!==f.quality&&h.push("quality"),c.push({kind:"gem-level",groupKey:e,groupOccurrence:t,gemKey:n,name:i.name,occurrence:o,causes:h,guide:p,user:f})}}function ad(e,t,n,o){let s=t.key,i=t.occurrence,l=t.granted?1:0,c=e.group.gems.slice(l),p=t.group.gems.slice(l),f=Jn(c,Ft),h=new Map;for(let w of p){let k=Ft(w),A=(h.get(k)??0)+1;h.set(k,A);let P=f.get(k)?.[A-1];if(!P){n.push({kind:"support",op:"remove",groupKey:s,groupOccurrence:i,gemKey:k,name:w.name,occurrence:A,guide:null,user:w});continue}id(s,i,k,A,P,w,n,o)}let y=new Map;for(let w of c){let k=Ft(w),A=(y.get(k)??0)+1;y.set(k,A),A>(h.get(k)??0)&&n.push({kind:"support",op:"add",groupKey:s,groupOccurrence:i,gemKey:k,name:w.name,occurrence:A,guide:w,user:null})}}function Yo(e,t){let n=Pe(e.groups),o=Pe(t.groups),{guideForUser:s,pairedGuideIndices:i}=ot(n,o),l=[],c=[],p=[];for(let f of o){let h=s.get(f.index);if(!h){if(f.granted)continue;l.push({kind:"skill-group",op:"remove",key:f.key,name:f.name,occurrence:f.occurrence,guide:null,user:f.group});continue}h.group.enabled!==f.group.enabled&&l.push({kind:"skill-group",op:"toggle",key:f.key,name:f.name,occurrence:f.occurrence,guide:h.group,user:f.group}),ad(h,f,c,p)}for(let f of n)i.has(f.index)||f.granted||l.push({kind:"skill-group",op:"add",key:f.key,name:f.name,occurrence:f.occurrence,guide:f.group,user:null});return[...l,...c,...p]}var Ge={"Weapon 1":"Weapon 1 Swap","Weapon 2":"Weapon 2 Swap","Weapon 1 Swap":"Weapon 1","Weapon 2 Swap":"Weapon 2"};function Qn(e){let t=Ue(rt(e)),n=/<Items(?:\s[^<>]*)?>/.exec(t)?.[0]??"";return/\suseSecondWeaponSet\s*=\s*(["'])true\1/.test(n)?2:1}function Zo(e){return e===2?["Weapon 1 Swap","Weapon 2 Swap"]:["Weapon 1","Weapon 2"]}function es(e,t){return t==="identity"||e===0?e:e===1?2:1}function ts(e,t){return t==="swapped"?{set1:e.set2,set2:e.set1}:{set1:e.set1,set2:e.set2}}var ld=["Weapon 1","Weapon 2","Weapon 1 Swap","Weapon 2 Swap"];function Jo(e){return e===1||e===2?e:0}function ns(e,t){return e.set1===t.set1&&e.set2===t.set2}function dn(e){return{set1:e.set1,set2:e.set2}}function rs(e,t){let n=new Map;for(let s of e.tree.nodes)s.ascendancy===null&&n.set(s.id,Jo(s.allocMode));let o=[];for(let s of t.tree.nodes){let i=s.ascendancy===null?n.get(s.id):void 0;i!==void 0&&o.push({user:s,guide:i,userMode:Jo(s.allocMode)})}return o.sort((s,i)=>s.user.id-i.user.id)}function os(e,t){let n=Pe(t.skills.groups),{guideForUser:o}=ot(Pe(e.skills.groups),n),s=[];for(let i of n){let l=o.get(i.index);l&&s.push({guide:l,user:i})}return s}function Qo(e,t){return e.items.slots.find(n=>n.slot===t)?.item??null}function dd(e,t){return e===null||t===null?e===t:Tt(e.text)===Tt(t.text)}function Xo(e,t,n,o,s){let i=0;for(let l of n)l.guide!==es(l.userMode,s)&&(i+=1);for(let l of o){let c=dn(l.guide.group),p=ts(dn(l.user.group),s);ns(c,p)||(i+=1)}for(let l of ld){let c=s==="swapped"?Ge[l]??l:l;dd(Qo(e,l),Qo(t,c))||(i+=1)}return i}function cn(e,t){let n=rs(e,t),o=os(e,t),s=Xo(e,t,n,o,"identity");return Xo(e,t,n,o,"swapped")<s?"swapped":"identity"}function ss(e,t,n){let o=[];for(let i of rs(e,t)){let l=es(i.userMode,n);i.guide!==l&&o.push({kind:"weapon-set-node",nodeId:i.user.id,name:i.user.name,guide:i.guide,user:l})}let s=[];for(let i of os(e,t)){let l=dn(i.guide.group),c=ts(dn(i.user.group),n);ns(l,c)||s.push({kind:"weapon-set-group",key:i.user.key,name:i.user.name,occurrence:i.user.occurrence,guide:l,user:c})}return[...o,...s]}var cd=/^\{enchant\}Allocates (.+)$/,is=/^Implicits:\s*(\d+)$/,st=e=>e.trim().toLowerCase();function Xn(e){let t=cd.exec(e.trim())?.[1]?.trim();return t||null}function vt(e){let t=[];for(let n of e.split(`
`)){let o=Xn(n);o!==null&&t.push(o)}return t}function as(e,t){let n=[...new Set(e.map(st))].sort(),o=[...new Set(t.map(st))].sort();return n.length===o.length&&n.every((s,i)=>s===o[i])}function Zn(e,t){let n=e.split(`
`),o=n.findIndex(w=>is.test(w.trim())),s=n.filter(w=>Xn(w)!==null).length,i=t.slice(s);if(i.length>0&&o===-1)return null;let l=w=>w.endsWith("\r")?"\r":"",c=[],p=0,f=-1;n.forEach((w,k)=>{if(Xn(w)!==null){let A=t[p];p+=1,A!==void 0&&c.push(`{enchant}Allocates ${A}${l(w)}`);return}if(c.push(w),k===o){f=c.length-1;for(let A of i)c.push(`{enchant}Allocates ${A}${l(w)}`)}});let h=t.length-s,y=c[f];if(h!==0&&y!==void 0){let w=Number(is.exec(y.trim())?.[1]??"0");c[f]=`Implicits: ${Math.max(0,w+h)}${l(y)}`}return c.join(`
`)}function ls(e,t,n){let o=new Set(t.map(st)),s=[...e],i=s.findIndex(l=>!o.has(st(l)));return i===-1?s.push(n):s[i]=n,s}var ud=(e,t)=>t==="swapped"?Ge[e]??e:e,pd=e=>e.endsWith(" Swap");function fd(e,t){let n=new Set,o=new Set;for(let i of t.nodes)i.allocMode!==0&&i.allocMode!==1||(o.add(i.id),n.add(st(i.name)));let s=i=>{for(let l of vt(i))n.add(st(l))};for(let i of e.slots)i.item&&!pd(i.slot)&&s(i.item.text);for(let i of e.jewels)(i.nodeId>=65536||o.has(i.nodeId))&&s(i.item.text);return n}function ds(e,t,n,o="identity"){let s=fd(t,n),i=new Map(t.slots.map(c=>[c.slot,c.item])),l=[];for(let c of e.slots){if(!c.item)continue;let p=vt(c.item.text),f=ud(c.slot,o),h=new Set;for(let y of p){let w=st(y);s.has(w)||h.has(w)||(h.add(w),l.push({kind:"anoint",slot:c.slot,...f!==c.slot?{userSlot:f}:{},notable:y,user:i.get(f)??null,guideAnoints:p}))}}return l}x();function gd(e,t){return e<t?-1:e>t?1:0}function cs(e,t){let n=new Map(e.options.map(f=>[f.key,f])),o=new Map(t.options.map(f=>[f.key,f])),s=[...new Set([...n.keys(),...o.keys()])].sort(gd),i=[];for(let f of s){let h=n.get(f),y=o.get(f),w=h?h.value:null,k=y?y.value:null;if(w===k)continue;let A=h??y;A&&i.push({kind:"config",key:f,type:A.type,guide:w,user:k,default:A.default})}let l=e.customMods,c=t.customMods;return(l.length!==c.length||l.some((f,h)=>f.title!==c[h]?.title||f.text!==c[h]?.text))&&i.push({kind:"custom-mods",guide:l,user:c}),i}x();function tr(e){let t=0,n=0,o=0,s=0;for(let i of e.nodes)if(!(i.type==="ClassStart"||i.type==="AscendClassStart")){if(i.ascendancy!==null){n+=1;continue}t+=1,i.allocMode===1?o+=1:i.allocMode===2&&(s+=1)}return{passivePoints:t-Math.min(o,s),ascendancyPoints:n,weaponSet1Points:o,weaponSet2Points:s}}var Oe=(e,t)=>e-t,nr=e=>e.ascendancy===null&&e.type!=="AscendClassStart",fs=e=>nr(e)&&(e.type==="Notable"||e.type==="Keystone");function gs(e,t){let n=new Map;for(let s of t)n.set(s,new Set);for(let s of e){let i=n.get(s.id);if(i)for(let l of s.linked)l!==s.id&&t.has(l)&&(i.add(l),n.get(l)?.add(s.id))}let o=new Map;for(let[s,i]of n)o.set(s,[...i].sort(Oe));return o}function ms(e,t){let n=new Set,o=[];for(let s of[...e].sort(Oe)){if(n.has(s))continue;let i=[...er([s],e,t)].sort(Oe);for(let l of i)n.add(l);o.push(i)}return o}function md(e,t){let n=new Map,o=[];for(let s of e)n.has(s)||(n.set(s,null),o.push(s));for(;o.length>0;){let s=[];for(let i of o)for(let l of t.get(i)??[])n.has(l)||(n.set(l,i),s.push(l));o=s}return n}function hd(e,t){let n=[],o=e;for(;o!=null;)n.push(o),o=t.get(o);return n.reverse(),n}function yd(e,t){let n=new Map;for(let o of e){let s=t.get(o)??[];n.set(o,s.filter(i=>e.has(i)).length)}return n}function us(e,t,n){let o=new Set(e),s=yd(o,t),i=[...o].filter(c=>n.has(c)&&(s.get(c)??0)<=1),l=new Set;for(let c=0;c<i.length;c++){let p=i[c];if(o.has(p)){o.delete(p),l.add(p);for(let f of t.get(p)??[]){if(!o.has(f))continue;let h=(s.get(f)??0)-1;s.set(f,h),n.has(f)&&h<=1&&i.push(f)}}}return l}function er(e,t,n){let o=new Set,s=[];for(let i of e)t.has(i)&&!o.has(i)&&(o.add(i),s.push(i));for(let i=0;i<s.length;i++){let l=s[i];for(let c of n.get(l)??[])t.has(c)&&!o.has(c)&&(o.add(c),s.push(c))}return o}function bd(e,t,n,o){let s=new Set,i=[],l=[];for(let c of e.values())!nr(c)||t.has(c.id)||(s.add(c.id),fs(c)&&i.push(c.id),(o.has(c.id)||c.linked.some(p=>n.has(p)))&&l.push(c.id));return i.sort(Oe),l.sort(Oe),{ids:s,targets:i,starts:l}}function vd(e,t,n,o){let{ids:s,targets:i,starts:l}=bd(e,t,n,o),c=gs(e.values(),s),p=md(l,c),f=[],h=new Set,y=new Map;for(let A of i){if(!p.has(A))continue;let P=hd(A,p);for(let D of P)h.add(D),y.set(D,(y.get(D)??0)+1);f.push({kind:"tree",op:"add",target:A,name:e.get(A)?.name??"",nodes:P,shared:[],orphans:[]})}for(let A of f)A.shared=A.nodes.slice(0,-1).filter(P=>(y.get(P)??0)>1).sort(Oe);let w=new Set([...s].filter(A=>!h.has(A))),k=ms(w,c).map(A=>({kind:"tree",op:"add",target:null,name:"",nodes:A,shared:[],orphans:[]}));return[...f,...k]}function wd(e,t,n,o){let s=gs(t.values(),n),i=new Set,l=[],c=new Set;for(let P of n){if(e.has(P))continue;i.add(P);let D=t.get(P);fs(D)?l.push(P):D.type!=="ClassStart"&&c.add(P)}l.sort(Oe);let p=er(o,n,s),f=P=>{let D=new Set(P),O=new Set([...n].filter(M=>!D.has(M))),K=er(o,O,s);return[...p].filter(M=>!D.has(M)&&!K.has(M)).sort(Oe)},h=us(n,s,c),y=[],w=new Set;for(let P of l){let D=new Set(n);D.delete(P);let K=[...us(D,s,c)].filter(j=>!h.has(j)).sort(Oe),M=[P,...K];for(let j of M)w.add(j);y.push({kind:"tree",op:"remove",target:P,name:t.get(P)?.name??"",nodes:M,shared:[],orphans:f(M)})}let k=new Set([...i].filter(P=>!w.has(P))),A=ms(k,s).map(P=>({kind:"tree",op:"remove",target:null,name:"",nodes:P,shared:[],orphans:f(P)}));return[...y,...A]}function ps(e,t,n){return[...e.values()].filter(o=>o.ascendancy!==null&&o.type!=="AscendClassStart"&&!t.has(o.id)).sort((o,s)=>o.id-s.id).map(o=>({kind:"ascendancy",op:n,nodeId:o.id,name:o.name}))}function Sd(e,t){return[...t.values()].filter(n=>{let o=e.get(n.id);return o!==void 0&&n.attribute!==o.attribute}).sort((n,o)=>n.id-o.id).map(n=>({kind:"attribute",nodeId:n.id,name:n.name,user:n.attribute,guide:e.get(n.id).attribute}))}function hs(e,t){let n=new Map(e.nodes.map(c=>[c.id,c])),o=new Map(t.nodes.map(c=>[c.id,c])),s=new Set,i=new Set,l=[];for(let c of o.values())if(nr(c)){s.add(c.id);for(let p of c.linked)i.add(p);c.type==="ClassStart"&&l.push(c.id)}return l.sort(Oe),[...vd(n,o,s,i),...wd(n,o,s,l),...ps(n,o,"add"),...ps(o,n,"remove"),...Sd(n,o)]}function rr(e,t){return e.call("facts",{buildId:t})}function ys(e,t){return kd(e,t).units}function kd(e,t){let n=cn(e,t);return{weaponSetMapping:n,units:[...hs(e.tree,t.tree),...Ho(e.items,t.items,n),...ds(e.items,t.items,t.tree,n),...Yo(e.skills,t.skills),...cs(e.config,t.config),...ss(e,t,n)]}}x();function bs(...e){let t=new Map,n=new Map,o=(p,f)=>{let h=n.get(p)??new Set;h.add(f),n.set(p,h)};for(let p of e)for(let f of p){let h=t.get(f.id);(!h||h.name.trim()===""&&f.name.trim()!=="")&&t.set(f.id,f);for(let y of f.linked)y!==f.id&&(o(f.id,y),o(y,f.id))}let s=p=>{let f=t.get(p);return!f||f.ascendancy!==null||f.type!=="Notable"&&f.type!=="Keystone"?"":f.name.trim()},i=(p,f)=>{let h=new Set;for(let w of p)for(let k of n.get(w)??[])f.has(k)||h.add(k);let y=[...h].sort((w,k)=>w-k);for(let w of y)f.add(w);return y},l=p=>{let f=new Set([p]),h=[p];for(let y=1;y<=8&&h.length>0;y++){h=i(h,f);let w=h.find(k=>s(k)!=="");if(w!==void 0)return s(w)}return null},c=p=>{let f=t.get(p);return f?.type==="Normal"&&f.ascendancy===null};return(p,f)=>{let h=(f??t.get(p)?.name??"").trim(),y=h===""||c(p)?l(p):null;return h===""?y===null?`small passive (node ${p})`:`small passive near ${y}`:y===null?h:`${h} (near ${y})`}}x();x();_e();_e();_e();_e();var Bt=e=>e===""?"unknown":e,xd=["0_1","0_2","0_3","0_4","0_5"],Rd=/\btreeVersionList\s*=\s*\{([^}]*)\}/,Cd=/"([^"]+)"/g,vs=new Map,wt;function un(){if(wt!==void 0)return wt;try{let e=yt(new URL("../pins.json",self.location.href)),t=JSON.parse(Le(e,"utf8"));if(typeof t.pob2?.commit=="string"&&t.pob2.commit.length>0)return wt=t.pob2.commit,wt}catch{}return wt="601768b",wt}function Ad(e){let t=Rd.exec(e)?.[1];return t===void 0?[]:Array.from(t.matchAll(Cd),n=>n[1]).filter(n=>!!n)}function _d(e,t){return mt(t)?e.filter(n=>{try{return nn(Ae(t,n)).isDirectory()}catch{return!1}}):[...e]}function Pd(e=on().pob2){let t=Ae(e,"src","GameVersions.lua"),n=Ae(e,"src","TreeData"),o=vs.get(e);if(o)return o;try{let s=Ad(Le(t,"utf8"));if(s.length>0){let i=_d(s,n);return vs.set(e,i),i}}catch{}return xd}var St=class extends Error{version;supported;constructor(t,n,o){super(o),this.name="UnsupportedTreeVersionError",this.version=t,this.supported=n}},Ed=/^(\d+)_(\d+)$/;function Md(e){return`This build is from a newer game version than this release supports. Support needs a later release of this tool that pins a Path of Building 2 version with that game version's data; until then you can compare builds from ${e[0]===0?`Early Access 0.${e[1]}`:`game version ${e[0]}.${e[1]}`} or earlier.`}function ws(e){let t=Ed.exec(e);return t?[Number(t[1]),Number(t[2])]:null}function $d(e,t){let n=ws(e);if(!n)return null;let o=null;for(let s of t){let i=ws(s);i&&(o===null||i[0]>o[0]||i[0]===o[0]&&i[1]>o[1])&&(o=i)}return o&&(n[0]>o[0]||n[0]===o[0]&&n[1]>o[1])?o:null}function Id(e){return e.length===0?"none":e.length===1?e[0]:`${e[0]}..${e[e.length-1]}`}var Td=/<Spec(?=[\s/>])[^<>]*>/g,Fd=/(?<=\s)treeVersion\s*=\s*(?:"([^"]*)"|'([^']*)')/;function or(e){let t=[];for(let n of e.matchAll(Td)){let o=Fd.exec(n[0]),s=o?.[1]??o?.[2]??"";s!==""&&t.push(s)}return t}function ks(e,t){let n=t?.supported??Pd(),o=new Set(n),s=t?.pob2Commit??un(),i=t?.label??"Build";for(let l of e)if(l!==""&&!o.has(l)){let c=Bt(l),p=`${i} uses passive tree ${c}, which is not included in this build (PoB2 ${s}; supported: ${Id(n)}).`,f=$d(l,n),h=f?`${p} ${Md(f)}`:p;throw new St(l,n,h)}}function Dt(e,t){let n=typeof e=="string"?ke(e):e;ks(n.specs.map(o=>o.treeVersion),t)}function xs(e,t){ks(or(e),t)}function Ss(e,t){let{specId:n}=Wo(e,t);return e.specs.find(s=>s.id===n)?.treeVersion??""}function Rs(e,t,n){let o=Ss(e,n?.guide),s=Ss(t,n?.user),i={guide:o,user:s,same:o===s},l={guide:e.targetVersion,user:t.targetVersion,same:e.targetVersion===t.targetVersion},c=[];return i.same||c.push(`Passive tree version differs: guide ${Bt(i.guide)}, yours ${Bt(i.user)}`),l.same||c.push(`Target game version differs: guide ${Bt(l.guide)}, yours ${Bt(l.user)}`),{tree:i,target:l,ok:i.same&&l.same,warnings:c}}function Cs(){return{version:"0.1.0-beta.9",pob2Commit:un()}}function Nt(e){return`poe2-guide-check ${e.version} \xB7 PoB2 ${e.pob2Commit}`}var pn=["tree","skills","items","config"],fn={tree:{label:"passive tree",tag:"Tree",attr:"activeSpec"},skills:{label:"skill set",tag:"Skills",attr:"activeSkillSet"},items:{label:"item set",tag:"Items",attr:"activeItemSet"},config:{label:"config set",tag:"Config",attr:"activeConfigSet"}};function ir(e){let t=n=>({id:n.id,title:n.title});return{tree:e.specs.map(t),skills:e.skillSets.map(t),items:e.itemSets.map(t),config:e.configSets.map(t)}}function gn(e){return e!==void 0&&pn.some(t=>e[t]!==void 0)}var Bd=e=>e.length>0?e.map(t=>`${t.id} "${t.title}"`).join(", "):"(none)";function Dd(e,t,n){let{label:o}=fn[e],s=t.trim(),i=`Available ${o}s: ${Bd(n)}`;if(s!==""){let l=n.filter(f=>f.id===s);if(l.length===1)return l[0].id;let c=s.toLowerCase(),p=l.length===0?n.filter(f=>f.title.trim().toLowerCase()===c):l;if(p.length===1)return p[0].id;if(p.length>1)throw new pe(`Guide ${o} "${t}" is ambiguous: ${p.length} ${o}s match. ${i}`)}throw new pe(`No guide ${o} matches "${t}". ${i}`)}var Nd=e=>e.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");function sr(e,t,n,o){let s=new RegExp(String.raw`<${t}(?=[\s/>])[^<>]*>`).exec(Ue(e));if(!s)throw new pe(`PoB XML has no <${t}> element.`);let i=e.slice(s.index,s.index+s[0].length),l=`${n}="${Nd(o)}"`,c=new RegExp(String.raw`(\s)${n}\s*=\s*(?:"[^"]*"|'[^']*')`,"g"),p=!1,f=i.replace(c,(y,w)=>p?"":(p=!0,`${w}${l}`)),h=p?f:`<${t} ${l}${i.slice(t.length+1)}`;return e.slice(0,s.index)+h+e.slice(s.index+i.length)}function Ld(e,t){let n=bt(e,"ItemSet").find((s,i)=>(s.id??String(i+1))===t),o=n?.weaponSet?.trim();return o!==void 0&&/^[+-]?\d+$/.test(o)?{useSecond:Number(o)===2?"true":"false",weaponSet:o}:{useSecond:n?.useSecondWeaponSet==="true"?"true":"false",weaponSet:void 0}}function ar(e,t){if(!gn(t))return e;let n=ir(ke(e)),o=[];for(let i of pn){let l=t[i];l!==void 0&&o.push([i,Dd(i,l,n[i])])}let s=e;for(let[i,l]of o){let{tag:c,attr:p}=fn[i];if(s=sr(s,c,p,l),i!=="items")continue;let f=Ld(s,l);s=sr(s,"Items","useSecondWeaponSet",f.useSecond);let h=bt(s,"Items")[0]?.weaponSet!==void 0;(f.weaponSet!==void 0||h)&&(s=sr(s,"Items","weaponSet",f.weaponSet??(f.useSecond==="true"?"2":"1")))}return s}function As(e,t,n){return Rs(ke(ar(e,n)),ke(t))}x();var Ud="Kalandra's Touch",lr="slotset:Ring 1+Ring 2",Gd=new Set(["Ring 1","Ring 2"]),Ms=e=>e in Ge,$s=e=>e.endsWith(" Swap"),kt=e=>Gd.has(e),Y=e=>({measuredBy:"none",reason:"other",note:e}),ne=e=>({measuredBy:"none",reason:e});function Od(e,t){if(t.guide!==null){let o=e.find(s=>s.group===t.guide);if(o)return o.index+1}let n=e.find(o=>o.key===t.key&&o.occurrence===t.occurrence);return n?n.index+1:null}function Wd(e,t){if(t.user!==null){let o=e.find(s=>s.group===t.user);if(o)return o.index+1}let n=e.find(o=>o.key===t.key&&o.occurrence===t.occurrence);return n?n.index+1:null}function Fe(e,t){e.loopRequestIds.has(t.id)||(e.loopRequestIds.add(t.id),e.loopRequests.push(t))}function Lt(e,t){return t.ambiguousKeys.has(e)?Y("ambiguous"):t.rowByKey.has(e)?t.claim([e]):null}function Kd(e,t){if(e.op==="remove")return Y("removal");let n=e.nodes.map(s=>`node:${s}`);if(n.some(s=>t.ambiguousKeys.has(s)))return Y("ambiguous");let o=n.filter(s=>t.rowByKey.has(s));return o.length>0?t.claim(o):Y("not evaluated")}function zd(e,t){return e.op==="remove"?Y("removal"):Lt(`node:${e.nodeId}`,t)??Y("not evaluated")}function jd(e){e.claimed.add("slot:Ring 1"),e.claimed.add("slot:Ring 2"),Fe(e,{id:lr,kind:"slotset",slots:["Ring 1","Ring 2"],guideTexts:[e.guideRingBySlot.get("Ring 1")?.text??null,e.guideRingBySlot.get("Ring 2")?.text??null]});let t=e.loopResultsById.get(lr);if(t){let n=["slot:Ring 1","slot:Ring 2"].filter(o=>e.rowByKey.has(o)&&!e.ambiguousKeys.has(o));return{measuredBy:"loop",dpsPct:t.dpsPct,ehpPct:t.ehpPct,setKey:lr,...n.length>0?{rowKeys:n}:{}}}return ne("same-name-item")}function qd(e,t){if(!kt(e.slot)||e.guide===null)return!1;let n=e.slot==="Ring 1"?"Ring 2":"Ring 1",o=t.userRingBySlot.get(n)??null;return o!==null&&o.name===e.guide.name}function Hd(e,t){if(qd(e,t))return ne("ambiguous-replacement");if(e.guide===null)return ne("same-name-item");let n=`slot:${e.slot}`;Fe(t,{id:n,kind:"item",slot:e.slot,guideText:e.guide.text});let o=t.loopResultsById.get(n);return o?{measuredBy:"loop",dpsPct:o.dpsPct,ehpPct:o.ehpPct}:ne("same-name-item")}function Vd(e){if(e.guide===null)return null;let t=vt(e.guide.text),n=e.user?vt(e.user.text):[];return as(t,n)?null:{text:Zn(e.guide.text,n),note:n.length===0?`without the guide's anoint ${t.join(", ")}`:`with your anoint ${n.join(", ")}`}}function Is(e,t,n){if(!kt(e))return!1;if(n.hasKalandra||n.hasCrossSlotAmbiguousRing)return!0;if(t===null)return!1;let o=e==="Ring 1"?"Ring 2":"Ring 1";return n.userRingBySlot.get(o)?.name===t.name}function Yd(e,t,n){let o=`slot:${e.slot}`;if(n.claimed.add(o),t.text===null)return Y("anoint edit: no Implicits line");Fe(n,{id:o,kind:"item",slot:e.slot,guideText:t.text});let s=n.loopResultsById.get(o);if(!s)return Y("not evaluated");let i=n.rowByKey.has(o)&&!n.ambiguousKeys.has(o)?[o]:[];return{measuredBy:"loop",dpsPct:s.dpsPct,ehpPct:s.ehpPct,note:t.note,...i.length>0?{rowKeys:i}:{}}}function Jd(e,t){if(t.weaponSetMapping==="swapped"&&Ms(e.slot)||$s(e.slot))return ne("swap-slot");if(e.user===null)return Y("no user item on this slot");let n=ls(vt(e.user.text),e.guideAnoints,e.notable),o=Zn(e.user.text,n);if(o===null)return Y("anoint edit: no Implicits line");let s=`anoint:${e.slot}:${e.notable}`;Fe(t,{id:s,kind:"item",slot:e.userSlot??e.slot,guideText:o});let i=t.loopResultsById.get(s);return i?{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct}:Y("not evaluated")}function _s(e){let t=e.gem||"(none)";return e.minion?`${t} (${e.minion})`:t}function Qd(e){let{mainSkillBefore:t,mainSkillAfter:n}=e;if(!t||!n)return null;let o=s=>s.minion||null;return t.gem===n.gem&&o(t)===o(n)?null:{before:_s(t),after:_s(n)}}function Xd(e,t){Fe(t,e.request);let n=t.loopResultsById.get(e.setKey);if(!n)return ne("swap-slot");let o=Qd(n);return{measuredBy:"loop",dpsPct:n.dpsPct,ehpPct:n.ehpPct,setKey:e.setKey,...e.inactive&&n.dpsPct===0&&n.ehpPct===0?{outsideMetric:!0}:{},...o?{mainSkillChange:o}:{}}}function Zd(e,t){if(t.swapSet?.guideSlots.includes(e.slot))return Xd(t.swapSet,t);if(t.weaponSetMapping==="swapped"&&Ms(e.slot)||$s(e.slot))return ne("swap-slot");if(t.hasKalandra&&kt(e.slot))return jd(t);if(t.hasCrossSlotAmbiguousRing&&kt(e.slot))return t.claimed.add(`slot:${e.slot}`),ne("ambiguous-replacement");let n=Is(e.slot,e.guide,t)?null:Vd(e);return n?Yd(e,n,t):e.sameName?Hd(e,t):Lt(`slot:${e.slot}`,t)??Y(e.guide===null?"removal":"not evaluated")}function ec(e,t){if(e.sameName)return ne("same-name-item");let n=t.jewelSetByNodeId.get(e.nodeId);if(n){let o=n.memberNodeIds.map(l=>`jewel:${l}`),s=t.claim(o);if(s.measuredBy==="none")return s;Fe(t,n.request);let i=t.loopResultsById.get(n.id);if(i){let l=t.userAllocatedNodes!==null&&!t.userAllocatedNodes.has(n.parentNodeId);return{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct,setKey:n.id,...l&&i.dpsPct===0&&i.ehpPct===0?{outsideMetric:!0}:{}}}return Y("not evaluated")}return Lt(`jewel:${e.nodeId}`,t)??Y(e.guide===null?"removal":"not evaluated")}function tc(e,t){if(t.indexedUser.length===0)return Y("removal");let n=Wd(t.indexedUser,e),o=n!==null?t.indexedUser[n-1]?.group:e.user;if(n===null||!o?.enabled)return Y("removal");if(t.userMainGroup!==void 0&&n===t.userMainGroup)return ne("main-group");let s=`group-disable:${n}`;Fe(t,{id:s,kind:"group-disable",group:n});let i=t.loopResultsById.get(s);return i?{measuredBy:"loop",dpsPct:i.dpsPct,ehpPct:i.ehpPct,...Fs(n,i,t.userMainGroup)?{outsideMetric:!0}:{}}:Y("removal")}function nc(e,t){if(e.op==="remove")return tc(e,t);if(e.op!=="add")return Y("not evaluated");let n=Od(t.indexedGuide,e);return n===null?Y("not evaluated"):Lt(`group:${n}`,t)??Y("not evaluated")}function rc(e,t){let n=`config:${e}`;for(let s of t.ambiguousKeys)if(s===n||s.startsWith(`${n}#`))return Y("ambiguous");let o=t.rows.filter(s=>s.key===n||s.key.startsWith(`${n}#`)).map(s=>s.key);return o.length>0?t.claim(o):Y("not evaluated")}var mn=(e,t)=>`${e??""}\0${t}`,Ps=e=>e.skillId??e.name;function Ts(e,t,n,o){let s=o?1:0,i=0;for(let l=s;l<e.gems.length;l++){let c=e.gems[l];if(c&&Ps(c)===t&&(i+=1,i===n))return{index:l+1,isGrantedGem:!1}}return o&&n===1&&e.gems[0]&&Ps(e.gems[0])===t?{index:1,isGrantedGem:!0}:null}function Fs(e,t,n){return n!==void 0&&e!==n&&t.dpsPct===0&&t.ehpPct===0}function Je(e,t){let n=e.op==="add"?t.guideEntry:t.userEntry;return Ts(n.group,e.gemKey,e.occurrence,n.granted)}function Bs(e,t){let n=e.op==="add"?e.guide:e.user;if(n!==null)return n.support===!0;let o=Je(e,t);return o?(e.op==="add"?t.guideEntry:t.userEntry).group.gems[o.index-1]?.support===!0:!1}function oc(e,t){let n=new Map;for(let o of e){if(o.kind!=="support"||o.op!=="add"&&o.op!=="remove")continue;let s=mn(o.groupKey,o.groupOccurrence),i=t.get(s);if(!i||Je(o,i)?.isGrantedGem||!Bs(o,i))continue;let l=n.get(s);l||(l={adds:[],removes:[]},n.set(s,l)),o.op==="add"?l.adds.push(o):l.removes.push(o)}return n}function sc(e,t){if(e.userGroups===void 0)return null;let n=Pe(e.userGroups),{guideForUser:o}=ot(t,n),s=new Map;for(let c of n){let p=o.get(c.index);p&&s.set(mn(c.key,c.occurrence),{userEntry:c,guideEntry:p})}let i=new Map,l=new Map;for(let[c,{adds:p,removes:f}]of oc(e.units,s))if(p.length===1&&f.length===1){let[h]=p,[y]=f;h&&y&&i.set(c,{add:h,remove:y})}else p.length>=1&&f.length>=1&&l.set(c,{adds:p,removes:f});return{pairedByGroup:s,swapByGroup:i,setSwapByGroup:l}}function hn(e,t,n,o){return t?{measuredBy:"loop",dpsPct:t.dpsPct,ehpPct:t.ehpPct,...o,...Fs(e,t,n)?{outsideMetric:!0}:{}}:ne("group-merged")}function dr(e,t){if(e.guideEntry.key===null)return[];let n=`group:${e.guideEntry.index+1}`;return!t.rowByKey.has(n)||t.ambiguousKeys.has(n)?[]:(t.claimed.add(n),[n])}function cr(e,t,n){let o=`support:${e}:${t.name}`,s=t.occurrence>1?`${o}#${t.occurrence}`:o,i=n.rowByKey.has(s)?s:n.rowByKey.has(o)?o:null;return i?(n.claimed.add(i),[i]):[]}function ic(e,t,n){let o=Je(e.add,t),s=Je(e.remove,t);if(!o||!s)return ne("group-merged");let i=t.userEntry.index+1,l=t.guideEntry.index+1,c=t.guideEntry.group.gems[o.index-1]??e.add.guide,p=t.userEntry.group.gems[s.index-1]??e.remove.user,f=cr(l,e.add,n),h=`gem-swap:${i}:${e.remove.gemKey}#${e.remove.occurrence}->${e.add.gemKey}#${e.add.occurrence}`;Fe(n,{id:h,kind:"gem",ops:[{kind:"gemReplace",group:i,index:s.index,userSkillId:p?.skillId??null,userNameSpec:p?.name??e.remove.name,guideGroup:l,guideGem:o.index,guideSkillId:c?.skillId??null,guideNameSpec:c?.name??e.add.name}]});let y=n.loopResultsById.get(h);return y&&f.push(...dr(t,n)),hn(i,y,n.userMainGroup,{setKey:h,note:`swap ${e.remove.name} for ${e.add.name}`,...f.length>0?{rowKeys:f}:{}})}function ac(e,t,n){let o=Je(e,t);if(!o)return ne("group-merged");let s=t.userEntry.index+1,i=t.guideEntry.index+1,l=t.guideEntry.group.gems[o.index-1]??e.guide,c=cr(i,e,n),p=`gem-add:${s}:${e.gemKey}#${e.occurrence}`;Fe(n,{id:p,kind:"gem",ops:[{kind:"gemAdd",group:s,guideGroup:i,guideGem:o.index,guideSkillId:l?.skillId??null,guideNameSpec:l?.name??e.name}]});let f=n.loopResultsById.get(p);return f&&c.push(...dr(t,n)),hn(s,f,n.userMainGroup,c.length>0?{rowKeys:c}:void 0)}function lc(e,t){let n=[];for(let o of e){let s=Je(o,t);if(!s)return null;let i=t.userEntry.group.gems[s.index-1]??o.user;n.push({index:s.index,userSkillId:i?.skillId??null,userNameSpec:i?.name??o.name})}return n}function dc(e,t,n){let o=t.userEntry.index+1,s=t.guideEntry.index+1,i=lc(e.removes,t);if(!i)return ne("group-merged");let l=[],c=[];for(let w of e.adds){let k=Je(w,t);if(!k)return ne("group-merged");let A=t.guideEntry.group.gems[k.index-1]??w.guide;l.push({guideGroup:s,guideGem:k.index,guideSkillId:A?.skillId??null,guideNameSpec:A?.name??w.name}),c.push(...cr(s,w,n))}let p=e.removes.map(w=>`${w.gemKey}#${w.occurrence}`).join("+"),f=e.adds.map(w=>`${w.gemKey}#${w.occurrence}`).join("+"),h=`gem-set-swap:${o}:${p}->${f}`;Fe(n,{id:h,kind:"gem",ops:[{kind:"gemSupportSetSwap",group:o,removes:i,adds:l}]});let y=n.loopResultsById.get(h);return y&&c.push(...dr(t,n)),hn(o,y,n.userMainGroup,{setKey:h,...c.length>0?{rowKeys:c}:{}})}function cc(e,t){if(!t.gemCtx||e.op!=="add"&&e.op!=="remove")return ne("group-merged");let n=mn(e.groupKey,e.groupOccurrence),o=t.gemCtx.pairedByGroup.get(n);if(!o)return ne("group-merged");if(Je(e,o)?.isGrantedGem)return ne("granted");if(!Bs(e,o))return Y("active gem in paired group");let s=t.gemCtx.setSwapByGroup.get(n);if(s)return dc(s,o,t);let i=t.gemCtx.swapByGroup.get(n);return i?ic(i,o,t):e.op==="remove"?Y("removal"):ac(e,o,t)}function uc(e,t){if(!t.gemCtx)return ne("group-merged");let n=t.gemCtx.pairedByGroup.get(mn(e.groupKey,e.groupOccurrence));if(!n)return ne("group-merged");let o=Ts(n.userEntry.group,e.gemKey,e.occurrence,n.userEntry.granted);if(!o)return ne("group-merged");if(o.isGrantedGem)return ne("granted");let s=n.userEntry.index+1,i=n.userEntry.group.gems[o.index-1],l=`gem-level:${s}:${e.gemKey}#${e.occurrence}`;return Fe(t,{id:l,kind:"gem",ops:[{kind:"gemLevel",group:s,index:o.index,userSkillId:i?.skillId??null,userNameSpec:i?.name??e.name,level:e.guide.level,quality:e.guide.quality,corruptLevel:e.guide.corruptLevel}]}),hn(s,t.loopResultsById.get(l),t.userMainGroup)}function pc(e,t){switch(e.kind){case"tree":return Kd(e,t);case"ascendancy":return zd(e,t);case"attribute":return Lt(`node:${e.nodeId}`,t)??Y("not evaluated");case"item":return Zd(e,t);case"jewel":return ec(e,t);case"anoint":return Jd(e,t);case"skill-group":return nc(e,t);case"support":return cc(e,t);case"gem-level":return uc(e,t);case"config":return rc(e.key,t);default:return Y("not evaluated")}}function fc(e,t){return t.has(e.key)?!0:e.ambiguousKeys?.some(n=>t.has(n))??!1}function gc(e){let t=new Map,n=new Set;for(let o of e){t.set(o.key,o),o.ambiguous&&n.add(o.key);for(let s of o.ambiguousKeys??[])n.add(s)}return{rowByKey:t,ambiguousKeys:n}}function Es(e){let t=new Map;for(let n of e??[])kt(n.slot)&&t.set(n.slot,n.item);return t}function mc(e,t){for(let[n,o]of[["Ring 1","Ring 2"],["Ring 2","Ring 1"]]){let s=e.get(n)??null;if(!s)continue;let i=t.get(n)??null,l=t.get(o)??null;if(i?.name!==s.name&&l?.name===s.name)return!0}return!1}function hc(e){let t=Es(e.guideSlots),n=Es(e.userSlots);for(let i of e.units)i.kind!=="item"||!kt(i.slot)||(t.has(i.slot)||t.set(i.slot,i.guide),n.has(i.slot)||n.set(i.slot,i.user));let o=[t.get("Ring 1"),t.get("Ring 2"),n.get("Ring 1"),n.get("Ring 2")].some(i=>i?.name===Ud),s=mc(t,n);return{guideRingBySlot:t,userRingBySlot:n,hasKalandra:o,hasCrossSlotAmbiguousRing:s}}function yc(e,t,n,o){let s=`jewelset:${e.nodeId}`,i=o.get(e.nodeId)?.grantedSockets??[],l=[...new Set([e.nodeId,...t,...i])],c=[{nodeId:e.nodeId,text:e.item.text},...t.map(p=>({nodeId:p,text:n.get(p)?.item.text??null}))];return{id:s,parentNodeId:e.nodeId,memberNodeIds:l,request:{id:s,kind:"jewelset",entries:c}}}function bc(e){let t=e.guideActiveWeaponSet,n=e.userActiveWeaponSet;if(e.weaponSetMapping!=="swapped"||t===void 0||n===void 0||e.guideSlots===void 0)return null;let o=Zo(t),s=o.map(c=>e.guideSlots?.find(p=>p.slot===c));if(s.some(c=>c===void 0))return null;let i=`slotset:${o.join("+")}`;return{setKey:i,guideSlots:o,inactive:n!==(t===1?2:1),request:{id:i,kind:"slotset",slots:o.map(c=>Ge[c]??c),guideTexts:s.map(c=>c?.item?.text??!1),explicitEmpty:!0,mainSkill:!0}}}function vc(e){let t=new Map;if(!e.guideJewels||e.guideJewels.length===0)return t;let n=new Map(e.guideJewels.map(i=>[i.nodeId,i])),o=new Map((e.userJewels??[]).map(i=>[i.nodeId,i])),s=new Map;for(let i of e.units)i.kind==="jewel"&&s.set(i.nodeId,i);for(let i of e.guideJewels){if(!i.grantedSockets||i.grantedSockets.length===0)continue;let l=s.get(i.nodeId);if(!l||l.guide===null||l.sameName)continue;let c=yc(i,i.grantedSockets,n,o);for(let p of c.memberNodeIds)t.set(p,c)}return t}function ur(e){let{rowByKey:t,ambiguousKeys:n}=gc(e.rows),{guideRingBySlot:o,userRingBySlot:s,hasKalandra:i,hasCrossSlotAmbiguousRing:l}=hc(e),c=vc(e),p=e.userAllocatedNodeIds!==void 0?new Set(e.userAllocatedNodeIds):null,f=Pe(e.guideGroups),h=e.userGroups?Pe(e.userGroups):[],y=sc(e,f),w=new Map((e.loopResults??[]).map(M=>[M.id,M])),k=new Set,A=[],P=new Set,D={rows:e.rows,rowByKey:t,ambiguousKeys:n,indexedGuide:f,indexedUser:h,weaponSetMapping:e.weaponSetMapping,claim:M=>{if(M.some(j=>n.has(j)))return Y("ambiguous");for(let j of M)k.add(j);return{measuredBy:"compare",rowKeys:M}},claimed:k,hasKalandra:i,hasCrossSlotAmbiguousRing:l,guideRingBySlot:o,userRingBySlot:s,jewelSetByNodeId:c,swapSet:bc(e),userAllocatedNodes:p,gemCtx:y,userMainGroup:e.userMainGroup,loopResultsById:w,loopRequests:A,loopRequestIds:P},O=e.units.filter(M=>M.kind!=="anoint"||!Is(M.slot,o.get(M.slot)??null,D)).map(M=>{let j=M.kind==="config"?e.configIfSkill?.get(M.key):void 0;return{...M,...j&&j.length>0?{ifSkill:[...j]}:{},...pc(M,D)}}),K=e.rows.filter(M=>M.zero!==!0&&!fc(M,k)).map(M=>M.key);return{units:O,unmappedRows:K,loopRequests:A}}x();var wc="TotalEHP";function Ut(e,t){if(!e.startsWith("slot:"))return!1;let n=e.slice(5);return n.endsWith(" Swap")?!0:t==="swapped"&&n in Ge}function mr(e,t){return e.filter(n=>!n.zero&&Ut(n.key,t)).map(n=>({key:n.key,reason:"swap-slot"}))}function Sc(e){for(let t of["FullDPS","CombinedDPS","TotalDPS"])if(e.includes(t))return t;return"none"}function Ds(e){if(e.category==="Tree"&&e.nodeId!==void 0)return`node:${e.nodeId}`;if(e.category==="Item"&&e.slotName!==void 0)return`slot:${e.slotName}`}var pr=(e,t)=>`${e}\0${t??""}`;function fr(e,t,n){let o={key:t,category:e.category,name:e.name,impact:e.impact,impactPercent:e.impactPercent};return e.perPoint!==void 0&&(o.perPoint=e.perPoint),n&&(o.ambiguousKeys=n),o}function kc(e,t,n="stat"){let o=new Map;for(let l of t){if(!l.evaluated)continue;let c=pr(l.category,l.name);o.set(c,[...o.get(c)??[],l])}let s=new Map;for(let l of e){if(Ds(l)!==void 0)continue;let c=pr(l.category,l.name);s.set(c,(s.get(c)??0)+1)}let i=new Map;return e.map(l=>{let c=Ds(l);if(c!==void 0)return fr(l,c);let p=pr(l.category,l.name),f=o.get(p)??[],h=i.get(p)??0;i.set(p,h+1);let y=s.get(p)??0;if(f.length===0)throw new Error(`unknown row key: ${l.category} "${l.name}"`);if(y>f.length)throw new Error(`${y} builder rows for ${f.length} candidates: ${l.category} "${l.name}"`);let w=f[h];return y===f.length&&w?fr(l,w.key):fr(l,`ambiguous:${n}:${l.category}:${l.name}#${h+1}`,f.map(k=>k.key))})}function Ns(e,t){let n={rows:new Map,ambiguous:[]};for(let o of e){for(let s of o.ambiguousKeys??[o.key])if(!t.has(s))throw new Error(`unknown row key ${s}`);o.ambiguousKeys?n.ambiguous.push(o):n.rows.has(o.key)||n.rows.set(o.key,o)}return n}var Ls=e=>new Set(e.ambiguous.flatMap(t=>t.ambiguousKeys??[]));function xc(e,t,n){let o=new Set(t.map(f=>f.key)),s=Ns(e==="none"?[]:n.dps,o),i=Ns(n.ehp,o),l=new Set([...Ls(s),...Ls(i)]),c=[],p=new Set;for(let f of t){if(p.has(f.key))continue;p.add(f.key);let h=s.rows.get(f.key),y=i.rows.get(f.key);(f.evaluated||h||y)&&c.push(Rc(f,h,y,l.has(f.key)))}for(let f of s.ambiguous)c.push(Us(f,"dps"));for(let f of i.ambiguous)c.push(Us(f,"ehp"));return c}function Rc(e,t,n,o=!1){let s={key:e.key,category:t?.category??n?.category??e.category,name:t?.name??n?.name??e.name??e.key,dps:t?.impact??0,dpsPercent:t?.impactPercent??0,ehp:n?.impact??0,ehpPercent:n?.impactPercent??0,perPoint:t?.perPoint??null,ehpPerPoint:n?.perPoint??null,zero:!t&&!n&&!o};return o&&(s.ambiguous=!0),s}function Us(e,t){let n=t==="dps";return{key:e.key,category:e.category,name:e.name,dps:n?e.impact:0,dpsPercent:n?e.impactPercent:0,ehp:n?0:e.impact,ehpPercent:n?0:e.impactPercent,perPoint:n?e.perPoint??null:null,ehpPerPoint:n?null:e.perPoint??null,zero:!1,ambiguousKeys:e.ambiguousKeys??[]}}var gr=e=>Array.isArray(e)?e:[];async function Gs(e,t,n,o,s,i){let l=await e.call("comparePower",{xml:t,stat:n,...i!==void 0?{guideConfig:i}:{}});return kc(gr(l?.results),s,o)}async function Os(e,t,n,o){let s=await e.call("compareCandidates",{xml:t,...n!==void 0?{guideConfig:n}:{}}),i=gr(s?.candidates),l=Sc(gr(s?.sidebar)),c=l==="none"?[]:await Gs(e,t,l,"dps",i,n),p=()=>Gs(e,t,wc,"ehp",i,n),f=o?await o(p):await p();return{dpsStat:l,rows:xc(l,i,{dps:c,ehp:f})}}var Cc=5;function Ws(e,t,n){let o=Pe(t),s=Pe(n),{guideForUser:i}=ot(o,s),l=new Map;for(let c of s){let p=i.get(c.index);p&&l.set(p.index+1,c.group)}return e.map(c=>{let p=/^support:(\d+):/.exec(c.key);if(!p)return c;let f=l.get(Number(p[1]));return f&&f.gems.filter(y=>y.support).length>=Cc?{...c,illegal:!0}:c})}x();function Ks(e,t){if(t.gem===""||e.gem!==t.gem||!e.stage||!t.stage)return null;let n=Math.min(e.stage.effective,t.stage.max);return n<1||n===t.stage.effective?null:{group:t.group,gem:t.gem,stage:n}}function zs(e,t){return t.stageGem?{group:e.group,index:t.stageGem.index,stage:e.stage,...t.stageGem.skillId?{skillId:t.stageGem.skillId}:{}}:null}function js(e,t){return e==="none"?null:e==="FullDPS"&&t.stageGem?.inFullDPS!==!0?"TotalDPS":e}function qs(e,t,n,o,s){let i=e.stage??{saved:null,effective:1,max:1},l=t.stage??{saved:null,effective:1,max:1};return{key:`stage:${t.gem}`,status:"review",gem:t.gem,guide:i,user:l,measuredStage:Math.min(i.effective,l.max),dpsStat:n,dps:s-o,dpsPercent:o===0?0:(s/o-1)*100}}x();function hr(e,t){if(t.gem===""||e.gem!==t.gem)return null;let n=e.statSet,o=t.statSet;return!n||!o||n.skillId!==o.skillId||n.effective===o.effective||!Number.isInteger(n.effective)||n.effective<1||n.effective>o.labels.length||!t.statSetGem?null:{group:t.group,index:t.statSetGem.index,skillId:o.skillId,statSet:n.effective}}function Vs(e,t){return e==="none"?null:e==="FullDPS"&&t.statSetGem?.inFullDPS!==!0?"TotalDPS":e}function Hs(e){let t=e?.saved??null,n=e?.effective??1;return{saved:t,effective:n,label:e?.labels[n-1]||`stat set ${n}`}}function Ys(e,t,n,o,s){if(s===o)return null;let i=o===0?0:(s/o-1)*100;return o!==0&&Math.abs(i)<.05?null:{key:`statSet:${t.gem}`,status:"review",gem:t.gem,guide:Hs(e.statSet),user:Hs(t.statSet),dpsStat:n,dps:s-o,dpsPercent:i,topWarning:o===0?s!==0:Math.abs(i)>=25}}function Ac(e,t){return e<t?-1:e>t?1:0}var _c={"questAct 1ClearfellBeira":"Act 1: Clearfell \u2014 Beira","questAct 1FreythornKing In The Mists":"Act 1: Freythorn \u2014 King In The Mists","questAct 1Ogham ManorCandlemass":"Act 1: Ogham Manor \u2014 Candlemass","questAct 2Valley of the TitansMedallion":"Act 2: Valley of the Titans \u2014 Medallion","questAct 2Spires of DesharSisters of Garukhan Shrine":"Act 2: Spires of Deshar \u2014 Sisters of Garukhan Shrine","questAct 3Azak BogIgnagduk":"Act 3: Azak Bog \u2014 Ignagduk","questAct 3Venom CryptsVenom Draught":"Act 3: Venom Crypts \u2014 Venom Draught","questAct 3Jiquani's MachinariumBlackjaw":"Act 3: Jiquani's Machinarium \u2014 Blackjaw","questAct 4Eye of HinekoraSilent Hall":"Act 4: Eye of Hinekora \u2014 Silent Hall","questAct 4Eye of HinekoraTribal Medicine":"Act 4: Eye of Hinekora \u2014 Tribal Medicine","questAct 4Halls Of The DeadTawhoa's Test":"Act 4: Halls Of The Dead \u2014 Tawhoa's Test","questAct 4Halls Of The DeadTasalio's Test":"Act 4: Halls Of The Dead \u2014 Tasalio's Test","questAct 4Halls Of The DeadNgamahu's Test":"Act 4: Halls Of The Dead \u2014 Ngamahu's Test","questAct 4Abandoned PrisonGoddess of Justice":"Act 4: Abandoned Prison \u2014 Goddess of Justice","questInterlude 2Khari CrossingMolten Shrine":"Interlude 2: Khari Crossing \u2014 Molten Shrine","questInterlude 2QimahSeven Pillars":"Interlude 2: Qimah \u2014 Seven Pillars","questInterlude 3Kriar VillageLythara":"Interlude 3: Kriar Village \u2014 Lythara"};function Sr(e){let t=_c[e];if(t)return t;let n=/^quest((?:Act|Interlude)\s+\d+|Epilog)(.+)$/.exec(e);if(!n)return null;let o=n[1],s=n[2];if(!o||!s)return null;let i=s.replace(/([a-z])([A-Z])/,"$1 \u2014 $2");return`${o}: ${i}`}function Pc(e){let t=e.trim();if(!t.endsWith(")"))return t;let n=0;for(let o=t.length-1;o>=0;o--){let s=t[o];if(s===")")n++;else if(s==="("&&(n--,n===0))return o>0&&/\s/.test(t[o-1]??"")?t.slice(0,o).trim():t}return t}function Ec(e,t){let n=Sr(e);if(n)return n;let o=t.get(`config:${e}`);if(!o)return e;let s=Pc(o.name);return s.length>0?s:e}function Mc(e,t,n){let o=new Map(e.options.map(c=>[c.key,c])),s=new Map(t.options.map(c=>[c.key,c])),i=new Map(n.map(c=>[c.key,c]));return[...new Set([...o.keys(),...s.keys()])].sort(Ac).map(c=>{let p=o.get(c),f=s.get(c),h=p?p.value:null,y=f?f.value:null,w=p&&f?"both":p?"guide":"user",k=p!==void 0&&f!==void 0&&p.value===f.value;return{key:c,label:Ec(c,i),guide:h,user:y,setBy:w,same:k}})}function $c(e,t){let n=ke(e),o=ir(n);if(!gn(t)&&Object.values(o).every(i=>i.length<=1))return{};let s=n.active;return{guideSets:{used:{tree:s.specId,skills:s.skillSetId,items:s.itemSetId,config:s.configSetId},available:o}}}function ti(e,t){let n={...e!=="none"?{preset:e}:{},...gn(t)?{guideSets:t}:{}};return Object.keys(n).length>0?n:void 0}function yr(e){let t={};for(let o of e.options)t[o.key]=o.value;let n=[];for(let o of e.customMods)for(let s of o.text.split(/\r?\n/)){let i=s.trim();i.length>0&&n.push(i)}return{input:t,customMods:n}}function Ic(e){let t=e.ehp.find(i=>i.set===e.saved)?.TotalEHP??0,n=e.ehp.find(i=>i.set!==e.saved);if(!n)return{saved:e.saved,measured:e.saved,keptBy:"main-skill-set"};let o=Math.max(Math.abs(t),Math.abs(n.TotalEHP));return o===0||Math.abs(n.TotalEHP-t)<=1e-9*o?{saved:e.saved,measured:e.saved,keptBy:"equal"}:{saved:e.saved,measured:n.TotalEHP>t?n.set:e.saved,keptBy:"higher-ehp"}}function Tc(e,t){let n=mr(e,t);return n.length>0?{unrankedRows:n}:{}}async function ni(e,t,n,o){if(n===null)return o();let{token:s}=await e.call("mutate",{buildId:t,kind:"weaponSet",set:n});try{return await o()}finally{await e.call("restore",{buildId:t,token:s})}}function Fc(e,t,n){let o=xt(n);if(o!==null)return s=>ni(e,t,o,s)}function Bc(e,t){let n=new Map(t.map(o=>[o.id,o.ehpPct]));return e.map(o=>{let s=n.get(o.id);if(s===void 0)throw new Error(`loopMeasure EHP pass lost unit ${o.id}`);return{...o,ehpPct:s}})}var xt=e=>e.measured===e.saved?null:e.measured;async function vr(e,t){return Ic(await e.call("weaponSetEhp",{buildId:t}))}async function kr(e,t,n=null){let o=l=>e.call("calc",{buildId:t,keys:l}),{output:s}=await o(["CombinedDPS","TotalEHP"]),i=n===null?s.TotalEHP:(await ni(e,t,n,()=>o(["TotalEHP"]))).output.TotalEHP;return{CombinedDPS:s.CombinedDPS??0,TotalEHP:i??0}}var Dc=e=>e.replaceAll("&quot;",'"').replaceAll("&apos;","'").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"),Js=/^Rarity:\s*(\S+)/i,Nc=/^[^:{}]+:\s/;function Lc(e){let t=e.split(/\r?\n/).map(l=>l.trim()).filter(l=>l!==""),n=t.findIndex(l=>Js.test(l)),o=(Js.exec(t[n]??"")?.[1]??"").toUpperCase(),s=o==="NORMAL"||o==="MAGIC"?1:2,i=[];for(let l of t.slice(n+1)){if(i.length>=s||Nc.test(l))break;i.push(l)}return i.join(" ")}function Uc(e){let t=Ue(e),n=[];for(let o of t.matchAll(/<Item(?=[\s/>])[^<>]*>/g)){let s=/\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(o[0]),i=Number(s?.[1]??s?.[2]);if(!s||!Number.isInteger(i))continue;let l="";if(!o[0].endsWith("/>")){let c=o.index+o[0].length,p=t.indexOf("<",c),f=e.slice(c,p===-1?void 0:p);l=Lc(Dc(f))}n.push({id:i,name:l||`Item ${i}`})}return n}function Qs(e){return[...new Set(e)]}function Xs(e,t){let n=t.loadCheck;if(!n)return{gems:[],items:[]};let o=new Set(n.itemIds);return{gems:Qs(n.unrecognisedGems),items:Qs(Uc(e).filter(s=>!o.has(s.id)).map(s=>s.name))}}function Gc(e,t,n,o){let s=Xs(e,t),i=Xs(n,o);return[s,i].some(c=>c.gems.length>0||c.items.length>0)?{unrecognised:{guide:s,user:i}}:{}}function wr(e,t){return rr(e,t)}async function Zs(e,t,n){let{token:o}=await e.call("mutate",{buildId:t,...n});try{let s=await vr(e,t),i=await kr(e,t,xt(s)),{spirit:l}=await wr(e,t);return{totals:i,spirit:l,ehpWeaponSet:s}}finally{await e.call("restore",{buildId:t,token:o})}}async function br(e,t,n,o){let{token:s}=await e.call("mutate",{buildId:t,...n});try{return await kr(e,t,o)}finally{await e.call("restore",{buildId:t,token:s})}}function Oc(e,t){let n=/^node:(\d+)$/.exec(e.key);if(!n)return e;let o=e.name.trim()!==""&&e.name!==e.key?e.name:void 0;return{...e,name:t(Number(n[1]),o)}}function Wc(e,t,n,o){let s=new Map(t.map(p=>[p.id,p.name.trim()])),i=new Map(n.map(p=>[p.id,p.name.trim()])),l=new Map;for(let p of e){if(p.kind!=="tree")continue;let f=p.op==="add"?s:i,h=p.op==="add"?i:s;for(let y of p.nodes){let w=o(y,f.get(y)||h.get(y)||void 0);l.has(y)||l.set(y,w)}}let c={};for(let p of[...l.keys()].sort((f,h)=>f-h))c[String(p)]=l.get(p);return c}async function Kc(e,t){let{buildId:n}=await e.call("load",{xml:t,name:"user"});return(await e.call("mainSkill",{buildId:n})).gem}function zc(e,t){return e.gems.some(n=>n.enabled&&!n.support&&n.name===t)}function jc(e,t,n,o){if(!e.enabled)return;let s=e.skillNames??[];if(s.length===0)return t!==o&&zc(e,n)?{candidate:{group:t},selected:!1}:void 0;let i=s.indexOf(n)+1;if(i===0)return;let l=e.selectedSkill??0,c=l>0&&s[l-1]===n;if(!(t===o&&c))return{candidate:{group:t,skill:i},selected:c}}function qc(e,t,n){if(t==="")return[];let o=[],s=[];return e.forEach((i,l)=>{let c=jc(i,l+1,t,n);c&&(c.selected?o:s).push(c.candidate)}),[...o,...s]}async function Hc(e,t,n,o){let i=(await rr(e,t)).skills.groups[n-1],l=i?.skillNames??[],c=i?.selectedSkill??0;return c>0&&l[c-1]===o?c:l.indexOf(o)+1}async function Vc(e,t,n,o){if(!n.stage||o==="none")return;let s=await e.call("mainSkill",{buildId:t}),i=Ks(n,s),l=js(o,s),c=i&&zs(i,s);if(!l||!c?.skillId)return;let{token:p}=await e.call("mutate",{buildId:t,kind:"skillStage",...c}),f;try{f=await e.call("mainSkill",{buildId:t})}finally{await e.call("restore",{buildId:t,token:p})}return qs(n,s,l,s[l],f[l])}async function Yc(e,t,n,o,s){if(!hr(n,o))return;let i=await e.call("mainSkill",{buildId:t}),l=hr(n,i),c=Vs(s,i);if(!l||!c)return;let{token:p}=await e.call("mutate",{buildId:t,kind:"skillStatSet",...l}),f;try{f=await e.call("mainSkill",{buildId:t})}finally{await e.call("restore",{buildId:t,token:p})}return Ys(n,i,c,i[c],f[c])??void 0}async function ei(e,t,n,o,s){let i=await Vc(e,t,n,s),l=await Yc(e,t,n,o,s);return{...i?{stageReview:i}:{},...l?{statSetReview:l}:{}}}async function Jc(e,t,n,o,s){let i=await e.call("mainSkill",{buildId:t});if(o===""||i.gem===o)return s(i);for(let l of qc(n.skills.groups,o,i.group)){let{group:c}=l,p=[];try{let f=async w=>{let{token:k}=await e.call("mutate",{buildId:t,kind:"mainSocketGroup",group:c,...w!==void 0?{skill:w}:{}});p.push(k)};await f(l.skill);let h=l.skill;if(h===void 0){if(h=await Hc(e,t,c,o),h===0)continue;await f(h)}let y=await e.call("mainSkill",{buildId:t});if(y.gem!==o)continue;return await s({...y,switchedFrom:{group:i.group,gem:i.gem}},h)}finally{for(let f of p.reverse())await e.call("restore",{buildId:t,token:f})}}return s(i)}async function ri(e,t,n,o){let s=rt(t),i=rt(n),l=ar(s,o?.guideSets),c;if(o?.preset!==void 0&&o.preset!=="none"){if(!Object.hasOwn(Ye,o.preset))throw new Error(`Unknown preset "${String(o.preset)}" (expected "none", "pinnacle-boss", or "mapping")`);c=o.preset}Dt(l,{label:"Guide build"}),Dt(i,{label:"User build"}),Yn(l,{label:"Guide build"}),Yn(i,{label:"User build"});let p=await Kc(e,i),{buildId:f}=await e.call("load",{xml:l,name:"guide"}),h=await wr(e,f),y=h.spirit,w=c?(await e.call("configSignals",{buildId:f,values:Ye[c]})).signals:void 0,k,A,P,D,O,K;await Jc(e,f,h,p,async(G,Z)=>{if(k=G,c&&w){let te=yr(h.config);G.switchedFrom!==void 0&&(te.alignedMain={group:G.group,gem:G.gem,...Z!==void 0?{skill:Z}:{}}),O=qn(w,c,te);let ge=await Zs(e,f,{kind:"configBatch",reset:!0,values:O.values,customMods:[],flasksAndCharms:"all"});P=ge.totals,y=ge.spirit,K=ge.ehpWeaponSet,A=await kr(e,f,xt(K)),D=await br(e,f,{kind:"configBatch",reset:!0,values:jn(c,te.input),customMods:[],flasksAndCharms:"all"},xt(K))}else K=await vr(e,f)});let{buildId:M}=await e.call("load",{xml:i,name:"user"}),j=await e.call("mainSkill",{buildId:M}),E=await wr(e,M),oe=E.spirit,le,de;if(c&&A&&P&&D&&O){let{signals:G}=await e.call("configSignals",{buildId:M,values:Ye[c]}),Z=yr(E.config),te=qn(G,c,Z),ge=yr(h.config),ye=await Zs(e,M,{kind:"configBatch",reset:!0,values:te.values,customMods:[],flasksAndCharms:"all"}),$e=ye.totals;oe=ye.spirit,le=ye.ehpWeaponSet;let Ze=await br(e,M,{kind:"configBatch",reset:!0,values:ge.input,customMods:h.config.customMods},xt(le)),we=await br(e,M,{kind:"configBatch",reset:!0,values:jn(c,Z.input),customMods:[],flasksAndCharms:"all"},xt(le));de={profiles:{guideConfig:{guide:A,user:Ze},realistic:{guide:P,user:$e},pobDefault:{guide:D,user:we}},realisticConfig:{guide:O,user:te}}}le??=await vr(e,M);let he=Fc(e,M,le),se=cn(h,E),xe=ys(h,E),R=Uo(),Q=async G=>{let{dpsStat:Z,rows:te}=await Os(e,l,G,he),ge=Ws(te,h.skills.groups,E.skills.groups),ye={units:xe,rows:ge,weaponSetMapping:se,guideGroups:h.skills.groups,userGroups:E.skills.groups,userMainGroup:j.group,guideSlots:h.items.slots,userSlots:E.items.slots,guideJewels:h.items.jewels,userJewels:E.items.jewels,userAllocatedNodeIds:E.tree.nodes.map(lt=>lt.id),configIfSkill:R,guideActiveWeaponSet:Qn(l),userActiveWeaponSet:Qn(i)},{units:$e,unmappedRows:Ze,loopRequests:we}=ur(ye);if(we.length>0){let lt=o?.loopOrder==="reversed"?[...we].reverse():we,jt=qe=>e.call("loopMeasure",{buildId:M,xml:l,stat:qe,units:lt,...G?{guideConfig:G}:{}}),qt=await jt(Z),q=he?Bc(qt.units,(await he(()=>jt("none"))).units):qt.units;({units:$e,unmappedRows:Ze}=ur({...ye,loopResults:q}))}return{dpsStat:Z,rows:ge,units:$e,unmappedRows:Ze}},ae,Me;if(de){let{token:G}=await e.call("mutate",{buildId:M,kind:"configBatch",reset:!0,values:de.realisticConfig.user.values,customMods:[],flasksAndCharms:"all"});try{ae=await Q(de.realisticConfig.guide.values),Me=await ei(e,M,k,j,ae.dpsStat)}finally{await e.call("restore",{buildId:M,token:G})}}else ae=await Q(),Me=await ei(e,M,k,j,ae.dpsStat);let{dpsStat:We,units:ve,unmappedRows:At}=ae,ce=bs(h.tree.nodes,E.tree.nodes),C=ae.rows.map(G=>Oc(G,ce)),$=k.gem!==""&&k.gem===j.gem,U=Mc(h.config,E.config,C),z={guide:{level:ke(l).level,...tr(h.tree)},user:{level:ke(i).level,...tr(E.tree)},nodeNames:Wc(ve,h.tree.nodes,E.tree.nodes,ce)};return{basis:{config:"each build's own active set",preset:c??"none",configSetId:{guide:h.config.configSetId,user:E.config.configSetId},...c?{rowsConfig:"realistic"}:{},ehpWeaponSet:{guide:K,user:le},...$c(l,o?.guideSets)},dpsStat:We,weaponSetMapping:se,mainSkill:{guide:k,user:j},dpsComparable:$,config:U,units:ve,rows:C,unmappedRows:At,...Tc(C,se),spirit:{guide:y,user:oe},tree:z,...de??{},...Gc(l,h,i,E),...Me}}x();_e();_e();_e();var si={format:1,frames:{},gems:{},uniques:{},bases:{},trees:[],passives:{}},it={manifest:si,read:()=>null},Qc=(e,t)=>Object.hasOwn(e,t),Qe=(e,t)=>Qc(e,t)?e[t]:void 0;function Xc(){if(process.env.POE2GC_ART)return process.env.POE2GC_ART;let e=rn(yt(self.location.href));for(let t=0;t<4;t++){let n=Ae(e,"assets","art");if(mt(Ae(n,"manifest.json")))return n;e=ht(e,"..")}return null}function xr(e){return e?.format!==1?null:{...si,...e}}function Zc(e=Xc()){if(!e)return it;let t;try{t=xr(JSON.parse(Le(Ae(e,"manifest.json"),"utf8")))}catch{return it}if(!t)return it;let n=ht(e);return{manifest:t,read(o){let s=ht(n,o);if(!s.startsWith(n)||!/\.(webp|png)$/i.test(s))return null;try{return Le(s)}catch{return null}}}}var oi;function ii(){return oi??=Zc(),oi}x();x();x();var ai=String.raw`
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
`;x();var li=String.raw`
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
`;x();var yn=new Set(["Aberrant Sledge","Aegis Quarterstaff","Alloy Crossbow","Alpha Talisman","Ancient Greatblade","Anima Quarterstaff","Anvil Maul","Arced Longsword","Arched Greataxe","Arcing Quarterstaff","Ashbark Talisman","Ashen Staff","Barbarous Quarterstaff","Barrier Quarterstaff","Blackfire Crossbow","Blacksmith Maul","Bladed Quarterstaff","Bladed Trap","Bleak Crossbow","Blessed Claymore","Bolting Quarterstaff","Bombard Crossbow","Broad Greatsword","Cannonade Crossbow","Ceremonial Halberd","Changeling Talisman","Chiming Staff","Cinderbark Talisman","Clamping Trap","Clay Trap","Coiled Trap","Condemned Talisman","Construct Crossbow","Corroded Longsword","Crackling Quarterstaff","Crescent Quarterstaff","Cruel Talisman","Crumbling Maul","Cultist Greathammer","Cumbrous Crossbow","Dark Staff","Dart Trap","Dedalian Crossbow","Desolate Crossbow","Disintegrating Maul","Dreaming Quarterstaff","Dyad Crossbow","Elegant Crossbow","Elegant Glaive","Ember Greataxe","Energy Blade Two Handed","Engraved Crossbow","Esoteric Crossbow","Executioner Greataxe","Familial Talisman","Fanatic Greathammer","Fang Talisman","Felled Greatclub","Fishing Rod","Flanged Greatblade","Flexed Crossbow","Forge Maul","Frenzied Talisman","Fungal Talisman","Fury Talisman","Gelid Staff","Gemini Crossbow","Giant Maul","Gothic Quarterstaff","Graceful Quarterstaff","Greatmace","Guardian Quarterstaff","Heavy Greathammer","Hefty Quarterstaff","Howling Talisman","Icicle Staff","Incense Trap","Intricate Trap","Iron Greatsword","Ironwood Greathammer","Jade Talisman","Jagged Greataxe","Keen Greatsword","Keyblade","Lead Trap","Leaden Greathammer","Light Halberd","Long Quarterstaff","Lumbering Talisman","Lunar Quarterstaff","Maji Talisman","Makeshift Crossbow","Massive Greathammer","Medallion Trap","Monument Greataxe","Nettle Talisman","Oak Greathammer","Obsidian Greatsword","Painted Crossbow","Paralysing Staff","Perching Staff","Permafrost Staff","Piercing Crossbow","Pointed Maul","Precise Greathammer","Primal Talisman","Pyrophyte Staff","Rabid Talisman","Ravenous Staff","Razor Quarterstaff","Reaching Quarterstaff","Reaping Staff","Reaver Glaive","Refined Trap","Reflecting Staff","Regalia Longsword","Rending Halberd","Rending Staff","Rippled Greatsword","Roaring Staff","Roaring Talisman","Robust Crossbow","Ruination Maul","Runeforged Bombard Crossbow","Runeforged Changeling Talisman","Runeforged Crumbling Maul","Runeforged Cultist Greathammer","Runeforged Dyad Crossbow","Runeforged Familial Talisman","Runeforged Felled Greatclub","Runeforged Forge Maul","Runeforged Leaden Greathammer","Runeforged Makeshift Crossbow","Runeforged Nettle Talisman","Runeforged Oak Greathammer","Runeforged Pointed Maul","Runeforged Studded Greatclub","Runeforged Sturdy Crossbow","Runeforged Temple Maul","Runeforged Tense Crossbow","Runeforged Vicious Talisman","Runemastered Aberrant Sledge","Runemastered Dyad Crossbow","Runemastered Familial Talisman","Runemastered Felled Greatclub","Runemastered Nettle Talisman","Runemastered Oak Greathammer","Runemastered Studded Greatclub","Runemastered Tense Crossbow","Runemastered Warding Quarterstaff","Sacred Maul","Sanctified Staff","Savage Greataxe","Shrapnel Trap","Siege Crossbow","Sinister Quarterstaff","Skullcrusher Quarterstaff","Slicing Quarterstaff","Smooth Quarterstaff","Snakewood Greathammer","Solemn Maul","Spike Trap","Spiny Talisman","Splitting Greataxe","Spriggan Staff","Steelpoint Quarterstaff","Stone Greatsword","Stout Crossbow","Striking Quarterstaff","Studded Greatclub","Sturdy Crossbow","Taut Crossbow","Tawhoan Greatclub","Temple Maul","Tense Crossbow","Thunder Talisman","Totemic Greatclub","Trarthan Cannon","Twin Crossbow","Ultra Greatsword","Urn Trap","Varnished Crossbow","Vicious Talisman","Vile Greataxe","Voltaic Staff","Voltfang Talisman","Warding Quarterstaff","Waxing Quarterstaff","Wildwood Talisman","Wingbeat Talisman","Wrapped Quarterstaff","Wyrm Quarterstaff","Zealot Greathammer"]);var di=e=>`${e.rarity}|${e.name}|${e.base}`,eu=["amulet","belt","body_armour","boots","bow","gloves","helmet","quiver","ring_left","ring_right","shield","weapon","weapon_2"],tu=["unique","rare","magic","white","gem"],nu=["normal","notable","keystone","socket"],ru="<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .55 0 0 0 0 .47 0 0 0 0 .36 0 0 0 .075 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",ci=e=>Buffer.from(e).toString("base64");function ui(e){let t=(i,l)=>String.fromCharCode(...e.subarray(i,i+l)),n=i=>(e[i]??0)|(e[i+1]??0)<<8,o=i=>n(i)|(e[i+2]??0)<<16;if(e.length>=24&&t(1,3)==="PNG"&&t(12,4)==="IHDR"){let i=new DataView(e.buffer,e.byteOffset,e.byteLength);return[i.getUint32(16),i.getUint32(20)]}if(e.length<30||t(0,4)!=="RIFF"||t(8,4)!=="WEBP")return null;let s=t(12,4);if(s==="VP8X")return[o(24)+1,o(27)+1];if(s==="VP8 ")return[n(26)&16383,n(28)&16383];if(s==="VP8L"&&e[20]===47){let i=(e[21]??0)|(e[22]??0)<<8|(e[23]??0)<<16|(e[24]??0)<<24;return[(i&16383)+1,(i>>>14&16383)+1]}return null}var bn=e=>e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");function pi(e){return e.replace(/\s+\(near [^()]+\)$/,"")}function fi(e,t){let n=e.split(`
`),o=n.indexOf(`## ${t}`);if(o<0)return[];let s=n.findIndex((i,l)=>l>o&&i.startsWith("## "));return n.slice(o+1,s<0?void 0:s)}var gi=e=>e.filter(t=>t.startsWith("|")&&!/^\|[\s:|-]+\|?$/.test(t)).map(t=>t.split("|")[1]?.replace(/[*`]/g,"").trim()??""),ou=new Set(["item","jewel","anoint","tree","ascendancy","attribute","config"]);function su(e,t,n){let{bases:o}=e.manifest;return t.base&&Qe(o,t.base)?t.base:Qe(o,t.name)?t.name:n().find(s=>new RegExp(`(?:^|\\s)${bn(s)}(?:\\s|$)`).test(t.name))??null}var mi=null;function iu(e){return yn.has(e.base)||yn.has(e.name)?!0:e.base?!1:(mi??=[...yn].sort((t,n)=>n.length-t.length),mi.some(t=>new RegExp(`(?:^|\\s)${bn(t)}(?:\\s|$)`).test(e.name)))}function hi(e,t){let n=t.manifest,o=[],s=new Map,i=(C,$)=>`url(data:${C.endsWith(".png")?"image/png":"image/webp"};base64,${ci($)})`,l=C=>{let $=t.read(C);return $?i(C,$):null},c=(C,$)=>{if(!$)return null;let U=s.get($);if(U)return U;let z=t.read($);if(!z)return null;let G=`${C}-${s.size}`;s.set($,G),o.push(`.${G}{background-image:${i($,z)}}`);let Z=ui(z);return Z&&o.push(`.${G}{--nw:${Z[0]}px;--nh:${Z[1]}px}`),G},p=C=>{let $=Qe(n.frames,C);return $?l($):null},f=C=>{let $=Qe(n.frames,C),U=$?t.read($):null;return U?ui(U)?.[0]??null:null},h=[`--noise:url(data:image/svg+xml;base64,${ci(Buffer.from(ru))})`],y={};for(let C of tu){let $=p(`sep-${C}`);$&&h.push(`--sep-${C}:${$}`);let U=["left","right","middle"].map(z=>p(`hf-${C}-${z}`));U.every(Boolean)&&(y[C]=1,C==="white"&&(y.normal=1),o.push(`.hf-${C}${C==="white"?",.hf-normal,.hf-none":""}{background-image:${U.join(",")}}`))}for(let C of nu){let $=["left","right","middle"].map(G=>p(`hf-pas-${C}-${G}`));$.every(Boolean)&&o.push(`.hf-pas-${C}{background-image:${$.join(",")}}`);let U=p(`pf-${C}`);U&&h.push(`--pf-${C}:${U}`);let z=f(`pf-${C}`);U&&z&&h.push(`--pf-${C}-w:${z}px`)}let w={};for(let C of eu){let $=p(`slot-${C}`);$&&(w[C]=`sl-${C}`,o.push(`.sl-${C}{--m:${$}}`))}let k=p("gem-bg");k&&h.push(`--gem-bg:${k}`);let A=f("gem-bg");k&&A&&h.push(`--gem-bg-w:${A}px`),o.unshift(`:root{${h.join(";")}}`);let P=[e.mainSkill.guide,e.mainSkill.user,...gi(fi(e.md,"Spirit"))];for(let C of e.rows){let $=C.category.toLowerCase();ou.has($)||$.startsWith("weapon-set-node")||P.push(JSON.stringify(C))}let D=P.join(`
`),O={};for(let[C,$]of Object.entries(n.gems))D.includes(C)&&new RegExp(`(?<![\\w'])${bn(C)}(?![\\w'])`).test(D)&&(O[C]={a:$[0],s:$[1]===1,c:c("gi",$[2])});for(let C of Object.keys(O))Object.keys(O).some(U=>U!==C&&U.includes(C))&&!new RegExp(`(?<![\\w'])${bn(C)}(?![\\w' ]|\\s+I)`).test(D)&&delete O[C];let K=null,M=()=>(K??=Object.keys(n.bases).sort((C,$)=>$.length-C.length),K),j={},E={};for(let C of e.rows)for(let $ of[C.items?.guide??[],C.items?.user??[]])for(let U of $){let z=U.item;if(!z)continue;let G=di(z);if(Object.hasOwn(j,G)||Object.hasOwn(E,G))continue;iu(z)&&(E[G]=2);let Z=su(t,z,M),te=Z?Qe(n.bases,Z):void 0,ge=z.rarity==="UNIQUE"?Qe(n.uniques,z.name):void 0,ye=c("ii",ge??te?.[2]);ye&&(j[G]=ye)}let oe={};e.rows.forEach((C,$)=>{for(let U of["guide","user"]){let z=C.items?.[U]??[];z.forEach((G,Z)=>{if(G.item||!/weapon 2/i.test(G.slot))return;let te=/swap/i.test(G.slot),ge=z.find(ye=>ye.item&&/weapon 1/i.test(ye.slot)&&/swap/i.test(ye.slot)===te);ge?.item&&E[di(ge.item)]===2&&(oe[`${$}|${U}|${Z}`]=1)})}});let le=e.rows.map(C=>[/^node:(\d+)$/.exec(C.key)?.[1],pi(C.name)]).filter(C=>!!C[0]),de=(C,$)=>Qe(n.passives,C)?.find(U=>U[3].split(" ").includes($)),he=C=>le.filter(([$,U])=>de($,C)?.[0]===U).length,se=[...n.trees].sort((C,$)=>he($)-he(C)||($===e.treeVersion?1:0)-(C===e.treeVersion?1:0)),xe={},R=C=>{if(Object.hasOwn(xe,C))return;let $=se.find(z=>de(C,z)),U=$&&de(C,$);U&&(xe[C]={c:c("pn",U[2]),k:U[1],n:U[0]})},Q=null,ae=C=>{if(!Q){Q=new Map;let $=z=>(z[1]==="notable"||z[1]==="keystone"?2:0)+se.length-Math.min(...z[3].split(" ").map(G=>se.indexOf(G))),U=new Map;for(let[z,G]of Object.entries(n.passives))for(let Z of G){let te=$(Z);(U.get(Z[0])??-1)<te&&(U.set(Z[0],te),Q.set(Z[0],z))}}return Q.get(C)},Me=new Set(gi(fi(e.md,"Tree")));for(let C of e.rows){let $=/^node:(\d+)$/.exec(C.key);$?.[1]&&R($[1]);for(let U of[...C.detail.guide??[],...C.detail.user??[]])Me.add(U.replace(/\s*\(\d+ nodes?\)\s*$/,"").trim())}let We={};for(let C of Me){let $=ae(pi(C));$&&(R($),Object.hasOwn(xe,$)&&(We[C]=$))}let ve=Object.values(xe).find(C=>C.k==="notable"&&C.c)?.c??null,ce=JSON.stringify({gems:O,items:j,hands:E,no2h:oe,tree:xe,treeNames:We,foldTree:ve,slots:w,frames:y}).replace(/</g,"\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");return`<style>${li}
${o.join(`
`)}</style>
<script type="application/json" id="poe2gc-icons">${ce}<\/script>
<script>${ai}<\/script>
`}x();var yi=String.raw`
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
`;x();var bi=String.raw`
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
`;x();var Si=["Unique ID:","Charm Slots:","League:","Crafted:","Prefix:","Suffix:","Variant:","Selected Variant:","ArmourBasePercentile:","EvasionBasePercentile:","EnergyShieldBasePercentile:","WardBasePercentile:"],ki=["Item Level:","Quality:","Sockets:","LevelReq:","Armour:","Evasion:","Energy Shield:","Ward:","Spirit:","Radius:","Limited to:","Charm:","Uses:"],au=["rune","enchant","fractured","desecrated","crafted","mutated"];function Rr(e){let t=[];for(let o of e.matchAll(/\{([^}]+)\}/g)){let s=(o[1]??"").toLowerCase();au.includes(s)&&t.push(s)}let n=e.replace(/\{[^}]+\}/g,"").replace(/\s+/g," ").trim();return{text:n,norm:n.toLowerCase(),badges:t}}function vi(e){return e.startsWith("Implicits:")||e.startsWith("Rune:")||Si.some(t=>e.startsWith(t))||ki.some(t=>e.startsWith(t))}function Cr(e){if(!e?.text)return null;let t=e.text.split(/\r?\n/).map(h=>h.trim()).filter(h=>h.length>0);if(t.length===0)return null;let n=0,o=(e.rarity||"NORMAL").toUpperCase();t[0]?.startsWith("Rarity:")&&(o=t[0].slice(7).trim().toUpperCase(),n++);let s=e.name||"\u2014",i="",l=h=>t[h]??"";n<t.length&&!vi(l(n))&&(s=l(n++)),(o==="RARE"||o==="UNIQUE")&&n<t.length&&!vi(l(n))&&(i=l(n++));let c={rarity:o,name:s,base:i,meta:[],runes:[],implicits:[],explicits:[],corrupted:!1},p=0,f=!1;for(;n<t.length;n++){let h=l(n);h==="Corrupted"?c.corrupted=!0:f?c.implicits.length<p?c.implicits.push(Rr(h)):c.explicits.push(Rr(h)):h.startsWith("Implicits:")?(p=Number.parseInt(h.slice(10).trim(),10)||0,f=!0):h.startsWith("Rune:")?c.runes.push(h.slice(5).trim()):ki.some(y=>h.startsWith(y))?c.meta.push(h):Si.some(y=>h.startsWith(y))||c.explicits.push(Rr(h))}return c}function lu(e){let t=e.replace(/^your /,"").replace(/ Swap$/,"").trim();return/^Jewel socket\b/.test(t)?"Jewel":/^Ring\b/.test(t)?"Ring":/^Charm\b/.test(t)?"Charm":/^Flask\b/.test(t)?"Flask":["Body Armour","Gloves","Boots","Helmet","Belt","Amulet"].includes(t)?t:null}var du=[["Armour","Armour",/\bArmour\b/i],["Evasion","Evasion Rating",/\bEvasion\b/i],["Energy Shield","Energy Shield",/\bEnergy Shield\b/i],["Ward","Ward",/\bWard\b/i]],cu=["Spirit","Charm","Uses","Radius","Limited to"],wi=e=>{let t=e.indexOf(":");return[e.slice(0,t).trim(),e.slice(t+1).trim()]};function uu(e,t){let n=Number.parseFloat(e.get("Quality")??""),o=[];n>0&&o.push(["Quality",`+${n}%`,1]);let s=i=>t.some(l=>i.test(l.text)&&/(increased|^\+\d+ to)/i.test(l.text));for(let[i,l,c]of du){let p=e.get(i);p!==void 0&&o.push([l,p,n>0||s(c)?1:0])}for(let i of cu){let l=e.get(i);l!==void 0&&o.push([i,l,0])}return o}function xi(e,t,n){let o=new Map(t.meta.map(wi)),s=new Map((n?.meta??[]).map(wi)),i=k=>{let A=o.get(k),P=s.get(k);return A!==void 0&&P!==void 0&&P!==A?A:void 0},l=[...t.implicits,...t.explicits],c=uu(o,l),p=i("Item Level");p!==void 0&&c.push(["Item Level",p,0]);let f=Number.parseInt(i("LevelReq")??"",10),h=(o.get("Sockets")??"").split(/[\s-]+/).filter(Boolean),y=k=>k.badges.includes("rune"),w=l.filter(y);if(w.length===0&&t.runes.length>0){let k=`Runes: ${t.runes.join(", ")}`;w.push({text:k,norm:k.toLowerCase(),badges:["rune"]})}return{rarity:t.rarity,name:t.name,base:t.base,cls:lu(e),props:c,req:f>0?`Level ${f}`:null,sockets:h.length,runeMods:w,implicits:t.implicits.filter(k=>!y(k)),explicits:t.explicits.filter(k=>!y(k)),corrupted:t.corrupted}}x();x();x();function Ar(e){if(e?.topWarning)return`The guide and your build use different hits of ${e.gem} (stat set: guide "${e.guide.label}", yours "${e.user.label}"), so the DPS numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.`}x();function Ri(e,t){let n=[];return t.gems.length>0&&n.push(`${e} ${t.gems.length===1?"gem":"gems"} ${t.gems.join(", ")}`),t.items.length>0&&n.push(`${e} ${t.items.length===1?"item":"items"} ${t.items.join(", ")}`),n}function _r(e,t=un()){if(!e)return;let n=[...Ri("guide",e.guide),...Ri("your",e.user)];if(n.length!==0)return`Path of Building 2 (pin ${t}) does not recognise: ${n.join("; ")}. Numbers involving them are missing or wrong; the build may be from a newer game version.`}function pu(e,t){return e<t?-1:e>t?1:0}function Ci(e,t){let n=Math.max(Math.abs(e.dpsPercent),Math.abs(e.ehpPercent));return Math.max(Math.abs(t.dpsPercent),Math.abs(t.ehpPercent))-n||pu(e.key,t.key)}var Ai="Your weapon sets are numbered the other way round from the guide's.";x();x();function Gt(e,t){if(e.target!==null){let o=t?.[String(e.target)]?.trim();if(o)return o}if(e.name.trim()!=="")return e.name;let n=new Set;for(let o of e.nodes)n.add(t?.[String(o)]?.trim()||`node ${o}`);return[...n].join(", ")}function _i(e,t){let n=/^node:(\d+)$/.exec(e);return n?.[1]!==void 0&&t?.[n[1]]?.trim()||e}function Ot(e){return e===1?"weapon set 1":e===2?"weapon set 2":"main tree"}function Wt(e,t){return t?.[String(e.nodeId)]?.trim()||e.name||`node ${e.nodeId}`}var Pi=4,fu=8;function Xe(e){return[...new Set(e.filter(t=>t.length>0))]}function Pr(e){return e.replace(/Player$/,"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/\s+/g," ").trim()}function Ei(e){return e.endsWith(" Swap")?2:1}function Mi(e){return e?[e.name]:[]}function $i(e){let t=e.split(`
`).map(i=>i.trim()).filter(i=>i.length>0),n=t.findIndex(i=>/^Implicits:\s*\d+$/.test(i)),o=n===-1?0:Number(t[n].replace(/\D/g,""));return(n===-1?t.slice(3):t.slice(n+1)).map((i,l)=>({line:i.replace(/^(\{[^}]*\})+/,"").trim(),implicit:l<o})).filter(i=>i.line.length>0&&i.line!=="Corrupted"&&i.line!=="Mirrored")}function gu(e,t){let n=[];for(let o=0;o<Math.max(e.length,t.length);o++)o<e.length&&n.push(e[o]),o<t.length&&n.push(t[o]);return n}var Ii=e=>e!=null&&/^Rarity:\s*UNIQUE\s*$/m.test(e.text);function mu(e,t){let n=e?$i(e.text):[],o=t?$i(t.text):[],s=new Set(n.map(p=>p.line)),i=new Set(o.map(p=>p.line)),l=(p,f,h,y)=>p.filter(w=>w.implicit===h&&!f.has(w.line)).map(w=>`${y}${w.line}`),c=p=>gu(l(n,i,p,"Guide has: "),l(o,s,p,"You have: "));return{explicit:c(!1),implicit:c(!0)}}function hu(e,t){let n=0,o=0;return e.filter(s=>s.startsWith("Guide has: ")?++n<=t:++o<=t)}function Ti(e){return e===null?["not set"]:typeof e=="boolean"?[e?"on":"off"]:[String(e)]}function Fi(e){return e===1?"weapon set 1":e===2?"weapon set 2":"main tree"}function Bi(e){return e.set1&&e.set2?"both weapon sets":e.set1?"weapon set 1":e.set2?"weapon set 2":"no weapon set"}function Di(e,t,n){let o=mu(t,n);return{label:e,guide:Mi(t),user:Mi(n),mods:[...o.explicit,...o.implicit],groups:{...o,unique:Ii(t)&&Ii(n)}}}function Ni(e){return e?e.gems.filter(t=>t.enabled).map(t=>t.name):[]}function yu(e,t){let n={guide:[],user:[],mods:[]};switch(e.kind){case"item":return Di(e.slot,e.guide,e.user);case"jewel":return Di(`Jewel (socket ${e.nodeId})`,e.guide,e.user);case"anoint":return{label:`Anoint on ${e.slot}`,guide:[e.notable],user:[],mods:[]};case"skill-group":return{label:`Skill group: ${e.name||(e.key?Pr(e.key):"unnamed")}`,guide:Ni(e.guide),user:Ni(e.user),mods:[]};case"support":{let o=e.groupKey?Pr(e.groupKey):"a skill group",s=e.measuredBy==="loop"&&e.note?/^swap (.+) for (.+)$/.exec(e.note):null,i=e.guide?[e.guide.name]:s?[s[2]]:e.op==="add"?[e.name]:[],l=e.user?[e.user.name]:s?[s[1]]:e.op==="remove"?[e.name]:[];return{label:`Support gems in ${o}`,guide:i,user:l,mods:[]}}case"gem-level":{let o=s=>`${e.name} level ${s.effectiveLevel}${s.corruptLevel?` (${s.level} ${s.corruptLevel>0?"+":"-"}${Math.abs(s.corruptLevel)} corruption)`:""}, quality ${s.quality}`;return{label:`Gem level: ${e.name}`,guide:[o(e.guide)],user:[o(e.user)],mods:[]}}case"tree":{let o=t.tree?.nodeNames??{},s=Gt({...e,nodes:e.name?e.nodes:e.nodes.slice(0,3)},o),i=e.nodes.length>1?`${s} (${e.nodes.length} nodes)`:s;return{label:`Passives: ${s}`,guide:e.op==="add"?[i]:[],user:e.op==="remove"?[i]:[],mods:[]}}case"ascendancy":return{label:`Ascendancy: ${e.name}`,guide:e.op==="add"?[e.name]:[],user:e.op==="remove"?[e.name]:[],mods:[]};case"attribute":return{label:`Attribute choice: ${e.name}`,guide:e.guide?[e.guide]:[],user:e.user?[e.user]:[],mods:[]};case"config":{let o=t.config.find(i=>i.key===e.key);return{label:`Config: ${o&&o.label.trim()&&o.label.trim()!==e.key?o.label.trim():Pr(e.key)}`,guide:Ti(e.guide),user:Ti(e.user),mods:[]}}case"custom-mods":return{label:"Custom mods",guide:e.guide.map(o=>o.title),user:e.user.map(o=>o.title),mods:[]};case"weapon-set-node":return{label:`Weapon-set allocation: ${Wt(e,t.tree?.nodeNames)}`,guide:[Fi(e.guide)],user:[Fi(e.user)],mods:[]};case"weapon-set-group":return{label:`Weapon-set skill group: ${e.name||e.key||"unnamed"}`,guide:[Bi(e.guide)],user:[Bi(e.user)],mods:[]};default:return{label:"",...n}}}function bu(e){let t=e.filter(l=>l.kind==="item"),n=Xe(t.map(l=>l.slot)),o=Xe(t.filter(l=>l.userSlot!==void 0).map(l=>`your set ${Ei(l.userSlot)} = guide's set ${Ei(l.slot)}`)),s=n.every(l=>l.startsWith("Weapon ")),i=n.length>1&&s?"Weapons":n.join(" + ");return o.length>0?`${i} (${o.join(", ")})`:i}function vu(e){let t=Xe(e.flatMap(n=>n.kind==="jewel"?[String(n.nodeId)]:[]));return`${t.length===1?"Jewel":"Jewels"} (${t.length===1?"socket":"sockets"} ${t.join(", ")})`}function wu(e,t){let n=e.indexOf(":"),o=e.slice(0,n),s=e.slice(n+1);return o==="slot"?s:o==="node"?`Passive: ${t}`:o==="jewel"?`Jewel (socket ${s})`:t}function Su(e){let t=e.filter(n=>n.mods.length>0);if(t.length>0&&t.every(n=>n.groups?.unique===!0)){let n=hu(t.flatMap(s=>s.groups?.explicit??[]),fu),o=t.flatMap(s=>s.groups?.implicit??[]);return[...n,...o.slice(0,Math.max(0,Pi-n.length))]}return e.flatMap(n=>n.mods).slice(0,Pi)}function vn(e,t,n,o){let s=n??[];if(e.source==="compare"){let y=t.units.filter(k=>(k.measuredBy==="compare"||k.measuredBy==="loop"?k.rowKeys??[]:[]).includes(e.key)),w=y.filter(k=>k.measuredBy==="compare");if(s=w.length>0?w:y,s.length===0&&e.key.startsWith("slot:")){let k=e.key.slice(5);s=t.units.filter(A=>A.kind==="item"&&A.slot===k)}}s=s.filter(y=>y.kind!==void 0);let i=s.map(y=>yu(y,t)),l=[];s.some(y=>y.kind==="item")&&l.push(bu(s)),s.some(y=>y.kind==="jewel")&&l.push(vu(s));for(let y=0;y<s.length;y++){let w=s[y].kind;w!=="item"&&w!=="jewel"&&l.push(i[y].label)}let c=Xe(l).join("; ");c.length===0&&(c=wu(e.key,o?.name??e.name)),c=c.replaceAll("`","'");let p=Su(i),f=Xe(i.flatMap(y=>y.guide)),h=Xe(i.flatMap(y=>y.user));if(s.length>0&&f.length===0&&h.length===0){for(let y of s){let w="name"in y&&typeof y.name=="string"?y.name:"";w&&("op"in y&&y.op==="remove"?h.push(w):f.push(w))}f=Xe(f),h=Xe(h)}return{label:c,guide:f,user:h,...p.length>0?{mods:p}:{}}}var ku="This product isn't affiliated with or endorsed by Grinding Gear Games in any way.",Yi=["Life, mana and energy shield leech are not measured.","Regeneration (life, mana and energy shield regen) is not measured.","Movement speed is not measured.","Skills, Spirit effects or situational mechanics that the pinned Path of Building 2 engine does not model, or evaluates as 0, are not reflected in the numbers."],Li=3,xu=["illegal","ambiguous","ambiguous-replacement"];function xn(e){if(e.quest==="guide-unset")return"quest-unset";if(e.key.startsWith("config:")&&e.quest!=="guide-sets")return"check-config";if(e.flags.some(s=>xu.includes(s)))return"unclear";let t=Math.abs(e.dpsPercent),n=Math.abs(e.ehpPercent);return t===n?"unclear":(t>n?e.dpsPercent:e.ehpPercent)>0?"adopt":"keep-yours"}function Mr(e){let t=[],n=[],o=[];for(let s of e){let i=xn(s);i==="adopt"&&t.length<Li?t.push(s):i==="keep-yours"&&n.length<Li?n.push(s):i==="check-config"&&o.push(s)}return{top:t,keepYours:n,configChecks:o}}function Ji(e,t,n){let o=$r(e),s=Zi(e),i=ra(e,o),l=Mr(i);return{notice:ku,tool:Cs(),limits:[...Yi],version:t,compare:e,...o!==void 0?{spirit:o}:{},...s!==void 0?{tree:s}:{},topDifferences:l.top,keepYours:l.keepYours,configChecks:l.configChecks,rankedDifferences:i,...n!==void 0?{llmNotes:n}:{}}}function re(e){return`${e>=0?"+":""}${e.toFixed(1)} %`}function J(e){return Number.isFinite(e)?Math.round(e).toString().replace(/\B(?=(\d{3})+(?!\d))/g,","):String(e)}function ie(e){return e.replace(/\r?\n[\t ]*/g," ").replace(/\t/g," ").replace(/\|/g,"\\|")}function Sn(e){return e===null?"unset":`\`${String(e)}\``}function Ui(e,t){return t==="none"?"n/a":J(e[t])}function Gi(e,t){if(t==="FullDPS")return"";let n=e.minion;if(!n)return"";let o=t==="none"?"n/a":J(t==="TotalDPS"?n.TotalDPS:n.CombinedDPS);return`; ${n.name?`minion ${n.name}`:"minion"}: ${o}`}function Ru(e){let t=[["Guide config",e.guideConfig],["Realistic",e.realistic],["PoB default",e.pobDefault]],n=["### Profiles","","| Profile | Guide CombinedDPS | Guide TotalEHP | User CombinedDPS | User TotalEHP |","| --- | ---: | ---: | ---: | ---: |"];for(let[o,s]of t)n.push(`| ${o} | ${J(s.guide.CombinedDPS)} | ${J(s.guide.TotalEHP)} | ${J(s.user.CombinedDPS)} | ${J(s.user.TotalEHP)} |`);return n}function Oi(e){let t=e.verdict??xn(e),n=Math.abs(e.dpsPercent)>Math.abs(e.ehpPercent),o=n?e.ehpPercent:e.dpsPercent,s=n?"EHP":"DPS",i=Number(o.toFixed(1));return t==="check-config"?"   - Verdict: a PoB config setting, not a build difference: check your PoB config":t==="adopt"?i<0?`   - Verdict: adopt the guide's version (trade-off: costs ${s} ${re(o)})`:"   - Verdict: adopt the guide's version":t==="keep-yours"?i>0?`   - Verdict: yours is better, keep it (the guide's would gain ${s} ${re(o)})`:"   - Verdict: yours is better, keep it":"   - Verdict: unclear"}function Qi(e,t){let n=t.detail;if(!n)return[`${e}. ${t.name}`,`   - On your build: DPS ${re(t.dpsPercent)}, EHP ${re(t.ehpPercent)}`,Oi(t),...t.flags.length>0?[`   - Flags: ${t.flags.join(", ")}`]:[]];let o=s=>s.length>0?s.join(", "):"(none)";return[`${e}. ${n.label}`,`   - Guide: ${o(n.guide)}`,`   - You: ${o(n.user)}`,`   - On your build: DPS ${re(t.dpsPercent)}, EHP ${re(t.ehpPercent)}`,Oi(t),...(n.mods??[]).map(s=>`   - Mod: ${s}`),...t.flags.length>0?[`   - Flags: ${t.flags.join(", ")}`]:[]]}function Cu(e,t,n,o=0){let s=t.top,i=e.basis.rowsConfig==="realistic"?" (loaded config)":"",l=["## Summary","",`- **DPS stat:** \`${e.dpsStat}\`${e.dpsComparable?"":" (not comparable)"}`,`- **Guide main skill:** ${e.mainSkill.guide.gem||"(none)"} (group ${e.mainSkill.guide.group}, ${e.dpsStat}: ${Ui(e.mainSkill.guide,e.dpsStat)}${Gi(e.mainSkill.guide,e.dpsStat)})${i}`,`- **User main skill:** ${e.mainSkill.user.gem||"(none)"} (group ${e.mainSkill.user.group}, ${e.dpsStat}: ${Ui(e.mainSkill.user,e.dpsStat)}${Gi(e.mainSkill.user,e.dpsStat)})${i}`];if(e.profiles&&l.push("",...Ru(e.profiles)),l.push("","### Top differences",""),s.length===0)l.push(n===0?"No nonzero differences.":"No difference where the guide's version improves your build.");else{l.push("Numbers: the guide's version applied to your build, under the preset above.","");for(let c=0;c<s.length;c++)l.push(...Qi(c+1,s[c]))}return l.push(...Au(t)),o>0&&l.push("",`Quest rewards: the guide doesn't specify them, so your ${o} ${o===1?"choice is":"choices are"} not compared.`),l}function Au(e){let t=[],n=[["### Yours is better (keep it)",e.keepYours],["### Check your PoB config",e.configChecks]];for(let[o,s]of n)if(s.length!==0){t.push("",o,"");for(let i=0;i<s.length;i++)t.push(...Qi(i+1,s[i]))}return t}function _u(e){let t=e.label.trim();if(t.length>0&&t!==e.key)return ie(t);let n=Sr(e.key);return n?ie(n):""}function Pu(e){if(e.length===0)return["No config differences."];let t=["| Option | Key | Guide | User |","| --- | --- | --- | --- |"];for(let n of e)t.push(`| ${_u(n)} | \`${ie(n.key)}\` | ${ie(Sn(n.guide))} | ${ie(Sn(n.user))} |`);return t}function Eu(e,t){let n=["### Realistic config rules",""];if(e.length===0&&t.length===0)return n.push("No realistic config rule rows."),n;n.push("| Build | Key | Status | Source |","| --- | --- | --- | --- |");for(let o of e)n.push(`| guide | \`${o.key}\` | ${o.status} | ${ie(o.source)} |`);for(let o of t)n.push(`| user | \`${o.key}\` | ${o.status} | ${ie(o.source)} |`);return n}function Mu(e){let t=e.config.filter(o=>!o.same),n=["## Config","",...Pu(t)];return e.realisticConfig&&n.push("",...Eu(e.realisticConfig.guide.rows,e.realisticConfig.user.rows)),e.stageReview&&n.push("",...$u(e.stageReview)),e.statSetReview&&n.push("",...Iu(e.statSetReview)),n}function Wi(e){return e===null?"not saved (PoB uses 1)":String(e)}function $u(e){let t=e.dpsStat==="none"?"\u2014":`${e.dpsStat} ${re(e.dpsPercent)} at stage ${e.measuredStage}`;return["### Saved skill stages","","| Key | Status | Gem | Guide saved stage | Your saved stage | Your build at the guide's stage |","| --- | --- | --- | --- | --- | --- |",`| \`${e.key}\` | review | ${ie(e.gem)} | ${Wi(e.guide.saved)} | ${Wi(e.user.saved)} | ${t} |`]}function Ki(e){let t=ie(e.label);return e.saved===null?`${t}, not saved (PoB uses 1)`:t}function Iu(e){let n=e.dpsPercent===0&&e.dps!==0?`0 \u2192 ${J(e.dps)}`:re(e.dpsPercent),o=e.dpsStat==="none"?"\u2014":`${e.dpsStat} ${n} with ${ie(e.guide.label)}`;return["### Saved stat sets","","| Key | Status | Gem | Guide stat set | Your stat set | Your build with the guide's stat set |","| --- | --- | --- | --- | --- | --- |",`| \`${e.key}\` | review | ${ie(e.gem)} | ${Ki(e.guide)} | ${Ki(e.user)} | ${o} |`]}function Xi(e,t){return e<t?-1:e>t?1:0}function zi(e){let t=new Map;for(let n of e){let o=t.get(n.name);o?o.push(n):t.set(n.name,[n])}return t}function Tu(e,t,n){let o=new Set(n.map(s=>`group:${s.group}`));for(let s of e.units)if(s.kind==="skill-group"&&s.op==="add"&&s.name===t&&s.measuredBy==="compare")for(let i of s.rowKeys)o.add(i);return o}function Fu(e,t,n){let o=Tu(e,t,n);return e.rows.some(s=>!s.zero&&(s.dpsPercent!==0||s.ehpPercent!==0)&&(o.has(s.key)||s.key.startsWith("group:")&&s.name===t))}function Bu(e,t,n,o){let s=n.length>0?n.reduce((f,h)=>f+h.reserved,0):null,i=o.length>0?o.reduce((f,h)=>f+h.reserved,0):null,l=n.length>0,c=o.length>0,p=l&&c?"both":l?"guide":"user";if(p==="guide"){let f=!Fu(e,t,n);return{skill:t,guideReserved:s,userReserved:i,guideGroups:n,userGroups:o,side:p,note:f?"guide only; PoB measures 0 % for it: check the guide":"guide only",...f?{zeroCompareAdd:!0}:{}}}return{skill:t,guideReserved:s,userReserved:i,guideGroups:n,userGroups:o,side:p,note:p==="user"?"user only":""}}function $r(e){if(!e.spirit)return;let{guide:t,user:n}=e.spirit,o=zi(t.groups),s=zi(n.groups),l=[...new Set([...o.keys(),...s.keys()])].sort(Xi).map(p=>Bu(e,p,o.get(p)??[],s.get(p)??[])),c=[];if(t.unreserved<0){let p=t.reserved-t.total;c.push(`Guide reserves ${J(t.reserved)} Spirit of ${J(t.total)} in PoB (${J(p)} over); some of these skills may be off in game.`)}if(n.unreserved<0){let p=n.reserved-n.total;c.push(`User reserves ${J(n.reserved)} Spirit of ${J(n.total)} in PoB (${J(p)} over); some of these skills may be off in game.`)}return{guide:t,user:n,rows:l,warnings:c}}function ji(e,t){if(e===null||t.length===0)return"\u2014";if(t.length===1){let o=t[0];return o.reservedPercent&&o.reservedPercent>0?`${J(e)} (${o.reservedPercent}%)`:J(e)}let n=t.map(o=>o.reservedPercent&&o.reservedPercent>0?`${J(o.reserved)} (${o.reservedPercent}%)`:J(o.reserved)).join(" + ");return`${J(e)} (${n})`}function Du(e){let t=["## Spirit","","| Skill | Guide Spirit | User Spirit | Note |","| --- | ---: | ---: | --- |"];for(let n of e.rows)t.push(`| ${ie(n.skill)} | ${ji(n.guideReserved,n.guideGroups)} | ${ji(n.userReserved,n.userGroups)} | ${ie(n.note)} |`);if(t.push(`| **Total** | ${J(e.guide.total)} | ${J(e.user.total)} | |`,`| **Reserved** | ${J(e.guide.reserved)} | ${J(e.user.reserved)} | |`,`| **Unreserved** | ${J(e.guide.unreserved)} | ${J(e.user.unreserved)} | |`),e.warnings.length>0){t.push("");for(let n of e.warnings)t.push(n)}return t}var Nu="Main-tree passive points exclude ClassStart/AscendClassStart and subtract min(weapon set 1, weapon set 2), matching PoB2.",Lu="Guide paths: sum of each node's own row; nodes can interact, so the path's real value may differ. User paths are not measured.";function Uu(e,t){let n=Math.min(e.length,t.length);for(let o=0;o<n;o++){let s=e[o]-t[o];if(s!==0)return s}return e.length-t.length}function qi(e){return e.measured?Math.max(Math.abs(e.dpsPercent??0),Math.abs(e.ehpPercent??0)):-1}function Gu(e,t){if(e.build!==t.build)return e.build==="guide"?-1:1;if(e.build==="guide"){let s=qi(t)-qi(e);if(s!==0)return s}let n=t.points-e.points;if(n!==0)return n;let o=Xi(e.path,t.path);return o!==0?o:Uu(e.nodeIds,t.nodeIds)}function Ou(e){return e>0?`+${e}`:String(e)}function Wu(e,t,n){let o=(e.target!==null?t?.[String(e.target)]?.trim():"")||e.name.trim();if(o.length>0)return o;let s=new Set,i=[];for(let l of e.nodes){let c=t?.[String(l)]?.trim()||n.get(`node:${l}`)?.name.trim()||"",p=c.length>0?c:`node ${l}`;s.has(p)||(s.add(p),i.push(p))}return i.join(", ")}function Ku(e,t,n){let o=Wu(e,t,n),s=e.op==="add"?"guide":"user",i=e.nodes.length,l=[...e.nodes];if(e.measuredBy==="compare"){let c=0,p=0;for(let f of e.rowKeys){let h=n.get(f);h&&(c+=h.dpsPercent,p+=h.ehpPercent)}return{path:o,build:s,points:i,nodeIds:l,dpsPercent:c,ehpPercent:p,measured:!0,measuredBy:"compare"}}return e.measuredBy==="loop"?{path:o,build:s,points:i,nodeIds:l,dpsPercent:e.dpsPct,ehpPercent:e.ehpPct,measured:!0,measuredBy:"loop"}:{path:o,build:s,points:i,nodeIds:l,dpsPercent:null,ehpPercent:null,measured:!1,measuredBy:"none"}}function Zi(e){if(!e.tree)return;let{guide:t,user:n}=e.tree,o=[{label:"Level",guide:t.level,user:n.level,difference:n.level-t.level},{label:"Passive points (main tree)",guide:t.passivePoints,user:n.passivePoints,difference:n.passivePoints-t.passivePoints},{label:"Ascendancy points",guide:t.ascendancyPoints,user:n.ascendancyPoints,difference:n.ascendancyPoints-t.ascendancyPoints},{label:"Weapon set 1 points",guide:t.weaponSet1Points,user:n.weaponSet1Points,difference:n.weaponSet1Points-t.weaponSet1Points},{label:"Weapon set 2 points",guide:t.weaponSet2Points,user:n.weaponSet2Points,difference:n.weaponSet2Points-t.weaponSet2Points}],s=new Map(e.rows.map(l=>[l.key,l])),i=e.units.filter(l=>l.kind==="tree").map(l=>Ku(l,e.tree?.nodeNames,s)).sort(Gu);return{guide:t,user:n,summary:o,countingNote:Nu,paths:i,pathsNote:Lu}}function zu(e){let t=["## Tree","","| Stat | Guide | User | Difference |","| --- | ---: | ---: | ---: |"];for(let n of e.summary)t.push(`| ${ie(n.label)} | ${J(n.guide)} | ${J(n.user)} | ${Ou(n.difference)} |`);if(t.push("",e.countingNote,"","### Paths only in one build",""),e.paths.length===0)return t.push("No paths unique to one build."),t;t.push("| Path | Build | Points | DPS % (sum of nodes) | EHP % (sum of nodes) | Measured |","| --- | --- | ---: | ---: | ---: | --- |");for(let n of e.paths){let o=n.dpsPercent===null?"\u2014":re(n.dpsPercent),s=n.ehpPercent===null?"\u2014":re(n.ehpPercent),i=n.measured?"yes":"no";t.push(`| ${ie(n.path)} | ${n.build} | ${n.points} | ${o} | ${s} | ${i} |`)}return t.push("",e.pathsNote),t}function ju(e){let t=[];return e.illegal&&t.push("illegal"),(e.ambiguous||e.ambiguousKeys&&e.ambiguousKeys.length>0)&&t.push("ambiguous"),t}var qu=/^swap .+ for .+$/,ea="\u2212";function Hu(e,t){return Number(e.toFixed(1))===0&&Number(t.toFixed(1))===0}function Ir(e){return typeof e.setKey=="string"&&e.setKey.trim().length>0?e.setKey:null}function Vu(e){return"op"in e&&(e.op==="add"||e.op==="remove")&&typeof e.note=="string"&&qu.test(e.note)}function Yu(e){return JSON.stringify([e.kind,e.kind==="support"?e.groupKey??null:null,Ir(e),e.note,e.dpsPct,e.ehpPct])}function Ju(e){let t=`${e.kind} ${e.note}`;return e.kind==="support"&&e.groupKey?`${t} in ${e.groupKey}`:t}function Hi(e){let t=new Set,n=[];for(let o of e)o&&!t.has(o)&&(t.add(o),n.push(o));return n}function Qu(e){return e.kind==="support"||e.kind==="gem-level"?e.groupKey??"group":e.kind==="item"||e.kind==="anoint"?oa(e)??kn(e):""}function Xu(e){if(e[0]?.kind==="jewel"){let t=Hi(e.map(n=>n.kind==="jewel"?String(n.nodeId):""));return t.length===0?"":`${t.length===1?"socket":"sockets"} ${t.join(", ")}`}return Hi(e.map(Qu)).join(", ")}function wn(e,t){return e==="remove"?`${ea}${t}`:e==="add"?`+${t}`:t}function Vi(e,t,n){return e&&!t?`${ea}${e.name}`:!e&&t?`+${t.name}`:e&&t?`${e.name} -> ${t.name}`:n}function Zu(e,t){switch(e.kind){case"support":return wn(e.op,e.name);case"skill-group":return wn(e.op,e.name||e.key||"unnamed");case"tree":return wn(e.op,Gt(e,t));case"ascendancy":return wn(e.op,e.name);case"item":return Vi(e.user,e.guide,kn(e));case"jewel":return Vi(e.user,e.guide,`socket ${e.nodeId}`);case"anoint":return`+${e.notable}`;case"gem-level":return`${e.name} (${e.causes.join(", ")})`;case"attribute":return`${e.name} ${e.user??"none"} -> ${e.guide??"none"}`;case"config":return`\`${e.key}\``;case"custom-mods":return"custom-mods";case"weapon-set-node":return`${Wt(e,t)} (yours ${Ot(e.user)}, guide ${Ot(e.guide)})`;case"weapon-set-group":return e.name||e.key||"unnamed"}}function ep(e,t){let n=e[0],o=Xu(e),s=e.map(l=>Zu(l,t)).join(", ");return`${o?`${n.kind} set in ${o}`:`${n.kind} set`}: ${s}`}function tp(e,t,n){let o=Yu(e),s=n.get(o),i=e.op==="add"?"remove":"add",l=s?.findIndex(p=>p.op===i)??-1;if(s&&l>=0){let p=s.splice(l,1)[0];p!==void 0&&(t[p.idx]={kind:"swap",unit:e});return}let c=t.length;t.push({kind:"single",unit:e}),s?s.push({op:e.op,idx:c}):n.set(o,[{op:e.op,idx:c}])}function ta(e){return e.measuredBy==="loop"&&!e.outsideMetric&&(e.mainSkillChange!==void 0||!Hu(e.dpsPct,e.ehpPct))}function np(e){let t=[],n=new Map,o=new Map;for(let s of e){if(!ta(s))continue;let i=Ir(s);if(i!==null){let l=n.get(i);if(l)l.units.push(s);else{let c={kind:"set",setKey:i,units:[s]};n.set(i,c),t.push(c)}continue}Vu(s)?tp(s,t,o):t.push({kind:"single",unit:s})}return t}function rp(e,t,n,o){if(!(e.kind!=="skill-group"||e.op!=="add"&&e.op!=="remove"||!e.name)&&(n.has(e.name)||n.set(e.name,t),e.op==="remove")){let s=o.get(e.name);s?s.push(t):o.set(e.name,[t])}}function op(e,t,n){let o=e.kind==="set"?e.units:[e.unit],s=o[0],i=e.kind==="set"?ep(e.units,n):e.kind==="swap"?Ju(e.unit):Tr(e.unit,n),l=`loop:${i}`,c=(t.get(l)??0)+1;t.set(l,c);let p=c===1?l:`${l}#${c}`,f=[];e.kind==="set"&&(f.push(e.setKey),e.units.some(k=>k.dpsPct!==s.dpsPct||k.ehpPct!==s.ehpPct)&&f.push("set members disagree"));let h=o.find(w=>w.mainSkillChange)?.mainSkillChange;return h&&f.push(sa(h)),{entry:{source:"loop",key:p,name:i,category:s.kind,dpsPercent:s.dpsPct,ehpPercent:s.ehpPct,flags:f,tag:ia(s,n)},units:o}}function sp(e,t){let n=np(e),o=new Map,s=new Map,i=new Map,l=new Map;return{entries:n.map(p=>{let{entry:f,units:h}=op(p,o,t);l.set(f,h);for(let y of h)rp(y,f,s,i);return f}),entryUnits:l,skillEntryByName:s,removeSkillEntriesByName:i}}function ip(e){let t=[];Number(e.dpsPercent.toFixed(1))!==0&&t.push(`DPS ${re(e.dpsPercent)}`),Number(e.ehpPercent.toFixed(1))!==0&&t.push(`EHP ${re(e.ehpPercent)}`);let n=t.length>0?t.join(", "):`DPS ${re(e.dpsPercent)}, EHP ${re(e.ehpPercent)}`;return`folded ${e.key} (${n})`}function ap(e,t,n,o){for(let s of e){if(s.kind!=="skill-group"||s.op!=="add"&&s.op!=="remove"||!s.name||s.measuredBy!=="compare")continue;let i=s.rowKeys.map(l=>t.get(l)).find(l=>l!==void 0);if(i&&(n.has(s.name)||n.set(s.name,i),s.op==="remove")){let l=o.get(s.name);l?l.push(i):o.set(s.name,[i])}}}function lp(e,t){if(!e)return;let n=e.rows.filter(s=>s.side==="guide"&&s.guideReserved!==null).map(s=>`${s.skill} (${J(s.guideReserved)})`);if(n.length===0)return;let o=`guide spends Spirit on: ${n.join(", ")}`;for(let s of e.rows)if(s.side==="user")for(let i of t.get(s.skill)??[])i.flags.push(o)}function dp(e,t,n){let o=new Set;for(let s of e){if(s.kind!=="config"||s.measuredBy!=="compare"||!s.ifSkill?.length)continue;let i=s.ifSkill.map(l=>n.get(l)).find(l=>l!==void 0);if(i)for(let l of s.rowKeys){let c=t.get(l);c&&(o.add(l),i.flags.push(ip(c)))}}return o}function na(e,t,n){let o=e.get(t);o?o.includes(n)||o.push(n):e.set(t,[n])}function cp(e,t){for(let n of e)if(n.kind==="item"&&n.measuredBy==="none"&&n.reason==="ambiguous-replacement"){let o=t.get(`slot:${n.slot}`);o&&!o.flags.includes("ambiguous-replacement")&&o.flags.push("ambiguous-replacement")}}function up(e){return e.startsWith("group:")||e.startsWith("slot:")}function pp(e){return e.measuredBy==="loop"&&(e.rowKeys?.length??0)>0}function fp(e,t){for(let n of e)n.startsWith("group:")&&t.add(n)}function gp(e,t,n){let o=new Map;for(let s of e){if(!pp(s))continue;let i=s.rowKeys.filter(up);if(i.length===0)continue;if(ta(s)){fp(i,t);continue}let l=Ir(s)??Tr(s,n);for(let c of i)na(o,c,l)}return o}function mp(e){let t=new Set;for(let n of e)for(let o of n.rowKeys??[])o.startsWith("slot:")&&t.add(o);return[...t]}function hp(e,t,n){let o=new Set,s=new Map;for(let i of e){let l=mp(t.get(i)??[]).filter(f=>n.has(f));if(l.length===0)continue;o.add(i);let c=i.flags.length>0?`, ${i.flags.join(", ")}`:"",p=`loop: ${i.name} (DPS ${re(i.dpsPercent)}, EHP ${re(i.ehpPercent)}${c})`;for(let f of l)na(s,f,p)}return{folded:o,flagsBySlotKey:s}}function yp(e,t,n,o){let s=gp(e,n,o);for(let[i,l]of s){if(n.has(i))continue;let c=t.get(i);if(c)for(let p of l)c.flags.push(`loop unranked: ${p}`)}}function ra(e,t){let n=t??$r(e),o=e.rows.filter(E=>!E.zero),s=new Map(o.map(E=>[E.key,E])),i=o.map(E=>({source:"compare",key:E.key,name:E.name,category:E.category,dpsPercent:E.dpsPercent,ehpPercent:E.ehpPercent,flags:ju(E)})),l=new Map(i.map(E=>[E.key,E])),{entries:c,entryUnits:p,skillEntryByName:f,removeSkillEntriesByName:h}=sp(e.units,e.tree?.nodeNames);ap(e.units,l,f,h);let y=dp(e.units,s,f);lp(n,h),cp(e.units,l);let w=new Set(y);for(let E of o)Ut(E.key,e.weaponSetMapping)&&w.add(E.key);yp(e.units,l,w,e.tree?.nodeNames);let{folded:k,flagsBySlotKey:A}=hp(c,p,l);for(let[E,oe]of A){let le=l.get(E);if(le)for(let de of oe)le.flags.includes(de)||le.flags.push(de)}let P=w.size>0?i.filter(E=>!w.has(E.key)):i,D=k.size>0?c.filter(E=>!k.has(E)):c,O=[...P,...D].sort(Ci),K=new Map(e.config.map(E=>[E.key,E.setBy!=="user"]));O.forEach(E=>{E.key.startsWith("config:quest")&&(E.quest=K.get(E.key.slice(7))?"guide-sets":"guide-unset"),E.verdict=xn(E)});let M=Mr(O);return[...M.top,...M.keepYours,...M.configChecks].forEach(E=>{E.detail=vn(E,e,p.get(E),s.get(E.key))}),O}function bp(e){let t=e.rows.filter(o=>!o.zero&&Ut(o.key,e.weaponSetMapping));if(t.length===0)return[];let n=["## Unranked rows","","Compare pairs Weapon 1 with Weapon 1, so under a swapped weapon-set mapping these rows put the guide's weapon in the other set's slot; they are not ranked.","","| Key | Name | DPS % | EHP % | Reason |","| --- | --- | ---: | ---: | --- |"];for(let o of t)n.push(`| \`${o.key}\` | ${ie(o.name)} | ${re(o.dpsPercent)} | ${re(o.ehpPercent)} | swap-slot |`);return n}function vp(e){let t=["## Ranked differences","","Positive values indicate a gain if you adopt the guide's element.",""];if(e.length===0)return t.push("No nonzero differences."),t;t.push("| Key | Name | Category | DPS % | EHP % | Flags |","| --- | --- | --- | ---: | ---: | --- |");for(let n of e)if(n.source==="compare")t.push(`| \`${n.key}\` | ${ie(n.name)} | ${ie(n.category)} | ${re(n.dpsPercent)} | ${re(n.ehpPercent)} | ${ie(n.flags.join(", "))} |`);else{let o=[n.tag??"loop",...n.flags].join(", ");t.push(`| loop | ${ie(n.name)} | ${ie(n.category)} | ${re(n.dpsPercent)} | ${re(n.ehpPercent)} | ${ie(o)} |`)}return t}var Er=e=>/\sswap$/i.test(e);function oa(e){return!e.userSlot||Er(e.slot)===Er(e.userSlot)?null:Er(e.userSlot)?"guide's main weapon set vs your swap set":"guide's swap weapon set vs your main set"}function kn(e){let t=oa(e);return t?`${e.slot} (${t})`:e.userSlot?`${e.slot} / user ${e.userSlot}`:e.slot}function Tr(e,t){switch(e.kind){case"tree":{let n=Gt(e,t);return`tree (${e.op}): ${n} (${e.nodes.length} node${e.nodes.length===1?"":"s"})`}case"ascendancy":return`ascendancy (${e.op}): ${e.name} (${e.nodeId})`;case"attribute":return`attribute: ${e.name} (${e.nodeId}) ${e.user??"none"} -> ${e.guide??"none"}`;case"item":return`item (${kn(e)}): ${e.user?.name??"empty"} -> ${e.guide?.name??"empty"}`;case"anoint":return`anoint (${kn(e)}): ${e.notable} on ${e.user?.name??"empty"}`;case"jewel":return`jewel (socket ${e.nodeId}): ${e.user?.name??"empty"} -> ${e.guide?.name??"empty"}`;case"skill-group":return`skill-group (${e.op}): ${e.name||e.key||"unnamed"}`;case"support":return`support (${e.op}): ${e.name} in ${e.groupKey??"group"}`;case"gem-level":return`gem-level: ${e.name} (${e.causes.join(", ")})`;case"config":return`config: \`${e.key}\` (${Sn(e.user)} -> ${Sn(e.guide)})`;case"custom-mods":return"custom-mods";case"weapon-set-node":return`weapon-set allocation: ${Wt(e,t)} \u2014 yours ${Ot(e.user)}, guide ${Ot(e.guide)}`;case"weapon-set-group":return`weapon-set-group: ${e.name||e.key||"unnamed"}`}}function sa(e){return`main skill changed: ${e.before} -> ${e.after}`}function ia(e,t){if(e.measuredBy==="compare")return`compare (${e.rowKeys.map(o=>_i(o,t)).join(", ")})`;if(e.measuredBy==="loop"){let o=[];e.outsideMetric&&o.push("outside metric"),e.note&&o.push(e.note),e.mainSkillChange&&o.push(sa(e.mainSkillChange));let s=o.length>0?`, ${o.join(", ")}`:"";return`loop (DPS ${re(e.dpsPct)}, EHP ${re(e.ehpPct)}${s})`}return`not measured (${e.reason==="other"&&e.note?`${e.reason}: ${e.note}`:e.reason})`}function wp(e,t){let n=["## Checklist",""];if(e.length===0)return n.push("No differences."),n;for(let o of e){let s=`${Tr(o,t)} \u2014 ${ia(o,t)}`.replace(/\r?\n/g," ");n.push(`- ${s}`)}return n}function Sp(e,t){let n=Mr(t);return{top:e.topDifferences??n.top,keepYours:e.keepYours??n.keepYours,configChecks:e.configChecks??n.configChecks}}function kp(e){let t=e.basis.guideSets;return t?pn.map(n=>{let o=t.available[n],s=o.length===0?"(none)":o.map(i=>`${i.id} "${i.title}"${i.id===t.used[n]?" (compared)":""}`).join(", ");return`Guide ${fn[n].label}s: ${s}`.replace(/\r?\n/g," ")}):[]}function xp(e,t){let{guide:n,user:o}=e.mainSkill,s=[];n.switchedFrom&&s.push(`Guide main skill: ${n.gem} (the skill your build uses; the guide's PoB is saved with ${n.switchedFrom.gem}).`);let i=[...t],l=_r(e.unrecognised);l!==void 0&&i.push(l);let c=Ar(e.statSetReview);return c!==void 0&&i.push(c),e.dpsComparable||i.push(`Main skills differ (guide: ${n.gem||"(none)"}, yours: ${o.gem||"(none)"}): this may not be the same build.`),i.length>0&&s.push("",...i.map(p=>`> \u26A0 ${p}`)),s}function aa(e){let{compare:t,version:n,llmNotes:o,notice:s}=e,l=t.basis.rowsConfig==="realistic"?"realistic profile (both builds)":"each build's loaded config",c=e.spirit??$r(t),p=e.tree??Zi(t),f=e.rankedDifferences??ra(t,c),h=Sp(e,f),y=[],w=["# PoE2 Guide Check","",`Config: ${t.basis.config}`,`Preset: ${t.basis.preset}`,`Rows measured under: ${l}`],k=t.basis.ehpWeaponSet;k&&w.push(`EHP measured in: guide weapon set ${k.guide.measured} (saved: ${k.guide.saved}), your weapon set ${k.user.measured} (saved: ${k.user.saved})`),w.push(...kp(t)),w.push(...xp(t,n.warnings)),t.weaponSetMapping==="swapped"&&w.push("",Ai),y.push(w.join(`
`)),y.push(Cu(t,h,f.length,f.filter(P=>xn(P)==="quest-unset").length).join(`
`)),y.push(Mu(t).join(`
`)),c&&y.push(Du(c).join(`
`)),p&&y.push(zu(p).join(`
`)),y.push(vp(f).join(`
`));let A=bp(t);return A.length>0&&y.push(A.join(`
`)),y.push(wp(t.units,t.tree?.nodeNames).join(`
`)),o!==void 0&&o.trim().length>0&&y.push(["## LLM notes","",o.trim()].join(`
`)),y.push(["## Limits","",...(e.limits??Yi).map(P=>`- ${P}`)].join(`
`)),e.tool&&y.push(Nt(e.tool)),y.push(s),`${y.join(`

`)}
`}function L(e){return e.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function Rp(e){return JSON.stringify(e).replace(/</g,"\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029")}function je(e){return e.split(/(`[^`]*`)/g).map(t=>t.length>=2&&t.startsWith("`")&&t.endsWith("`")?`<code>${L(t.slice(1,-1))}</code>`:L(t).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")).join("")}function la(e){return e.replace(/`/g,"")}function zt(e){let t=e.trim().replace(/^\|/,"").replace(/\|$/,""),n=[],o="";for(let s=0;s<t.length;s++){let i=t[s];i==="\\"&&t[s+1]==="|"?(o+="|",s++):i==="|"?(n.push(o.trim()),o=""):o+=i}return n.push(o.trim()),n}function Dr(e){let t=[],n=0,o="";for(let s of e)s==="("&&n++,s===")"&&(n=Math.max(0,n-1)),s===","&&n===0?(o.trim()&&t.push(o.trim()),o=""):o+=s;return o.trim()&&t.push(o.trim()),t}function Cp(e){return e>0?"gain":e<0?"loss":"flat"}function Rt(e){let t=Number.parseFloat(e.replace(/\s*%$/,"").replace("\u2212","-"));return Cp(Number.isFinite(t)?t:0)}function Ap(e,t){let n=zt(e[0]??""),o=e.slice(2).map(zt),s=e[1]?zt(e[1]):[];n[0]==="Key"&&o.length>0&&o.every(p=>/^`?[a-z]+:/i.test(p[0]??""))&&(n=n.slice(1),o=o.map(p=>p.slice(1)),s=s.slice(1));let i=s.map(p=>p.endsWith(":")?"num":""),l=(p,f,h)=>`<${p}${i[h]?` class="${i[h]}"`:""}>${je(f)}</${p}>`,c=o.map(p=>`<tr>${p.map((f,h)=>l("td",f,h)).join("")}</tr>`).join("");return`<div class="tbl-wrap"><table class="tbl ${t}"><thead><tr>${n.map((p,f)=>l("th",p,f)).join("")}</tr></thead><tbody>${c}</tbody></table></div>`}function Kt(e,t=""){let n=[],o=0;for(;o<e.length;){let s=e[o]??"",i=s.trim();if(i==="")o++;else if(i.startsWith("|")){let l=[];for(;o<e.length&&(e[o]??"").trim().startsWith("|");)l.push(e[o++]??"");n.push(Ap(l,t))}else if(s.startsWith("### "))n.push(`<h4>${je(s.slice(4))}</h4>`),o++;else if(s.startsWith("- ")){let l=[];for(;o<e.length&&(e[o]??"").startsWith("- ");)l.push((e[o++]??"").slice(2));n.push(`<ul class="md-list">${l.map(c=>`<li>${je(c)}</li>`).join("")}</ul>`)}else s.startsWith("> ")?(n.push(`<p class="md-quote">${je(s.slice(2))}</p>`),o++):(n.push(`<p class="md-p">${je(s)}</p>`),o++)}return n.join(`
`)}function _p(e,t,n){let o=e.replace(/\r\n/g,`
`).split(`
`);for(;o.length>0&&(o.at(-1)??"").trim()==="";)o.pop();for((o.at(-1)??"").trim()===t.trim()&&o.pop();o.length>0&&(o.at(-1)??"").trim()==="";)o.pop();n!==void 0&&(o.at(-1)??"").trim()===n&&o.pop();let s=new Map,i=[],l=[];s.set("",l);for(let h of o)if(h.startsWith("## ")){let y=h.slice(3).trim();l=[],s.set(y,l),i.push(y)}else l.push(h);let c=[],p=[],f=[];for(let h of s.get("")??[]){if(!h.trim()||h.startsWith("# "))continue;let y=/^(Config|Preset|Rows measured under|Guide (?:passive tree|skill set|item set|config set)s): (.*)$/.exec(h);y?c.push({label:y[1]??"",value:y[2]??""}):h.startsWith("> ")?p.push(h.slice(2)):f.push(h)}return{meta:c,warnings:p,notes:f,order:i,sections:s,notice:t}}function Pp(e){let t=[],n=[],o=[],s=[],i=[],l=[],c=[],p="bullets";for(let f of e)if(f.startsWith("Quest rewards: "))c.push(f);else if(f.startsWith("### Profiles"))p="profiles";else if(f.startsWith("### Top differences"))p="top";else if(f.startsWith("### Yours is better")||f.startsWith("### Check your PoB config"))p="more",l.push({heading:f.slice(4).trim(),entries:[]});else if(f.trim())if(p==="bullets")f.startsWith("- ")?t.push(f.slice(2)):o.push(f);else if(p==="profiles")n.push(f);else{let h=/^(\d+)\. (.*)$/.exec(f),y=/^\s+- ([^:]+): (.*)$/.exec(f),w=p==="more"?l.at(-1)?.entries??[]:i,k=w.at(-1);h?w.push({title:f,lines:[]}):y&&k?k.lines.push({label:y[1]??"",value:y[2]??""}):s.push(f)}else continue;return{bullets:t,other:o,profiles:n,topIntro:s,tops:i,groups:l,notes:c}}function Ep(e){let t=[],n=[],o=[],s=0;for(let i of e)if(i.trim().startsWith("|")){if(s++,s===1&&(o=zt(i).map(la)),s<=2)continue;let l=zt(i);n.push({key:la(l[0]??""),name:l[1]??"",category:l[2]??"",dps:l[3]??"",ehp:l[4]??"",flags:l[5]??""})}else i.trim()&&t.push(i);return{intro:t,head:o,rows:n}}function Mp(e){let t=e.category.toLowerCase(),n="gems";return t==="item"||t==="jewel"||t==="anoint"?n="items":t==="tree"||t==="ascendancy"||t==="attribute"||t.startsWith("weapon-set-node")?n="tree":t==="config"&&(n="config"),e.source==="loop"?`${n} loop`:n}function $p(e,t,n){let o=[];if(e.source==="compare"){if(t.forEach((s,i)=>{(s.measuredBy==="compare"||s.measuredBy==="loop"?s.rowKeys??[]:[]).includes(e.key)&&o.push(i)}),o.length===0&&e.key.startsWith("slot:")){let s=e.key.slice(5);t.forEach((i,l)=>{i.kind==="item"&&i.slot===s&&o.push(l)})}return o}return t.forEach((s,i)=>{if(s.measuredBy!=="loop")return;let l=s.setKey;l&&e.flags.includes(l)&&o.push(i)}),o.length>0||t.forEach((s,i)=>{s.measuredBy==="loop"&&n[i]===e.name&&o.push(i)}),o}function Ip(e){let t=e.filter(l=>l.kind==="item"||l.kind==="jewel");if(t.length===0)return null;let n=(l,c)=>l.kind==="jewel"?`Jewel socket ${l.nodeId}`:c==="user"&&l.userSlot&&l.userSlot!==l.slot?`your ${l.userSlot}`:l.slot,o=t.map(l=>Cr(l.guide)),s=t.map(l=>Cr(l.user)),i=l=>t.map((c,p)=>{let f=n(c,l),h=(l==="guide"?o:s)[p]??null,y=(l==="guide"?s:o)[p]??null;return{slot:f,item:h?xi(f,h,y):null}});return{guide:i("guide"),user:i("user")}}function Tp(e,t,n){if(e.detail)return e.detail;try{return vn(e,t,e.source==="loop"?n:void 0,t.rows.find(o=>o.key===e.key))}catch{return{label:e.name,guide:[],user:[]}}}function Br(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619)>>>0;return t.toString(36)}function Fp(e){let{guide:t,user:n}=e.compare.mainSkill,o=e.tree??e.compare.tree,s=Br(JSON.stringify([t.gem,t.group,t.CombinedDPS,t.TotalDPS,t.FullDPS,o?.guide??null,e.version.tree.guide])),i=Br(JSON.stringify([n.gem,n.group,e.version.tree.user,e.compare.basis.configSetId?.user??null]));return`poe2gc:checklist:${s}:${i}`}function Bp(e,t,n,o=""){let s=Math.min(50,Math.abs(e)/t*50),i=e>=0?"pos":"neg";return`<span class="dbar ${o}" aria-hidden="true"><span class="dbar-cap l"></span><span class="dbar-cap r"></span><span class="dbar-fill ${i} ${Rt(n)}" style="--w:${s.toFixed(3)}%"></span></span>`}function Nr(e){return e.map(t=>`<span class="chip${t==="illegal"?" chip-warn":""}">${L(t)}</span>`).join('<span class="fsep">, </span>')}function Lr(e){return`<label class="done-toggle" title="Mark done (x)"><input type="checkbox" data-done="${L(e)}" aria-label="Mark done"><span class="done-box"></span></label>`}function Dp(e,t,n,o,s){return e.map((i,l)=>{let c=t[o[l]??-1];if(!c)return"";let p=s[c.i]??c.key,f=E=>i.lines.filter(oe=>oe.label===E).map(oe=>oe.value),h=f("On your build")[0]??"",y=/^DPS (.+?), EHP (.+)$/.exec(h),w=y?.[1]??c.dps,k=y?.[2]??c.ehp,A=/^(\d+\.) (.*)$/.exec(i.title),P=E=>f(E).map(oe=>`<div class="side"><span class="side-k">${E}:</span> <span class="side-v">${L(oe)}</span></div>`).join(""),D=f("Mod"),O=f("Flags").flatMap(Dr),K=new Set(["Guide","You","On your build","Mod","Flags","Verdict"]),M=i.lines.filter(E=>!K.has(E.label)).map(E=>`<div class="side"><span class="side-k">${L(E.label)}:</span> <span class="side-v">${L(E.value)}</span></div>`).join(""),j=(E,oe,le,de)=>`<span class="metric ${Rt(oe)}"><span class="metric-name">${E}</span> ${Bp(le,n,oe,"dbar-lg")} <span class="metric-val">${L(oe)}${de?"":'<span class="sep">,</span>'}</span></span>`;return`<article class="top" data-top="${l}" data-key="${L(p)}" data-i="${c.i}" tabindex="0" aria-label="Open difference ${l+1}">
<header class="top-head"><h3 class="top-label"><span class="top-rank">${L(A?.[1]??"")}</span> <span>${L(A?.[2]??i.title)}</span></h3>${Lr(c.id)}</header>
<div class="top-metrics"><span class="on-build">On your build:</span> ${j("DPS",w,c.dpsV,!1)} ${j("EHP",k,c.ehpV,!0)}</div>
${ca(f("Verdict")[0],"adopt")}
<div class="top-sides">${P("Guide")}${P("You")}${M}</div>
${D.length>0?`${da(D,"top-mods")}`:""}
${O.length>0?`<div class="chips"><span class="chips-k">Flags:</span> ${Nr(O)}</div>`:""}
</article>`}).join(`
`)}function da(e,t){let n=c=>c.startsWith("You have:")?"you":c.startsWith("Guide has:")?"guide":"",o=e.some(c=>n(c)==="you")&&e.some(c=>n(c)==="guide"),s=c=>{let p=n(c);return o&&p?`<li class="m-${p}">${L(c.slice(p==="you"?9:10).trim())}</li>`:`<li${o?` class="m-${p||"both"}"`:""}><span class="mod-k">Mod:</span> ${L(c)}</li>`};if(!o)return`<ul class="${t}">${e.map(s).join("")}</ul>`;let i=c=>e.filter(p=>(n(p)||"both")===c),l=(c,p)=>`<li class="mods-cap m-${c}" aria-hidden="true">${p}</li>`;return`<ul class="${t} mods-2col">${l("guide","Guide")}${i("guide").map(s).join("")}${l("you","You")}${i("you").map(s).join("")}${i("both").map(s).join("")}</ul>`}function ca(e,t){return e===void 0?"":`<p class="verdict v-${t}"><span class="verdict-k">Verdict:</span> <span class="verdict-v">${L(e)}</span></p>`}function Np(e,t,n,o,s){let i=P=>e.lines.filter(D=>D.label===P).map(D=>D.value),l=/^(\d+\.) (.*)$/.exec(e.title),c=/^DPS (.+?), EHP (.+)$/.exec(i("On your build")[0]??""),p=c?.[1]??t.dps,f=c?.[2]??t.ehp,h=new Set(["Guide","You","On your build","Mod","Flags","Verdict"]),y=(P,D)=>`<div class="side"><span class="side-k">${L(P)}:</span> <span class="side-v">${L(D)}</span></div>`,w=[...i("Guide").map(P=>y("Guide",P)),...i("You").map(P=>y("You",P)),...e.lines.filter(P=>!h.has(P.label)).map(P=>y(P.label,P.value))].join(""),k=i("Mod"),A=i("Flags").flatMap(Dr);return`<article class="vcard vc-${o}" data-key="${L(s)}" data-i="${t.i}" tabindex="0" aria-label="Open difference ${L(t.name)}">
<header class="vc-head"><h4 class="vc-label"><span class="top-rank">${L(l?.[1]??`${n+1}.`)}</span> <span>${L(l?.[2]??e.title)}</span></h4>${Lr(t.id)}</header>
<div class="vc-metrics"><span class="on-build">On your build:</span> <span class="vc-m ${Rt(p)}"><span class="vc-m-n">DPS</span> <span class="vc-m-v">${L(p)}</span><span class="sep">,</span></span> <span class="vc-m ${Rt(f)}"><span class="vc-m-n">EHP</span> <span class="vc-m-v">${L(f)}</span></span></div>
${ca(i("Verdict")[0],o)}
<div class="top-sides vc-sides">${w}</div>
${k.length>0?`${da(k,"top-mods vc-mods")}`:""}
${A.length>0?`<div class="chips"><span class="chips-k">Flags:</span> ${Nr(A)}</div>`:""}
</article>`}function Lp(e,t,n,o){let s=l=>o.findIndex(c=>c===l||c.source===l.source&&c.key===l.key);return[{head:"Yours is better",list:"keep-yours",kind:"keep",sub:"Your version wins here: the guide's would not improve your build.",entries:t.keepYours},{head:"Check your PoB config",list:"config",kind:"config",sub:"A setting to check in PoB, not a build difference.",entries:t.configChecks}].map(l=>{let c=e.find(f=>f.heading.startsWith(l.head));if(!c||c.entries.length===0)return"";let p=c.entries.map((f,h)=>{let y=n[s(l.entries[h])];return y?Np(f,y,h,l.kind,o[y.i]?.key??y.key):""}).join(`
`);return`<section class="vgroup vg-${l.kind}" data-list="${l.list}">
<div class="vg-head"><h3 class="vg-title">${L(c.heading)}</h3><p class="vg-sub">${L(l.sub)}</p></div>
<div class="vg-grid">${p}</div>
</section>`}).join(`
`)}function Up(e){let t=`${e.key} ${e.name} ${e.category} ${e.flags.join(" ")} ${e.detail.label}`.toLowerCase();return`<li class="row" data-row="${e.key.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}" data-i="${e.i}" data-dps="${e.dpsV}" data-ehp="${e.ehpV}" data-type="${e.type}" data-search="${L(t)}" tabindex="-1">
${Lr(e.id)}
<span class="c-rank">${e.i+1}</span>
<span class="c-name"><span class="row-name">${L(e.name)}</span></span>
<span class="c-cat">${L(e.category)}</span>
<span class="c-m ${Rt(e.dps)}"><span class="num">${L(e.dps)}</span></span>
<span class="c-m ${Rt(e.ehp)}"><span class="num">${L(e.ehp)}</span></span>
<span class="c-flags">${Nr(e.flags)}</span>
</li>`}function Gp(e,t,n,o=!1){return`<details class="fold"${o?" open":""}><summary><span class="fold-title">${L(e)}</span><span class="fold-meta">${t}</span><span class="fold-chev" aria-hidden="true"></span></summary><div class="fold-body">${n}</div></details>`}var Op=[["all","All"],["items","Items"],["gems","Gems & skill groups"],["tree","Tree"],["config","Config"],["loop","Loop"]],Fr=["Config","Spirit","Tree","Checklist","Limits"],Wp=new Set(["Summary","Ranked differences"]);function Ur(e,t=ii()){let{compare:n}=e,o=aa(e),s=_p(o,e.notice,e.tool?Nt(e.tool):void 0),i=Pp(s.sections.get("Summary")??[]),l=Ep(s.sections.get("Ranked differences")??[]),c=(s.sections.get("Checklist")??[]).filter(R=>R.startsWith("- ")).map(R=>R.slice(2)),p=c.length===n.units.length?c.map(R=>R.split(" \u2014 ")[0]??""):[],f=e.rankedDifferences.map((R,Q)=>{let ae=l.rows[Q],Me=$p(R,n.units,p),We=Me.flatMap(ve=>n.units[ve]??[]);return{i:Q,id:`${R.source}|${R.key}`,key:ae?.key??R.key,name:ae?.name??R.name,category:ae?.category??R.category,dps:ae?.dps??"",ehp:ae?.ehp??"",dpsV:R.dpsPercent,ehpV:R.ehpPercent,flags:Dr(ae?.flags??""),type:Mp(R),detail:Tp(R,n,We),items:Ip(We),checklist:Me.flatMap(ve=>p.length>0?c[ve]??[]:[]),...(e.keepYours??[]).some(ve=>ve===R||ve.source===R.source&&ve.key===R.key)?{keepNote:`Keep yours. With the guide's version instead: DPS ${ae?.dps??""}, EHP ${ae?.ehp??""}.`}:{}}}),h=Math.max(1,...f.flatMap(R=>[Math.abs(R.dpsV),Math.abs(R.ehpV)])),y=e.topDifferences.map(R=>e.rankedDifferences.findIndex(Q=>Q===R||Q.source===R.source&&Q.key===R.key)),w={all:f.length};for(let R of f)for(let Q of R.type.split(" "))w[Q]=(w[Q]??0)+1;let A=(s.sections.get("Spirit")??[]).filter(R=>R.trim()&&!R.trim().startsWith("|")),P=[...s.warnings.map(R=>({kind:R.startsWith("Main skills differ")?"Main skill":"Version",text:R})),...s.notes.map(R=>({kind:R.startsWith("Guide main skill:")?"Main skill":"Weapon sets",text:R})),...A.map(R=>({kind:"Spirit",text:R}))],D=n.basis.rowsConfig==="realistic",O=n.mainSkill.guide.gem||"Guide check",K=s.sections.get("Config")??[],M=K.findIndex(R=>R.startsWith("### ")),j=Math.max(0,(M===-1?K:K.slice(0,M)).filter(R=>R.startsWith("|")).length-2),E=c.length===0?Kt(s.sections.get("Checklist")??[]):`<ul class="checklist">${c.map(R=>`<li><label><input type="checkbox" data-done="check|${Br(R)}"><span class="done-box"></span><span class="cl-text">${je(R)}</span></label></li>`).join("")}</ul>`,oe={Config:j>0?`${j} option${j===1?"":"s"}`:"",Spirit:A.length>0?`${A.length} warning${A.length===1?"":"s"}`:"",Checklist:c.length>0?`<span class="cl-progress">0</span> of ${c.length} done`:""},le=[...s.order.filter(R=>!Wp.has(R)&&!Fr.includes(R)),...Fr.filter(R=>s.sections.has(R))].map(R=>{let Q=R==="Checklist"?E:Kt(s.sections.get(R)??[]);return Gp(R,oe[R]??"",Q,!Fr.includes(R))}),de=l.head.length>0?l.head:[],he=(R,Q)=>L(de[R]??Q),se=f.length===0?Kt(l.intro):`<div class="toolbar">
<div class="filters" role="group" aria-label="Filter by type">${Op.map(([R,Q])=>`<button type="button" class="filter${R==="all"?" on":""}" data-filter="${R}" aria-pressed="${R==="all"}">${Q}<span class="fcount">${w[R]??0}</span></button>`).join("")}</div>
<div class="sort" role="group" aria-label="Sort by"><span class="sort-k">Sort</span><button type="button" class="sort-btn" data-sort="dps" aria-pressed="false">DPS change<span class="sort-dir" aria-hidden="true"></span></button><button type="button" class="sort-btn" data-sort="ehp" aria-pressed="false">EHP change<span class="sort-dir" aria-hidden="true"></span></button></div>
<div class="search"><input type="search" class="search-input" placeholder="Search by name or key" aria-label="Search differences"><kbd>/</kbd></div>
<div class="progress"><span class="progress-n">0</span> of ${f.length} done</div>
</div>
<div class="list-head" aria-hidden="true"><div></div><div>#</div><div>${he(1,"Name")} / ${he(0,"Key")}</div><div>${he(2,"Category")}</div><div>${he(3,"DPS %")}</div><div>${he(4,"EHP %")}</div><div>${he(5,"Flags")}</div></div>
<ol class="list">${f.map(R=>Up(R)).join(`
`)}</ol>`,xe={storageKey:Fp(e),maxAbs:h,rows:f.map(({i:R,type:Q,...ae})=>ae)};return`<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>PoE2 Guide Check: ${L(O)}</title>
<style>${bi}</style>
</head>
<body>
<header class="bar"><div class="bar-in">
<div class="brand"><span class="brand-mark" aria-hidden="true"></span><span class="brand-name">Guide Check</span><span class="brand-sub">PoE2</span></div>
<div class="keys" aria-hidden="true"><span><kbd>/</kbd> search</span><span><kbd>j</kbd><kbd>k</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>x</kbd> done</span><span><kbd>Esc</kbd> close</span></div>
</div></header>
<main>
<section class="head">
<div class="who">
<h1><span class="who-skill">${L(O)}</span><span class="who-vs">Guide <span class="vs">vs</span> your build</span></h1>
<dl class="basis">${s.meta.map(R=>`<div><dt>${L(R.label)}:</dt> <dd>${L(R.value)}</dd></div>`).join("")}</dl>
<p class="notice">${L(s.notice)}</p>
</div>
<div class="summary">
<ul class="summary-list">${i.bullets.map(R=>`<li>${je(R)}</li>`).join("")}</ul>
${Kt(i.other)}
${i.profiles.length>0?`<h4 class="profiles-cap">Profiles</h4>${Kt(i.profiles,`tbl-profiles${D?" hl-realistic":""}`)}`:""}
</div>
</section>
${P.length>0?`<div class="attention" role="note">${P.map(R=>`<p class="att"><span class="att-kind">${R.kind}</span> <span class="att-text">${je(R.text)}</span></p>`).join("")}</div>`:""}
<section class="top-wrap">
<div class="block-head"><h2>Top differences</h2>${i.tops.length>0?`<p class="block-note">${i.topIntro.map(L).join(" ")}</p>`:""}</div>
${i.tops.length>0?`<div class="top-grid">${Dp(i.tops,f,h,y,e.rankedDifferences.map(R=>R.key))}</div>`:`<p class="empty">${i.topIntro.map(L).join(" ")}</p>`}
${Lp(i.groups,{keepYours:e.keepYours??[],configChecks:e.configChecks??[]},f,e.rankedDifferences)}
${i.notes.map(R=>`<p class="summary-note">${je(R)}</p>`).join("")}
</section>
<section class="ranked">
<div class="block-head"><h2>Ranked differences <span class="count">${f.length}</span></h2>${f.length>0?`<p class="block-note">${l.intro.map(L).join(" ")}</p>`:""}</div>
${se}
</section>
<section class="folds">
${le.join(`
`)}
</section>
</main>
${e.tool?`<footer class="notice tool-footer">${L(Nt(e.tool))}</footer>`:""}
<div class="scrim"></div>
<aside class="panel" aria-hidden="true" aria-label="Difference detail">
<div class="p-head"><div class="p-title"><h2></h2><div class="p-sub"></div></div><button type="button" class="p-close" aria-label="Close detail">Close <kbd>Esc</kbd></button></div>
<div class="p-body"></div>
</aside>
<script type="application/json" id="poe2gc-data">${Rp(xe)}<\/script>
<script>${yi}<\/script>
${hi({md:o,mainSkill:{guide:n.mainSkill.guide.gem??"",user:n.mainSkill.user.gem??""},treeVersion:e.version.tree.user??"",rows:xe.rows},t)}</body>
</html>
`}x();async function Kp(e={}){var t=e,n=!!globalThis.window,o=!!globalThis.WorkerGlobalScope,s=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";if(s){let{createRequire:r}=await Promise.resolve().then(()=>(_e(),No));var i=r(self.location.href)}var l="./this.program",c=(r,a)=>{throw a},p=self.location.href,f="";function h(r){return t.locateFile?t.locateFile(r,f):f+r}var y,w;if(s){var k=i("node:fs");p.startsWith("file:")&&(f=i("node:path").dirname(i("node:url").fileURLToPath(p))+"/"),w=r=>{r=K(r)?new URL(r):r;var a=k.readFileSync(r);return a},y=async(r,a=!0)=>{r=K(r)?new URL(r):r;var d=k.readFileSync(r,a?void 0:"utf8");return d},process.argv.length>1&&(l=process.argv[1].replace(/\\/g,"/")),process.argv.slice(2),c=(r,a)=>{throw process.exitCode=r,a}}else if(n||o){try{f=new URL(".",p).href}catch{}o&&(w=r=>{var a=new XMLHttpRequest;return a.open("GET",r,!1),a.responseType="arraybuffer",a.send(null),new Uint8Array(a.response)}),y=async r=>{var a=await fetch(r,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw new Error(a.status+" : "+a.url)}}var A=console.log.bind(console),P=console.error.bind(console),D=!1,O,K=r=>r.startsWith("file://");class M{}class j extends M{}function E(){return Jt.buffer}function oe(){if(!ce?.buffer?.resizable){var r=E();t.HEAP8=ce=new Int8Array(r),Ht=new Int16Array(r),t.HEAPU8=te=new Uint8Array(r),F=new Int32Array(r),V=new Uint32Array(r),ao=new Float64Array(r),Se=new BigInt64Array(r)}}function le(){var r=t.preRun;r&&(typeof r=="function"&&(r=[r]),U.push(...r)),C(U)}function de(){!t.noFSInit&&!u.initialized&&u.init(),He.init(),Mt.N(),u.ignorePermissions=!1}function he(){var r=t.postRun;r&&(typeof r=="function"&&(r=[r]),$.push(...r)),C($)}function se(r){throw t.onAbort?.(r),r=`Aborted(${r})`,P(r),D=!0,r+=". Build with -sASSERTIONS for more info.",new WebAssembly.RuntimeError(r)}var xe;function R(){return t.locateFile?h("lua_engine.wasm"):new URL("lua_engine.wasm",self.location.href).href}function Q(r){if(w)return w(r);throw"both async and sync fetching of the wasm failed"}async function ae(r){try{return await y(r)}catch{}return Q(r)}async function Me(r,a){try{var d=await ae(r),g=await WebAssembly.instantiate(d,a);return g}catch(m){P(`failed to asynchronously prepare wasm: ${m}`),se(m)}}async function We(r,a,d){if(!r&&!s)try{var g=fetch(a,{credentials:"same-origin"}),m=await WebAssembly.instantiateStreaming(g,d);return m}catch(b){P(`wasm streaming compile failed: ${b}`),P("falling back to ArrayBuffer instantiation")}return Me(a,d)}function ve(){var r={a:qa};return r}class At{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`,this.status=a}}var ce,C=r=>{for(;r.length>0;)r.shift()(t)},$=[],U=[],z=!0,G=r=>ho(r),Z=()=>bo(),te,ge=globalThis.TextDecoder&&new TextDecoder,ye=(r,a,d,g)=>{var m=a+d;if(g)return m;for(;r[a]&&!(a>=m);)++a;return a},$e=(r,a=0,d,g)=>{var m=ye(r,a,d,g);if(m-a>16&&r.buffer&&ge)return ge.decode(r.subarray(a,m));for(var b="";a<m;){var v=r[a++];if(!(v&128)){b+=String.fromCharCode(v);continue}var S=r[a++]&63;if((v&224)==192){b+=String.fromCharCode((v&31)<<6|S);continue}var _=r[a++]&63;if((v&240)==224?v=(v&15)<<12|S<<6|_:v=(v&7)<<18|S<<12|_<<6|r[a++]&63,v<65536)b+=String.fromCharCode(v);else{var I=v-65536;b+=String.fromCharCode(55296|I>>10,56320|I&1023)}}return b},Ze={},we=(r,a,d)=>{var g=a==null&&r>=1024&&r<158144;if(g){var m=Ze[r];if(m!=null)return m}return m=r?$e(te,r,a,d):"",g&&(Ze[r]=m),m},lt=(...r)=>u.createDataFile(...r),jt=[],qt=async(r,a)=>{typeof Browser<"u"&&Browser.init();for(var d of jt)if(d.canHandle(a))return d.handle(r,a);return r},q={isAbs:r=>r.charAt(0)==="/",splitPath:r=>/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(r).slice(1),normalizeArray:(r,a)=>{for(var d=0,g=r.length-1;g>=0;g--){var m=r[g];m==="."?r.splice(g,1):m===".."?(r.splice(g,1),d++):d&&(r.splice(g,1),d--)}if(a)for(;d;d--)r.unshift("..");return r},normalize:r=>{var a=q.isAbs(r),d=r.slice(-1)==="/";return r=q.normalizeArray(r.split("/").filter(g=>!!g),!a).join("/"),!r&&!a&&(r="."),r&&d&&(r+="/"),(a?"/":"")+r},dirname:r=>{var a=q.splitPath(r),d=a[0],g=a[1];return!d&&!g?".":(g&&(g=g.slice(0,-1)),d+g)},basename:r=>r&&r.match(/([^\/]+|\/)\/*$/)[1],join:(...r)=>q.normalize(r.join("/")),join2:(r,a)=>q.normalize(r+"/"+a)},qe={resolve:(...r)=>{for(var a="",d=!1,g=r.length-1;g>=-1&&!d;g--){var m=g>=0?r[g]:u.cwd();if(typeof m!="string")throw new TypeError("Arguments to path.resolve must be strings");if(!m)return"";a=m+"/"+a,d=q.isAbs(m)}return a=q.normalizeArray(a.split("/").filter(b=>!!b),!d).join("/"),(d?"/":"")+a||"."},relative:(r,a)=>{r=qe.resolve(r).slice(1),a=qe.resolve(a).slice(1);function d(I){for(var H=0;H<I.length&&I[H]==="";H++);for(var W=I.length-1;W>=0&&I[W]==="";W--);return H>W?[]:I.slice(H,W-H+1)}for(var g=d(r.split("/")),m=d(a.split("/")),b=Math.min(g.length,m.length),v=b,S=0;S<b;S++)if(g[S]!==m[S]){v=S;break}var _=[];for(S=v;S<g.length;S++)_.push("..");return _=_.concat(m.slice(v)),_.join("/")}},Vr=null,Yr=null,Sa=async()=>Vr,et=0,Jr=()=>{et--,t.monitorRunDependencies?.(et),et||Yr()},Qr=()=>{et||(Vr=new Promise(r=>Yr=r)),et++,t.monitorRunDependencies?.(et)},ka=async r=>{var a=await y(r);return new Uint8Array(a)},xa=r=>r,$n=async(r,a,d,g,m,b,v,S)=>{var _=a?qe.resolve(q.join2(r,a)):r;xa(`cp ${_}`),Qr();try{var I=d;typeof d=="string"&&(I=await ka(d)),I=await qt(I,_),S?.(),b||lt(r,a,I,g,m,v)}finally{Jr()}},_t=r=>{for(var a=0,d=0;d<r.length;++d){var g=r.codePointAt(d);g<=127?a++:g<=2047?a+=2:g<=65535?a+=3:(a+=4,d++)}return a},Xr=(r,a,d,g)=>{if(!(g>0))return 0;for(var m=d,b=d+g-1,v=0;v<r.length;++v){var S=r.codePointAt(v);if(S<=127){if(d>=b)break;a[d++]=S}else if(S<=2047){if(d+1>=b)break;a[d++]=192|S>>6,a[d++]=128|S&63}else if(S<=65535){if(d+2>=b)break;a[d++]=224|S>>12,a[d++]=128|S>>6&63,a[d++]=128|S&63}else{if(d+3>=b)break;a[d++]=240|S>>18,a[d++]=128|S>>12&63,a[d++]=128|S>>6&63,a[d++]=128|S&63,v++}}return a[d]=0,d-m},In=(r,a,d)=>{var g=d>0?d:_t(r)+1,m=new Array(g),b=Xr(r,m,0,m.length);return a&&(m.length=b),m},Zr=r=>(typeof r=="string"&&(r=In(r,!0)),r.subarray||(r=new Uint8Array(r)),r),Tn=(r,a)=>{var d=0;return r&&(d|=365),a&&(d|=146),d},Ra=r=>{if(typeof r!="string")return r;var a={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090},d=a[r];if(typeof d>"u")throw new Error(`Unknown file open mode: ${r}`);return d},eo=()=>{se()},N={ops_table:null,mount(r){return N.createNode(null,"/",16895,0)},createNode(r,a,d,g){if(u.isBlkdev(d)||u.isFIFO(d))throw new u.ErrnoError(63);N.ops_table||={dir:{node:{getattr:N.node_ops.getattr,setattr:N.node_ops.setattr,lookup:N.node_ops.lookup,mknod:N.node_ops.mknod,rename:N.node_ops.rename,unlink:N.node_ops.unlink,rmdir:N.node_ops.rmdir,readdir:N.node_ops.readdir,symlink:N.node_ops.symlink},stream:{llseek:N.stream_ops.llseek}},file:{node:{getattr:N.node_ops.getattr,setattr:N.node_ops.setattr},stream:{llseek:N.stream_ops.llseek,read:N.stream_ops.read,write:N.stream_ops.write,mmap:N.stream_ops.mmap,msync:N.stream_ops.msync}},link:{node:{getattr:N.node_ops.getattr,setattr:N.node_ops.setattr,readlink:N.node_ops.readlink},stream:{}},chrdev:{node:{getattr:N.node_ops.getattr,setattr:N.node_ops.setattr},stream:u.chrdev_stream_ops}};var m=u.createNode(r,a,d,g);return u.isDir(m.mode)?(m.node_ops=N.ops_table.dir.node,m.stream_ops=N.ops_table.dir.stream,m.contents={}):u.isFile(m.mode)?(m.node_ops=N.ops_table.file.node,m.stream_ops=N.ops_table.file.stream,m.usedBytes=0,m.contents=N.emptyFileContents??=new Uint8Array(0)):u.isLink(m.mode)?(m.node_ops=N.ops_table.link.node,m.stream_ops=N.ops_table.link.stream):u.isChrdev(m.mode)&&(m.node_ops=N.ops_table.chrdev.node,m.stream_ops=N.ops_table.chrdev.stream),m.atime=m.mtime=m.ctime=Date.now(),r&&(r.contents[a]=m,r.atime=r.mtime=r.ctime=m.atime),m},getFileDataAsTypedArray(r){return r.contents.subarray(0,r.usedBytes)},expandFileStorage(r,a){var d=r.contents.length;if(!(d>=a)){a=Math.max(a,d*(d<1048576?2:1.125)>>>0),d&&(a=Math.max(a,256));var g=N.getFileDataAsTypedArray(r);r.contents=new Uint8Array(a),r.contents.set(g)}},resizeFileStorage(r,a){if(r.usedBytes!=a){var d=r.contents;r.contents=new Uint8Array(a),r.contents.set(d.subarray(0,Math.min(a,r.usedBytes))),r.usedBytes=a}},node_ops:{getattr(r){var a={};return a.dev=u.isChrdev(r.mode)?r.id:1,a.ino=r.id,a.mode=r.mode,a.nlink=1,a.uid=0,a.gid=0,a.rdev=r.rdev,u.isDir(r.mode)?a.size=4096:u.isFile(r.mode)?a.size=r.usedBytes:u.isLink(r.mode)?a.size=r.link.length:a.size=0,a.atime=new Date(r.atime),a.mtime=new Date(r.mtime),a.ctime=new Date(r.ctime),a.blksize=4096,a.blocks=Math.ceil(a.size/a.blksize),a},setattr(r,a){for(let d of["mode","atime","mtime","ctime"])a[d]!=null&&(r[d]=a[d]);a.size!==void 0&&N.resizeFileStorage(r,a.size)},lookup(r,a){throw N.doesNotExistError||(N.doesNotExistError=new u.ErrnoError(44),N.doesNotExistError.stack="<generic error, no stack>"),N.doesNotExistError},mknod(r,a,d,g){return N.createNode(r,a,d,g)},rename(r,a,d){var g;try{g=u.lookupNode(a,d)}catch{}if(g&&u.isDir(r.mode))for(var m in g.contents)throw new u.ErrnoError(55);delete r.parent.contents[r.name],a.contents[d]=r,r.name=d,a.ctime=a.mtime=r.parent.ctime=r.parent.mtime=Date.now()},unlink(r,a){delete r.contents[a],r.ctime=r.mtime=Date.now()},rmdir(r,a){var d=u.lookupNode(r,a);for(var g in d.contents)throw new u.ErrnoError(55);delete r.contents[a],r.ctime=r.mtime=Date.now()},readdir(r){return[".","..",...Object.keys(r.contents)]},symlink(r,a,d){var g=N.createNode(r,a,41471,0);return g.link=d,g},readlink(r){if(!u.isLink(r.mode))throw new u.ErrnoError(28);return r.link}},stream_ops:{read(r,a,d,g,m){var b=r.node.contents;if(m>=r.node.usedBytes)return 0;var v=Math.min(r.node.usedBytes-m,g);return a.set(b.subarray(m,m+v),d),v},write(r,a,d,g,m,b){if(a.buffer===ce.buffer&&(b=!1),!g)return 0;var v=r.node;return v.mtime=v.ctime=Date.now(),b?(v.contents=a.subarray(d,d+g),v.usedBytes=g):!v.usedBytes&&!m?(v.contents=a.slice(d,d+g),v.usedBytes=g):(N.expandFileStorage(v,m+g),v.contents.set(a.subarray(d,d+g),m),v.usedBytes=Math.max(v.usedBytes,m+g)),g},llseek(r,a,d){var g=a;if(d===1?g+=r.position:d===2&&u.isFile(r.node.mode)&&(g+=r.node.usedBytes),g<0)throw new u.ErrnoError(28);return g},mmap(r,a,d,g,m){if(!u.isFile(r.node.mode))throw new u.ErrnoError(43);var b,v,S=r.node.contents;if(!(m&2)&&S.buffer===ce.buffer)v=!1,b=S.byteOffset;else{if(v=!0,b=eo(),!b)throw new u.ErrnoError(48);S&&((d>0||d+a<S.length)&&(S.subarray?S=S.subarray(d,d+a):S=S.slice(d,d+a)),ce.set(S,b))}return{ptr:b,allocated:v}},msync(r,a,d,g,m){return N.stream_ops.write(r,a,0,g,d,!1),0}}},Fn=[],Ca=()=>{if(!Fn.length){var r=null;if(s){var a=Buffer.alloc(256),d=0;try{d=k.readSync(process.stdin.fd,a,0,256)}catch(g){if(g.toString().includes("EOF"))d=0;else throw g}d>0&&(r=a.toString("utf-8",0,d))}else globalThis.window?.prompt&&(r=window.prompt("Input: "),r!==null&&(r+=`
`));if(!r)return null;Fn=In(r,!0)}return Fn.shift()},He={ttys:[],init(){},shutdown(){},register(r,a){He.ttys[r]={input:[],output:[],ops:a},u.registerDevice(r,He.stream_ops)},stream_ops:{open(r){var a=He.ttys[r.node.rdev];if(!a)throw new u.ErrnoError(43);r.tty=a,r.seekable=!1},close(r){r.tty.ops.fsync(r.tty)},fsync(r){r.tty.ops.fsync(r.tty)},read(r,a,d,g,m){if(!r.tty||!r.tty.ops.get_char)throw new u.ErrnoError(60);for(var b=0,v=0;v<g;v++){var S;try{S=r.tty.ops.get_char(r.tty)}catch{throw new u.ErrnoError(29)}if(S===void 0&&!b)throw new u.ErrnoError(6);if(S==null||(b++,a[d+v]=S,S===10))break}return b&&(r.node.atime=Date.now()),b},write(r,a,d,g,m){if(!r.tty||!r.tty.ops.put_char)throw new u.ErrnoError(60);try{for(var b=0;b<g;b++)r.tty.ops.put_char(r.tty,a[d+b])}catch{throw new u.ErrnoError(29)}return g&&(r.node.mtime=r.node.ctime=Date.now()),b}},default_tty_ops:{get_char(r){return Ca()},put_char(r,a){a===null||a===10?(A($e(r.output)),r.output=[]):a!=0&&r.output.push(a)},fsync(r){r.output?.length>0&&(A($e(r.output)),r.output=[])},ioctl_tcgets(r){return{c_iflag:25856,c_oflag:5,c_cflag:191,c_lflag:35387,c_cc:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},ioctl_tcsets(r,a,d){return 0},ioctl_tiocgwinsz(r){return[24,80]}},default_tty1_ops:{put_char(r,a){a===null||a===10?(P($e(r.output)),r.output=[]):a!=0&&r.output.push(a)},fsync(r){r.output?.length>0&&(P($e(r.output)),r.output=[])}}},Aa=()=>{if(s){var r=i("node:crypto");return a=>(r.randomFillSync(a),0)}return a=>(crypto.getRandomValues(a),0)},Bn=r=>(Bn=Aa())(r),u={root:null,mounts:[],devices:{},streams:[],nextInode:1,nameTable:[],currentPath:"/",initialized:!1,ignorePermissions:!0,syncFSRequests:0,ErrnoError:class{name="ErrnoError";constructor(r){this.errno=r}},FSStream:class{shared={};get object(){return this.node}set object(r){this.node=r}get isRead(){return(this.flags&2097155)!==1}get isWrite(){return(this.flags&2097155)!==0}get isAppend(){return this.flags&1024}get flags(){return this.shared.flags}set flags(r){this.shared.flags=r}get position(){return this.shared.position}set position(r){this.shared.position=r}},FSNode:class{node_ops={};stream_ops={};readMode=365;writeMode=146;mounted=null;constructor(r,a,d,g){r||(r=this),this.parent=r,this.mount=r.mount,this.id=u.nextInode++,this.name=a,this.mode=d,this.rdev=g,this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&this.readMode)===this.readMode}set read(r){r?this.mode|=this.readMode:this.mode&=~this.readMode}get write(){return(this.mode&this.writeMode)===this.writeMode}set write(r){r?this.mode|=this.writeMode:this.mode&=~this.writeMode}get isFolder(){return u.isDir(this.mode)}get isDevice(){return u.isChrdev(this.mode)}addListener(r,a=!1){var d={cb:r,exclusive:a},g=this.listeners??=new Set;return g.add(d),{listeners:g,entry:d}}notifyListeners(r){if(this.listeners){var a;for(var d of this.listeners)d.exclusive?(a||=[]).push(d):d.cb(r);if(a){var g=(this.exclTurn||0)%a.length;this.exclTurn=g+1,a[g].cb(r)}}}},lookupPath(r,a={}){if(!r)throw new u.ErrnoError(44);a.follow_mount??=!0,q.isAbs(r)||(r=u.cwd()+"/"+r);e:for(var d=0;d<40;d++){for(var g=r.split("/").filter(I=>!!I),m=u.root,b="/",v=0;v<g.length;v++){var S=v===g.length-1;if(S&&a.parent)break;if(g[v]!=="."){if(g[v]===".."){if(b=q.dirname(b),u.isRoot(m)){r=b+"/"+g.slice(v+1).join("/"),d--;continue e}else m=m.parent;continue}b=q.join2(b,g[v]);try{m=u.lookupNode(m,g[v])}catch(I){if(I?.errno===44&&S&&a.noent_okay)return{path:b};throw I}if(u.isMountpoint(m)&&(!S||a.follow_mount)&&(m=m.mounted.root),u.isLink(m.mode)&&(!S||a.follow)){if(!m.node_ops.readlink)throw new u.ErrnoError(52);var _=m.node_ops.readlink(m);q.isAbs(_)||(_=q.dirname(b)+"/"+_),r=_+"/"+g.slice(v+1).join("/");continue e}}}return{path:b,node:m}}throw new u.ErrnoError(32)},getPath(r){for(var a;;){if(u.isRoot(r)){var d=r.mount.mountpoint;return a?d[d.length-1]!=="/"?`${d}/${a}`:d+a:d}a=a?`${r.name}/${a}`:r.name,r=r.parent}},hashName(r,a){for(var d=0,g=0;g<a.length;g++)d=(d<<5)-d+a.charCodeAt(g)|0;return(r+d>>>0)%u.nameTable.length},hashAddNode(r){var a=u.hashName(r.parent.id,r.name);r.name_next=u.nameTable[a],u.nameTable[a]=r},hashRemoveNode(r){var a=u.hashName(r.parent.id,r.name);if(u.nameTable[a]===r)u.nameTable[a]=r.name_next;else for(var d=u.nameTable[a];d;){if(d.name_next===r){d.name_next=r.name_next;break}d=d.name_next}},lookupNode(r,a){var d=u.mayLookup(r);if(d)throw new u.ErrnoError(d);for(var g=u.hashName(r.id,a),m=u.nameTable[g];m;m=m.name_next){var b=m.name;if(m.parent.id===r.id&&b===a)return m}return u.lookup(r,a)},createNode(r,a,d,g){var m=new u.FSNode(r,a,d,g);return u.hashAddNode(m),m},destroyNode(r){u.hashRemoveNode(r)},isRoot(r){return r===r.parent},isMountpoint(r){return!!r.mounted},isFile(r){return(r&61440)===32768},isDir(r){return(r&61440)===16384},isLink(r){return(r&61440)===40960},isChrdev(r){return(r&61440)===8192},isBlkdev(r){return(r&61440)===24576},isFIFO(r){return(r&61440)===4096},isSocket(r){return(r&49152)===49152},flagsToPermissionString(r){var a=["r","w","rw"][r&3];return r&512&&(a+="w"),a},nodePermissions(r,a){return u.ignorePermissions?0:a.includes("r")&&!(r.mode&292)||a.includes("w")&&!(r.mode&146)||a.includes("x")&&!(r.mode&73)?2:0},mayLookup(r){if(!u.isDir(r.mode))return 54;var a=u.nodePermissions(r,"x");return a||(r.node_ops.lookup?0:2)},mayCreate(r,a){if(!u.isDir(r.mode))return 54;try{return u.lookupNode(r,a),20}catch{}return u.nodePermissions(r,"wx")},mayDelete(r,a,d){var g;try{g=u.lookupNode(r,a)}catch(b){return b.errno}var m=u.nodePermissions(r,"wx");if(m)return m;if(d){if(!u.isDir(g.mode))return 54;if(u.isRoot(g)||u.getPath(g)===u.cwd())return 10}else if(u.isDir(g.mode))return 31;return 0},mayOpen(r,a){if(!r)return 44;if(u.isLink(r.mode))return 32;var d=u.flagsToPermissionString(a);return u.isDir(r.mode)&&(d!=="r"||a&576)?31:u.nodePermissions(r,d)},checkOpExists(r,a){if(!r)throw new u.ErrnoError(a);return r},nextfd(){for(var r=0;r<=4096;r++)if(!u.streams[r])return r;throw new u.ErrnoError(33)},getStreamChecked(r){var a=u.getStream(r);if(!a)throw new u.ErrnoError(8);return a},getStream:r=>u.streams[r],createStream(r,a=-1){return r=Object.assign(new u.FSStream,r),a==-1&&(a=u.nextfd()),r.fd=a,u.streams[a]=r,r},closeStream(r){u.streams[r]=null},dupStream(r,a=-1){var d=u.createStream(r,a);return d.stream_ops?.dup?.(d),d},doSetAttr(r,a,d){var g=r?.stream_ops.setattr,m=g?r:a;g??=a.node_ops.setattr,u.checkOpExists(g,63);try{g(m,d)}catch(b){throw b instanceof RangeError?new u.ErrnoError(22):b}},chrdev_stream_ops:{open(r){var a=u.getDevice(r.node.rdev);r.stream_ops=a.stream_ops,r.stream_ops.open?.(r)},llseek(){throw new u.ErrnoError(70)}},major:r=>r>>8,minor:r=>r&255,makedev:(r,a)=>r<<8|a,registerDevice(r,a){u.devices[r]={stream_ops:a}},getDevice:r=>u.devices[r],getMounts(r){for(var a=[],d=[r];d.length;){var g=d.pop();a.push(g),d.push(...g.mounts)}return a},syncfs(r,a){typeof r=="function"&&(a=r,r=!1),u.syncFSRequests++,u.syncFSRequests>1&&P(`warning: ${u.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`);var d=u.getMounts(u.root.mount),g=0;function m(S){return u.syncFSRequests--,a(S)}function b(S){if(S)return b.errored?void 0:(b.errored=!0,m(S));++g>=d.length&&m(null)}for(var v of d)v.type.syncfs?v.type.syncfs(v,r,b):b(null)},mount(r,a,d){var g=d==="/",m=!d,b;if(g&&u.root)throw new u.ErrnoError(10);if(!g&&!m){var v=u.lookupPath(d,{follow_mount:!1});if(d=v.path,b=v.node,u.isMountpoint(b))throw new u.ErrnoError(10);if(!u.isDir(b.mode))throw new u.ErrnoError(54)}var S={type:r,opts:a,mountpoint:d,mounts:[]},_=r.mount(S);return _.mount=S,S.root=_,g?u.root=_:b&&(b.mounted=S,b.mount&&b.mount.mounts.push(S)),_},unmount(r){var a=u.lookupPath(r,{follow_mount:!1});if(!u.isMountpoint(a.node))throw new u.ErrnoError(28);var d=a.node,g=d.mounted,m=u.getMounts(g);for(var[b,v]of Object.entries(u.nameTable))for(;v;){var S=v.name_next;m.includes(v.mount)&&u.destroyNode(v),v=S}d.mounted=null;var _=d.mount.mounts.indexOf(g);d.mount.mounts.splice(_,1)},lookup(r,a){return r.node_ops.lookup(r,a)},mknod(r,a,d){var g=u.lookupPath(r,{parent:!0}),m=g.node,b=q.basename(r);if(!b)throw new u.ErrnoError(28);if(b==="."||b==="..")throw new u.ErrnoError(20);var v=u.mayCreate(m,b);if(v)throw new u.ErrnoError(v);if(!m.node_ops.mknod)throw new u.ErrnoError(63);return m.node_ops.mknod(m,b,a,d)},statfs(r){return u.statfsNode(u.lookupPath(r,{follow:!0}).node)},statfsStream(r){return u.statfsNode(r.node)},statfsNode(r){var a={bsize:4096,frsize:4096,blocks:1e6,bfree:5e5,bavail:5e5,files:u.nextInode,ffree:u.nextInode-1,fsid:42,flags:2,namelen:255};return r.node_ops.statfs&&Object.assign(a,r.node_ops.statfs(r.mount.opts.root)),a},create(r,a=438){return a&=4095,a|=32768,u.mknod(r,a,0)},mkdir(r,a=511){return a&=1023,a|=16384,u.mknod(r,a,0)},mkdirTree(r,a=511){var d=r.split("/"),g="";for(var m of d)if(m){(g||q.isAbs(r))&&(g+="/"),g+=m;try{u.mkdir(g,a)}catch(b){if(b.errno!=20)throw b}}},mkdev(r,a,d){return typeof d>"u"&&(d=a,a=438),a|=8192,u.mknod(r,a,d)},symlink(r,a){if(!qe.resolve(r))throw new u.ErrnoError(44);var d=u.lookupPath(a,{parent:!0}),g=d.node;if(!g)throw new u.ErrnoError(44);var m=q.basename(a),b=u.mayCreate(g,m);if(b)throw new u.ErrnoError(b);if(!g.node_ops.symlink)throw new u.ErrnoError(63);return g.node_ops.symlink(g,m,r)},link(r,a,d){var g=u.lookupPath(a,{parent:!0}),m=g.node;if(!m)throw new u.ErrnoError(44);var b=q.basename(a),v=u.mayCreate(m,b);if(v)throw new u.ErrnoError(v);if(!m.node_ops.link)throw new u.ErrnoError(34);return m.node_ops.link(m,b,r,d)},rename(r,a){var d=q.dirname(r),g=q.dirname(a),m=q.basename(r),b=q.basename(a),v,S,_;if(v=u.lookupPath(r,{parent:!0}),S=v.node,v=u.lookupPath(a,{parent:!0}),_=v.node,!S||!_)throw new u.ErrnoError(44);if(S.mount!==_.mount)throw new u.ErrnoError(75);var I=u.lookupNode(S,m),H=qe.relative(r,g);if(H.charAt(0)!==".")throw new u.ErrnoError(28);if(H=qe.relative(a,d),H.charAt(0)!==".")throw new u.ErrnoError(55);var W;try{W=u.lookupNode(_,b)}catch{}if(I!==W){var T=u.isDir(I.mode),B=u.mayDelete(S,m,T);if(B)throw new u.ErrnoError(B);if(B=W?u.mayDelete(_,b,T):u.mayCreate(_,b),B)throw new u.ErrnoError(B);if(!S.node_ops.rename)throw new u.ErrnoError(63);if(u.isMountpoint(I)||W&&u.isMountpoint(W))throw new u.ErrnoError(10);if(_!==S&&(B=u.nodePermissions(S,"w"),B))throw new u.ErrnoError(B);u.hashRemoveNode(I);try{S.node_ops.rename(I,_,b),W&&u.hashRemoveNode(W),I.parent=_}catch(ee){throw ee}finally{u.hashAddNode(I)}}},rmdir(r){var a=u.lookupPath(r,{parent:!0}),d=a.node,g=q.basename(r),m=u.lookupNode(d,g),b=u.mayDelete(d,g,!0);if(b)throw new u.ErrnoError(b);if(!d.node_ops.rmdir)throw new u.ErrnoError(63);if(u.isMountpoint(m))throw new u.ErrnoError(10);d.node_ops.rmdir(d,g),u.destroyNode(m)},readdir(r){var a=u.lookupPath(r,{follow:!0}),d=a.node,g=u.checkOpExists(d.node_ops.readdir,54);return g(d)},unlink(r){var a=u.lookupPath(r,{parent:!0}),d=a.node;if(!d)throw new u.ErrnoError(44);var g=q.basename(r),m=u.lookupNode(d,g),b=u.mayDelete(d,g,!1);if(b)throw new u.ErrnoError(b);if(!d.node_ops.unlink)throw new u.ErrnoError(63);if(u.isMountpoint(m))throw new u.ErrnoError(10);d.node_ops.unlink(d,g),u.destroyNode(m)},readlink(r){var a=u.lookupPath(r),d=a.node;if(!d)throw new u.ErrnoError(44);if(!d.node_ops.readlink)throw new u.ErrnoError(28);return d.node_ops.readlink(d)},stat(r,a=!1){var d=u.lookupPath(r,{follow:!a}),g=d.node,m=u.checkOpExists(g.node_ops.getattr,63);return m(g)},fstat(r){var a=u.getStreamChecked(r),d=a.node,g=a.stream_ops.getattr,m=g?a:d;return g??=d.node_ops.getattr,u.checkOpExists(g,63),g(m)},lstat(r){return u.stat(r,!0)},doChmod(r,a,d,g=!1){u.doSetAttr(r,a,{mode:d&4095|a.mode&-4096,ctime:Date.now(),dontFollow:g})},chmod(r,a,d=!1){var g;if(typeof r=="string"){var m=u.lookupPath(r,{follow:!d});g=m.node}else g=r;u.doChmod(null,g,a,d)},lchmod(r,a){u.chmod(r,a,!0)},fchmod(r,a){var d=u.getStreamChecked(r);u.doChmod(d,d.node,a,!1)},doChown(r,a,d=!1){u.doSetAttr(r,a,{timestamp:Date.now(),dontFollow:d})},chown(r,a,d,g=!1){var m;if(typeof r=="string"){var b=u.lookupPath(r,{follow:!g});m=b.node}else m=r;u.doChown(null,m,g)},lchown(r,a,d){u.chown(r,a,d,!0)},fchown(r,a,d){var g=u.getStreamChecked(r);u.doChown(g,g.node,!1)},doTruncate(r,a,d){if(u.isDir(a.mode))throw new u.ErrnoError(31);if(!u.isFile(a.mode))throw new u.ErrnoError(28);var g=u.nodePermissions(a,"w");if(g)throw new u.ErrnoError(g);u.doSetAttr(r,a,{size:d,timestamp:Date.now()})},truncate(r,a){if(a<0)throw new u.ErrnoError(28);var d;if(typeof r=="string"){var g=u.lookupPath(r,{follow:!0});d=g.node}else d=r;u.doTruncate(null,d,a)},ftruncate(r,a){var d=u.getStreamChecked(r);if(a<0||(d.flags&2097155)===0)throw new u.ErrnoError(28);u.doTruncate(d,d.node,a)},utime(r,a,d,g=!1){var m=u.lookupPath(r,{follow:!g});u.doSetAttr(null,m.node,{atime:a,mtime:d,dontFollow:g})},open(r,a,d=438){if(r==="")throw new u.ErrnoError(44);a=Ra(a),a&64?d=d&4095|32768:d=0;var g,m;typeof r=="object"?g=r:(m=r.endsWith("/"),{node:g,path:r}=u.lookupPath(r,{follow:!(a&131072),noent_okay:!0}));var b=!1;if(a&64)if(g){if(a&128)throw new u.ErrnoError(20)}else{if(m)throw new u.ErrnoError(31);g=u.mknod(r,d|511,0),b=!0}if(!g)throw new u.ErrnoError(44);if(u.isChrdev(g.mode)&&(a&=-513),a&65536&&!u.isDir(g.mode))throw new u.ErrnoError(54);if(!b){var v=u.mayOpen(g,a);if(v)throw new u.ErrnoError(v)}a&512&&!b&&u.truncate(g,0),a&=-131713;var S=u.createStream({node:g,path:u.getPath(g),flags:a,seekable:!0,position:0,stream_ops:g.stream_ops,ungotten:[],error:!1});return S.stream_ops.open&&S.stream_ops.open(S),b&&u.chmod(g,d&511),S},close(r){if(u.isClosed(r))throw new u.ErrnoError(8);r.getdents&&(r.getdents=null),r.node?.notifyListeners(32);try{r.stream_ops.close&&r.stream_ops.close(r)}catch(a){throw a}finally{u.closeStream(r.fd)}r.fd=null},isClosed(r){return r.fd===null},llseek(r,a,d){if(u.isClosed(r))throw new u.ErrnoError(8);if(!r.seekable||!r.stream_ops.llseek)throw new u.ErrnoError(70);if(d!=0&&d!=1&&d!=2)throw new u.ErrnoError(28);return r.position=r.stream_ops.llseek(r,a,d),r.ungotten=[],r.position},read(r,a,d,g,m){if(g<0||m<0)throw new u.ErrnoError(28);if(u.isClosed(r))throw new u.ErrnoError(8);if((r.flags&2097155)===1)throw new u.ErrnoError(8);if(u.isDir(r.node.mode))throw new u.ErrnoError(31);if(!r.stream_ops.read)throw new u.ErrnoError(28);var b=typeof m<"u";if(!b)m=r.position;else if(!r.seekable)throw new u.ErrnoError(70);var v=r.stream_ops.read(r,a,d,g,m);return b||(r.position+=v),v},write(r,a,d,g,m,b){if(g<0||m<0)throw new u.ErrnoError(28);if(u.isClosed(r))throw new u.ErrnoError(8);if((r.flags&2097155)===0)throw new u.ErrnoError(8);if(u.isDir(r.node.mode))throw new u.ErrnoError(31);if(!r.stream_ops.write)throw new u.ErrnoError(28);r.seekable&&r.flags&1024&&u.llseek(r,0,2);var v=typeof m<"u";if(!v)m=r.position;else if(!r.seekable)throw new u.ErrnoError(70);var S=r.stream_ops.write(r,a,d,g,m,b);return v||(r.position+=S),S},mmap(r,a,d,g,m){if(g&2&&!(m&2)&&(r.flags&2097155)!==2)throw new u.ErrnoError(2);if((r.flags&2097155)===1)throw new u.ErrnoError(2);if(!r.stream_ops.mmap)throw new u.ErrnoError(43);if(!a)throw new u.ErrnoError(28);return r.stream_ops.mmap(r,a,d,g,m)},msync(r,a,d,g,m){return r.stream_ops.msync?r.stream_ops.msync(r,a,d,g,m):0},ioctl(r,a,d){if(!r.stream_ops.ioctl)throw new u.ErrnoError(59);return r.stream_ops.ioctl(r,a,d)},readFile(r,a={}){a.flags??=0,a.encoding??="binary",a.encoding!=="utf8"&&a.encoding!=="binary"&&se(`Invalid encoding type "${a.encoding}"`);var d=u.open(r,a.flags),g=u.stat(r),m=g.size,b=new Uint8Array(m);return u.read(d,b,0,m,0),a.encoding==="utf8"&&(b=$e(b)),u.close(d),b},writeFile(r,a,d={}){d.flags??=577;var g=u.open(r,d.flags,d.mode);a=Zr(a),u.write(g,a,0,a.byteLength,void 0,d.canOwn),u.close(g)},cwd:()=>u.currentPath,chdir(r){var a=u.lookupPath(r,{follow:!0});if(a.node===null)throw new u.ErrnoError(44);if(!u.isDir(a.node.mode))throw new u.ErrnoError(54);var d=u.nodePermissions(a.node,"x");if(d)throw new u.ErrnoError(d);u.currentPath=a.path},createDefaultDirectories(){u.mkdir("/tmp"),u.mkdir("/home"),u.mkdir("/home/web_user")},createDefaultDevices(){u.mkdir("/dev"),u.registerDevice(u.makedev(1,3),{read:()=>0,write:(g,m,b,v)=>v,llseek:()=>0}),u.mkdev("/dev/null",u.makedev(1,3)),He.register(u.makedev(5,0),He.default_tty_ops),He.register(u.makedev(6,0),He.default_tty1_ops),u.mkdev("/dev/tty",u.makedev(5,0)),u.mkdev("/dev/tty1",u.makedev(6,0));var r=new Uint8Array(1024),a=0,d=()=>(a||(Bn(r),a=r.byteLength),r[--a]);u.createDevice("/dev","random",d),u.createDevice("/dev","urandom",d),u.mkdir("/dev/shm"),u.mkdir("/dev/shm/tmp")},createSpecialDirectories(){u.mkdir("/proc");var r=u.mkdir("/proc/self");u.mkdir("/proc/self/fd"),u.mount({mount(){var a=u.createNode(r,"fd",16895,73);return a.stream_ops={llseek:N.stream_ops.llseek},a.node_ops={lookup(d,g){var m=+g,b=u.getStreamChecked(m),v={parent:null,mount:{mountpoint:"fake"},node_ops:{readlink:()=>b.path},id:m+1};return v.parent=v,v},readdir(){return Array.from(u.streams.entries()).filter(([d,g])=>g).map(([d,g])=>d.toString())}},a}},{},"/proc/self/fd")},createStandardStreams(r,a,d){r?u.createDevice("/dev","stdin",r):u.symlink("/dev/tty","/dev/stdin"),a?u.createDevice("/dev","stdout",null,a):u.symlink("/dev/tty","/dev/stdout"),d?u.createDevice("/dev","stderr",null,d):u.symlink("/dev/tty1","/dev/stderr"),u.open("/dev/stdin",0),u.open("/dev/stdout",1),u.open("/dev/stderr",1)},staticInit(){u.nameTable.length=4096,u.mount(N,{},"/"),u.createDefaultDirectories(),u.createDefaultDevices(),u.createSpecialDirectories()},init(r,a,d){u.initialized=!0,r??=t.stdin,a??=t.stdout,d??=t.stderr,u.createStandardStreams(r,a,d)},quit(){u.initialized=!1;for(var r of u.streams)r&&u.close(r)},analyzePath(r,a=!1){try{var d=u.lookupPath(r,{follow:!a});r=d.path}catch{}var g={isRoot:!1,exists:!1,error:0,name:null,path:null,object:null,parentExists:!1,parentPath:null,parentObject:null};try{d=u.lookupPath(r,{parent:!0}),g.parentExists=!0,g.parentPath=d.path,g.parentObject=d.node,g.name=q.basename(r),d=u.lookupPath(r,{follow:!a}),g.exists=!0,g.path=d.path,g.object=d.node,g.name=d.node.name,g.isRoot=d.path==="/"}catch(m){g.error=m.errno}return g},createPath(r,a,d,g){r=typeof r=="string"?r:u.getPath(r);for(var m=a.split("/").reverse();m.length;){var b=m.pop();if(b){var v=q.join2(r,b);try{u.mkdir(v)}catch(S){if(S.errno!=20)throw S}r=v}}return v},createFile(r,a,d,g,m){var b=q.join2(typeof r=="string"?r:u.getPath(r),a),v=Tn(g,m);return u.create(b,v)},createDataFile(r,a,d,g,m,b){var v=a;r&&(r=typeof r=="string"?r:u.getPath(r),v=a?q.join2(r,a):r);var S=Tn(g,m),_=u.create(v,S);if(d){d=Zr(d),u.chmod(_,S|146);var I=u.open(_,577);u.write(I,d,0,d.length,0,b),u.close(I),u.chmod(_,S)}},createDevice(r,a,d,g){var m=q.join2(typeof r=="string"?r:u.getPath(r),a),b=Tn(!!d,!!g);u.createDevice.major??=64;var v=u.makedev(u.createDevice.major++,0);return u.registerDevice(v,{open(S){S.seekable=!1},close(S){g?.buffer?.length&&g(10)},read(S,_,I,H,W){for(var T=0,B=0;B<H;B++){var ee;try{ee=d()}catch{throw new u.ErrnoError(29)}if(ee===void 0&&!T)throw new u.ErrnoError(6);if(ee==null)break;T++,_[I+B]=ee}return T&&(S.node.atime=Date.now()),T},write(S,_,I,H,W){for(var T=0;T<H;T++)try{g(_[I+T])}catch{throw new u.ErrnoError(29)}return H&&(S.node.mtime=S.node.ctime=Date.now()),T}}),u.mkdev(m,b,v)},forceLoadFile(r){if(r.isDevice||r.isFolder||r.link||r.contents)return!0;if(globalThis.XMLHttpRequest)se("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.");else try{r.contents=w(r.url)}catch{throw new u.ErrnoError(29)}},createLazyFile(r,a,d,g,m){class b{lengthKnown=!1;chunks=[];get(T){if(!(T>this.length-1||T<0)){var B=T%this.chunkSize,ee=T/this.chunkSize|0;return this.getter(ee)[B]}}setDataGetter(T){this.getter=T}cacheLength(){var T=new XMLHttpRequest;T.open("HEAD",d,!1),T.send(null),T.status>=200&&T.status<300||T.status===304||se(`Couldn't load ${d}. Status: ${T.status}`);var B=Number(T.getResponseHeader("Content-length")),ee,Ce=(ee=T.getResponseHeader("Accept-Ranges"))&&ee==="bytes",Ke=(ee=T.getResponseHeader("Content-Encoding"))&&ee==="gzip",Re=1048576;Ce||(Re=B);var Ie=(De,ut)=>{De>ut&&se(`invalid range (${De}, ${ut}) or no bytes requested!`),ut>B-1&&se(`only ${B} bytes available! programmer error!`);var ue=new XMLHttpRequest;return ue.open("GET",d,!1),B!==Re&&ue.setRequestHeader("Range",`bytes=${De}-${ut}`),ue.responseType="arraybuffer",ue.overrideMimeType&&ue.overrideMimeType("text/plain; charset=x-user-defined"),ue.send(null),ue.status>=200&&ue.status<300||ue.status===304||se(`Couldn't load ${d}. Status: ${ue.status}`),ue.response!==void 0?new Uint8Array(ue.response||[]):In(ue.responseText??"",!0)},$t=this;$t.setDataGetter(De=>{var ut=De*Re,ue=(De+1)*Re-1;return ue=Math.min(ue,B-1),typeof $t.chunks[De]>"u"&&($t.chunks[De]=Ie(ut,ue)),typeof $t.chunks[De]>"u"&&se("doXHR failed!"),$t.chunks[De]}),(Ke||!B)&&(Re=B=1,B=this.getter(0).length,Re=B,A("LazyFiles on gzip forces download of the whole file when length is accessed")),this._length=B,this._chunkSize=Re,this.lengthKnown=!0}get length(){return this.lengthKnown||this.cacheLength(),this._length}get chunkSize(){return this.lengthKnown||this.cacheLength(),this._chunkSize}}if(globalThis.XMLHttpRequest){o||se("Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc");var v=new b,S={isDevice:!1,contents:v}}else S={isDevice:!1,url:d};var _=u.createFile(r,a,S,g,m);S.contents?_.contents=S.contents:S.url&&(_.contents=null,_.url=S.url),Object.defineProperties(_,{usedBytes:{get:function(){return this.contents.length}}});var I={};for(let[W,T]of Object.entries(_.stream_ops))I[W]=(...B)=>(u.forceLoadFile(_),T(...B));function H(W,T,B,ee,Ce){var Ke=W.node.contents;if(Ce>=Ke.length)return 0;var Re=Math.min(Ke.length-Ce,ee);if(Ke.slice)for(var Ie=0;Ie<Re;Ie++)T[B+Ie]=Ke[Ce+Ie];else for(Ie=0;Ie<Re;Ie++)T[B+Ie]=Ke.get(Ce+Ie);return Re}return I.read=(W,T,B,ee,Ce)=>(u.forceLoadFile(_),H(W,T,B,ee,Ce)),I.mmap=(W,T,B)=>{u.forceLoadFile(_);var ee=eo();if(!ee)throw new u.ErrnoError(48);return H(W,ce,ee,T,B),{ptr:ee,allocated:!0}},_.stream_ops=I,_}},F,Se,V,X={currentUmask:18,calculateAt(r,a,d=!1){if(q.isAbs(a))return a;var g;if(r===-100)g=u.cwd();else{var m=X.getStreamFromFD(r);g=m.path}if(a.length==0){if(!d)throw new u.ErrnoError(44);return g}return g+"/"+a},writeStat(r,a){V[r>>2]=a.dev,V[r+4>>2]=a.mode,V[r+8>>2]=a.nlink,V[r+12>>2]=a.uid,V[r+16>>2]=a.gid,V[r+20>>2]=a.rdev,Se[r+24>>3]=BigInt(a.size),F[r+32>>2]=4096,F[r+36>>2]=a.blocks;var d=a.atime.getTime(),g=a.mtime.getTime(),m=a.ctime.getTime();return Se[r+40>>3]=BigInt(Math.floor(d/1e3)),V[r+48>>2]=d%1e3*1e3*1e3,Se[r+56>>3]=BigInt(Math.floor(g/1e3)),V[r+64>>2]=g%1e3*1e3*1e3,Se[r+72>>3]=BigInt(Math.floor(m/1e3)),V[r+80>>2]=m%1e3*1e3*1e3,Se[r+88>>3]=BigInt(a.ino),0},writeStatFs(r,a){V[r+4>>2]=a.bsize,V[r+60>>2]=a.bsize,Se[r+8>>3]=BigInt(a.blocks),Se[r+16>>3]=BigInt(a.bfree),Se[r+24>>3]=BigInt(a.bavail),Se[r+32>>3]=BigInt(a.files),Se[r+40>>3]=BigInt(a.ffree),V[r+48>>2]=a.fsid,V[r+64>>2]=a.flags,V[r+56>>2]=a.namelen},doMsync(r,a,d,g,m){if(!u.isFile(a.node.mode))throw new u.ErrnoError(43);if(g&2)return 0;var b=te.subarray(r,r+d);u.msync(a,b,m,d,g)},getStreamFromFD(r){var a=u.getStreamChecked(r);return a},varargs:void 0,getStr(r){var a=we(r);return a}},Ht,Vt=()=>{var r=F[+X.varargs>>2];return X.varargs+=4,r},Ve=(r,a,d)=>Xr(r,te,a,d),to=0,Yt=r=>r<-9007199254740992||r>9007199254740992?NaN:Number(r),_a=[0,31,60,91,121,152,182,213,244,274,305,335],Pa=[0,31,59,90,120,151,181,212,243,273,304,334],Ea=r=>r%4===0&&(r%100!==0||r%400===0),no=r=>{var a=Ea(r.getFullYear()),d=a?_a:Pa,g=d[r.getMonth()]+r.getDate()-1;return g},ro=r=>{if(r instanceof At||r=="unwind")return O;c(1,r)},oo=()=>z||to>0,so=r=>{O=r,oo()||(t.onExit?.(r),D=!0),c(r,new At(r))},Ma=()=>{if(!oo())try{fo(O)}catch(r){ro(r)}},$a=(r,...a)=>{if(!D)try{return r(...a)}catch(d){ro(d)}finally{Ma()}},Pt=new Map,Dn=()=>performance.now(),Ia=r=>r>=0&&r<=3,io=()=>Date.now(),ao,Nn=[],Ta=(r,a)=>{Nn.length=0;for(var d;d=te[r++];){var g=d!=105;g&=d!=112,a+=g&&a%8?4:0,Nn.push(d==112?V[a>>2]:d==106?Se[a>>3]:d==105?F[a>>2]:ao[a>>3]),a+=g?8:4}return Nn},Fa=(r,a,d)=>{var g=Ta(a,d);return za[r](...g)},Ba=(r,a)=>Math.ceil(r/a)*a,Da=()=>2147483648,Na=r=>{var a=Jt.buffer.byteLength,d=(r-a+65535)/65536|0;try{return Jt.grow(d),oe(),1}catch{}},Ln={},La=()=>l,Et=()=>{if(!Et.strings){var r=(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:r,_:La()};for(var d in Ln)Ln[d]===void 0?delete a[d]:a[d]=Ln[d];var g=[];for(var d in a)g.push(`${d}=${a[d]}`);Et.strings=g}return Et.strings},Ua=(r,a,d,g)=>{for(var m=0,b=0;b<d;b++){var v=V[a>>2],S=V[a+4>>2];a+=8;try{var _=u.read(r,ce,v,S,g)}catch(I){if(m>0&&I instanceof u.ErrnoError&&(I.errno==6||I.errno==6))break;throw I}if(_<0)return-1;if(m+=_,_<S)break;typeof g<"u"&&(g+=_)}return m},Ga=(r,a,d,g)=>{if(d==1)return u.write(r,ce,V[a>>2],V[a+4>>2],g);for(var m=0,b=0,v=a;b<d;b++,v+=8)m+=V[v+4>>2];var S=new Uint8Array(m),_=0;for(b=0;b<d;b++,a+=8){var I=V[a>>2],H=V[a+4>>2];S.set(te.subarray(I,I+H),_),_+=H}return u.write(r,S,0,m,g)},lo=[],Oa=r=>{var a=lo[r];return a||(lo[r]=a=vo.get(r)),a},co=r=>{var a=t["_"+r];return a},uo=r=>yo(r),Wa=r=>{var a=_t(r)+1,d=uo(a);return Ve(r,d,a),d},Ka=(r,a)=>{ce.set(r,a)},po=(r,a,d,g)=>{var m={string:T=>{var B=0;return T!=null&&T!==0&&(B=Wa(T)),B},array:T=>{var B=uo(T.length);return Ka(T,B),B}};function b(T){return a==="string"?we(T):a==="boolean"?!!T:T}var v=co(r),S=[],_=0;if(g)for(var I=0;I<g.length;I++){var H=m[d[I]];H?(_||(_=Z()),S[I]=H(g[I])):S[I]=g[I]}var W=v(...S);return W=(function(T){return _&&G(_),b(T)})(W),W},dt=Vt,fo=r=>{O=r,so(r)};u.createPreloadedFile=(r,a,d,g,m,b,v,S,_,I)=>{$n(r,a,d,g,m,S,_,I).then(b).catch(v)},u.preloadFile=$n,u.staticInit(),t.noExitRuntime&&(z=t.noExitRuntime),t.print&&(A=t.print),t.printErr&&(P=t.printErr),t.arguments&&t.arguments,t.thisProgram&&(l=t.thisProgram);var ct=t.preInit;if(ct)for(typeof ct=="function"&&(t.preInit=ct=[ct]);ct.length>0;)ct.shift()();t.addRunDependency=Qr,t.removeRunDependency=Jr,t.ccall=po,t.cwrap=(r,a,d,g)=>{var m=!d||d.every(v=>v==="number"||v==="boolean"),b=a!=="string";return b&&m&&!g?co(r):(...v)=>po(r,a,d,v)},t.UTF8ToString=we,t.stringToUTF8=Ve,t.lengthBytesUTF8=_t,t.FS_preloadFile=$n,t.FS_unlink=(...r)=>u.unlink(...r),t.FS_createPath=(...r)=>u.createPath(...r),t.FS_createDevice=(...r)=>u.createDevice(...r),t.FS=u,t.FS_createDataFile=lt,t.FS_createLazyFile=(...r)=>u.createLazyFile(...r);var za={178649:(r,a)=>{t.onProtoStdout&&t.onProtoStdout(we(r,a))},178727:()=>{t.onMeasureTick&&t.onMeasureTick()}},go,mo,ho,yo,bo,Jt,vo;function ja(r){t._lua_checkstack=r.O,t._lua_xmove=r.P,t._lua_atpanic=r.Q,t._lua_version=r.R,t._lua_absindex=r.S,t._lua_gettop=r.T,t._lua_settop=r.U,t._lua_remove=r.V,t._lua_insert=r.W,t._lua_replace=r.X,t._lua_copy=r.Y,t._lua_pushvalue=r.Z,t._lua_type=r._,t._lua_typename=r.$,t._lua_iscfunction=r.aa,t._lua_isnumber=r.ba,t._lua_isstring=r.ca,t._lua_isuserdata=r.da,t._lua_rawequal=r.ea,t._lua_arith=r.fa,t._lua_compare=r.ga,t._lua_tonumberx=r.ha,t._lua_tointegerx=r.ia,t._lua_tounsignedx=r.ja,t._lua_toboolean=r.ka,t._lua_tolstring=r.la,t._lua_rawlen=r.ma,t._lua_tocfunction=r.na,t._lua_touserdata=r.oa,t._lua_tothread=r.pa,t._lua_topointer=r.qa,t._lua_pushnil=r.ra,t._lua_pushnumber=r.sa,t._lua_pushinteger=r.ta,t._lua_pushunsigned=r.ua,t._lua_pushlstring=r.va,t._lua_pushstring=r.wa,t._lua_pushvfstring=r.xa,t._lua_pushfstring=r.ya,t._lua_pushcclosure=r.za,t._lua_pushboolean=r.Aa,t._lua_pushlightuserdata=r.Ba,t._lua_pushthread=r.Ca,t._lua_getglobal=r.Da,t._lua_gettable=r.Ea,t._lua_getfield=r.Fa,t._lua_rawget=r.Ga,t._lua_rawgeti=r.Ha,t._lua_rawgetp=r.Ia,t._lua_createtable=r.Ja,t._lua_getmetatable=r.Ka,t._lua_getuservalue=r.La,t._lua_setglobal=r.Ma,t._lua_settable=r.Na,t._lua_setfield=r.Oa,t._lua_rawset=r.Pa,t._lua_rawseti=r.Qa,t._lua_rawsetp=r.Ra,t._lua_setmetatable=r.Sa,t._lua_setuservalue=r.Ta,t._lua_getctx=r.Ua,t._lua_callk=r.Va,t._lua_pcallk=r.Wa,t._lua_load=r.Xa,t._lua_dump=r.Ya,t._lua_status=r.Za,t._lua_gc=r._a,t._lua_error=r.$a,t._lua_next=r.ab,t._lua_concat=r.bb,t._lua_len=r.cb,t._lua_getallocf=r.db,t._lua_setallocf=r.eb,t._lua_newuserdata=r.fb,t._lua_getupvalue=r.gb,t._lua_setupvalue=r.hb,t._lua_upvalueid=r.ib,t._lua_upvaluejoin=r.jb,t._luaL_traceback=r.kb,t._lua_getstack=r.lb,t._lua_getinfo=r.mb,t._luaL_argerror=r.nb,t._luaL_error=r.ob,t._luaL_where=r.pb,t._luaL_fileresult=r.qb,t._luaL_execresult=r.rb,t._luaL_newmetatable=r.sb,t._luaL_setmetatable=r.tb,t._luaL_testudata=r.ub,t._luaL_checkudata=r.vb,t._luaL_checkoption=r.wb,t._luaL_optlstring=r.xb,t._luaL_checklstring=r.yb,t._luaL_checkstack=r.zb,t._luaL_checktype=r.Ab,t._luaL_checkany=r.Bb,t._luaL_checknumber=r.Cb,t._luaL_optnumber=r.Db,t._luaL_checkinteger=r.Eb,t._luaL_checkunsigned=r.Fb,t._luaL_optinteger=r.Gb,t._luaL_optunsigned=r.Hb,t._luaL_prepbuffsize=r.Ib,t._luaL_addlstring=r.Jb,t._luaL_addstring=r.Kb,t._luaL_pushresult=r.Lb,t._luaL_pushresultsize=r.Mb,t._luaL_addvalue=r.Nb,t._luaL_buffinit=r.Ob,t._luaL_buffinitsize=r.Pb,t._luaL_ref=r.Qb,t._luaL_unref=r.Rb,t._luaL_loadfilex=r.Sb,t._luaL_loadbufferx=r.Tb,t._luaL_loadstring=r.Ub,t._luaL_getmetafield=r.Vb,t._luaL_callmeta=r.Wb,t._luaL_len=r.Xb,t._luaL_tolstring=r.Yb,t._luaL_setfuncs=r.Zb,t._luaL_checkversion_=r._b,t._luaL_getsubtable=r.$b,t._luaL_requiref=r.ac,t._luaL_gsub=r.bc,t._luaL_newstate=r.cc,t._lua_newstate=r.dc,t._free=r.ec,t._luaopen_base=r.fc,t._luaopen_bit32=r.gc,t._luaopen_coroutine=r.hc,t._lua_newthread=r.ic,t._lua_resume=r.jc,t._lua_yieldk=r.kc,t._luaopen_debug=r.lc,t._lua_gethookmask=r.mc,t._lua_gethook=r.nc,t._lua_gethookcount=r.oc,t._lua_getlocal=r.pc,t._lua_sethook=r.qc,t._lua_setlocal=r.rc,t._luaL_openlibs=r.sc,t._luaopen_package=r.tc,t._luaopen_table=r.uc,t._luaopen_io=r.vc,t._luaopen_os=r.wc,t._luaopen_string=r.xc,t._luaopen_math=r.yc,t._lua_close=r.zc,t._luaopen_utf8=r.Ac,t._malloc=r.Bc,t._wasm_engine_init=r.Cc,t._wasm_engine_send_line=r.Dc,t._wasm_engine_destroy=r.Ec,t._emscripten_builtin_malloc=r.Gc,go=r.Hc,t.___libc_malloc=r.Ic,t._strndup=r.Jc,t.__ZdaPv=r.Kc,t.__ZdaPvm=r.Lc,t.__ZdlPv=r.Mc,t.__ZdlPvm=r.Nc,t.__Znam=r.Oc,t.__ZnamSt11align_val_t=r.Pc,t.__Znwm=r.Qc,t.__ZnwmSt11align_val_t=r.Rc,t.___libc_calloc=r.Sc,t.___libc_free=r.Tc,t.___libc_realloc=r.Uc,t._emscripten_builtin_calloc=r.Vc,t._emscripten_builtin_free=r.Wc,t._emscripten_builtin_realloc=r.Xc,t._free_aligned_sized=r.Yc,t._free_sized=r.Zc,t._malloc_size=r._c,t._malloc_usable_size=r.$c,t._reallocf=r.ad,mo=r.bd,ho=r.cd,yo=r.dd,bo=r.ed,Jt=r.M,vo=r.Fc}var qa={b:(r,a,d,g)=>se(`Assertion failed: ${we(r)}, at: `+[a?we(a):"unknown filename",d,g?we(g):"unknown function"]),n:function(r){try{return r=X.getStr(r),u.chdir(r),0}catch(a){if(typeof u>"u"||a.name!=="ErrnoError")throw a;return-a.errno}},H:function(r,a,d){try{if(r===a||d&-524289)return-28;var g=X.getStreamFromFD(r);if(a<0||a>=4096)return-8;var m=u.getStream(a);m&&u.close(m);var b=u.dupStream(g,a);return d&524288&&(b.flags|=524288),b.fd}catch(v){if(typeof u>"u"||v.name!=="ErrnoError")throw v;return-v.errno}},e:function(r,a,d){X.varargs=d;try{var g=X.getStreamFromFD(r);switch(a){case 0:var m=Vt();if(m<0)return-28;for(;u.streams[m];)m++;var b;return b=u.dupStream(g,m),b.fd;case 1:case 2:return 0;case 3:return g.flags;case 4:return m=Vt(),g.flags=g.flags&-289793|m&289792,0;case 12:return m=dt(),Ht[m+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(v){if(typeof u>"u"||v.name!=="ErrnoError")throw v;return-v.errno}},g:()=>0,i:()=>0,h:()=>0,j:()=>0,K:function(r,a,d){X.varargs=d;try{var g=X.getStreamFromFD(r);switch(a){case 21509:return g.tty?0:-59;case 21505:if(!g.tty)return-59;if(g.tty.ops.ioctl_tcgets){var m=g.tty.ops.ioctl_tcgets(g),b=dt();F[b>>2]=m.c_iflag||0,F[b+4>>2]=m.c_oflag||0,F[b+8>>2]=m.c_cflag||0,F[b+12>>2]=m.c_lflag||0;for(var v=0;v<32;v++)ce[b+v+17]=m.c_cc[v]||0;return 0}return 0;case 21510:case 21511:case 21512:return g.tty?0:-59;case 21506:case 21507:case 21508:if(!g.tty)return-59;if(g.tty.ops.ioctl_tcsets){b=dt();var S=F[b>>2],_=F[b+4>>2],I=F[b+8>>2],H=F[b+12>>2],W=[];for(v=0;v<32;v++)W.push(ce[b+v+17]);return g.tty.ops.ioctl_tcsets(g.tty,a,{c_iflag:S,c_oflag:_,c_cflag:I,c_lflag:H,c_cc:W})}return 0;case 21519:return g.tty?(b=dt(),F[b>>2]=0,0):-59;case 21520:return g.tty?-28:-59;case 21537:case 21531:return b=dt(),u.ioctl(g,a,b);case 21523:if(!g.tty)return-59;if(g.tty.ops.ioctl_tiocgwinsz){var T=g.tty.ops.ioctl_tiocgwinsz(g.tty);b=dt(),Ht[b>>1]=T[0],Ht[b+2>>1]=T[1]}return 0;case 21524:return g.tty?0:-59;case 21515:return g.tty?0:-59;default:return-28}}catch(B){if(typeof u>"u"||B.name!=="ErrnoError")throw B;return-B.errno}},f:function(r,a,d,g){X.varargs=g;try{a=X.getStr(a),a=X.calculateAt(r,a);var m=g?Vt():0;return d&64&&(m&=~X.currentUmask),u.open(a,d,m).fd}catch(b){if(typeof u>"u"||b.name!=="ErrnoError")throw b;return-b.errno}},u:function(r,a,d,g){try{if(a=X.getStr(a),a=X.calculateAt(r,a),g<=0)return-28;var m=u.readlink(a),b=Math.min(g,_t(m)),v=ce[d+b];return Ve(m,d,g+1),ce[d+b]=v,b}catch(S){if(typeof u>"u"||S.name!=="ErrnoError")throw S;return-S.errno}},w:function(r,a,d,g){try{return a=X.getStr(a),g=X.getStr(g),a=X.calculateAt(r,a),g=X.calculateAt(d,g),u.rename(a,g),0}catch(m){if(typeof u>"u"||m.name!=="ErrnoError")throw m;return-m.errno}},x:function(r){try{return r=X.getStr(r),u.rmdir(r),0}catch(a){if(typeof u>"u"||a.name!=="ErrnoError")throw a;return-a.errno}},k:function(r,a,d){try{if(a=X.getStr(a),a=X.calculateAt(r,a),!d)u.unlink(a);else if(d===512)u.rmdir(a);else return-28;return 0}catch(g){if(typeof u>"u"||g.name!=="ErrnoError")throw g;return-g.errno}},o:()=>se(""),z:()=>{z=!1,to=0},v:r=>{if(s){if(!r)return 1;var a=we(r);if(!a.length)return 0;var d=i("node:child_process"),g=d.spawnSync(a,[],{shell:!0,stdio:"inherit"}),m=(b,v)=>b<<8|v;return g.status===null?m(0,(b=>{switch(b){case"SIGHUP":return 1;case"SIGQUIT":return 3;case"SIGFPE":return 8;case"SIGKILL":return 9;case"SIGALRM":return 14;case"SIGTERM":return 15;default:return 2}})(g.signal)):m(g.status,0)}return r?-52:0},q:()=>{throw new j},A:function(r,a){r=Yt(r);var d=new Date(r*1e3);if(isNaN(d.getTime()))return 1;F[a>>2]=d.getUTCSeconds(),F[a+4>>2]=d.getUTCMinutes(),F[a+8>>2]=d.getUTCHours(),F[a+12>>2]=d.getUTCDate(),F[a+16>>2]=d.getUTCMonth(),F[a+20>>2]=d.getUTCFullYear()-1900,F[a+24>>2]=d.getUTCDay();var g=Date.UTC(d.getUTCFullYear(),0,1,0,0,0,0),m=(d.getTime()-g)/864e5|0;return F[a+28>>2]=m,0},B:function(r,a){r=Yt(r);var d=new Date(r*1e3);if(isNaN(d.getTime()))return 1;F[a>>2]=d.getSeconds(),F[a+4>>2]=d.getMinutes(),F[a+8>>2]=d.getHours(),F[a+12>>2]=d.getDate(),F[a+16>>2]=d.getMonth(),F[a+20>>2]=d.getFullYear()-1900,F[a+24>>2]=d.getDay();var g=no(d)|0;F[a+28>>2]=g,F[a+36>>2]=-d.getTimezoneOffset()*60;var m=new Date(d.getFullYear(),0,1),b=new Date(d.getFullYear(),6,1).getTimezoneOffset(),v=m.getTimezoneOffset(),S=(b!=v&&d.getTimezoneOffset()==Math.min(v,b))|0;return F[a+32>>2]=S,0},C:function(r){var a=(()=>{var d=new Date(F[r+20>>2]+1900,F[r+16>>2],F[r+12>>2],F[r+8>>2],F[r+4>>2],F[r>>2],0);if(isNaN(d.getTime()))return-1;var g=F[r+32>>2],m=d.getTimezoneOffset(),b=new Date(d.getFullYear(),0,1),v=new Date(d.getFullYear(),6,1).getTimezoneOffset(),S=b.getTimezoneOffset(),_=Math.min(S,v);if(g<0)g=+(v!=S&&_==m);else if(g>0!=(_==m)){var I=Math.max(S,v),H=g>0?_:I;if(d.setTime(d.getTime()+6e4*(H-m)),isNaN(d.getTime()))return-1}F[r+32>>2]=g,F[r+24>>2]=d.getDay();var W=no(d)|0;return F[r+28>>2]=W,F[r>>2]=d.getSeconds(),F[r+4>>2]=d.getMinutes(),F[r+8>>2]=d.getHours(),F[r+12>>2]=d.getDate(),F[r+16>>2]=d.getMonth(),F[r+20>>2]=d.getYear(),d.getTime()/1e3})();return BigInt(a)},r:(r,a)=>{if(Pt.has(r)&&(clearTimeout(Pt.get(r)),Pt.delete(r)),!a)return 0;var d=setTimeout(()=>{Pt.delete(r),$a(go,r,Dn())},a);return Pt.set(r,d),0},D:(r,a,d,g)=>{var m=new Date().getFullYear(),b=new Date(m,0,1),v=new Date(m,6,1),S=b.getTimezoneOffset(),_=v.getTimezoneOffset(),I=Math.max(S,_);V[r>>2]=I*60,F[a>>2]=+(S!=_);var H=B=>{var ee=B>=0?"-":"+",Ce=Math.abs(B),Ke=String(Math.floor(Ce/60)).padStart(2,"0"),Re=String(Ce%60).padStart(2,"0");return`UTC${ee}${Ke}${Re}`},W=H(S),T=H(_);_<S?(Ve(W,d,17),Ve(T,g,17)):(Ve(W,g,17),Ve(T,d,17))},m:function(r,a,d){if(a=Yt(a),!Ia(r))return 28;var g;r===0?g=io():g=Dn();var m=Math.round(g*1e6);return Se[d>>3]=BigInt(m),0},l:(r,a,d)=>Fa(r,a,d),c:io,a:Dn,s:r=>{var a=te.length;r>>>=0;var d=Da();if(r>d)return!1;for(var g=1;g<=4;g*=2){var m=a*(1+.2/g);m=Math.min(m,r+100663296);var b=Math.min(d,Ba(Math.max(r,m),65536)),v=Na(b);if(v)return!0}return!1},F:(r,a)=>{var d=0,g=0;for(var m of Et()){var b=a+d;V[r+g>>2]=b,d+=Ve(m,b,1/0)+1,g+=4}return 0},G:(r,a)=>{var d=Et();V[r>>2]=d.length;var g=0;for(var m of d)g+=_t(m)+1;return V[a>>2]=g,0},L:fo,d:function(r){try{var a=X.getStreamFromFD(r);return u.close(a),0}catch(d){if(typeof u>"u"||d.name!=="ErrnoError")throw d;return d.errno}},J:function(r,a,d,g){try{var m=X.getStreamFromFD(r),b=Ua(m,a,d);return V[g>>2]=b,0}catch(v){if(typeof u>"u"||v.name!=="ErrnoError")throw v;return v.errno}},E:function(r,a,d,g){a=Yt(a);try{if(isNaN(a))return 22;var m=X.getStreamFromFD(r);return u.llseek(m,a,d),Se[g>>3]=BigInt(m.position),m.getdents&&!a&&d===0&&(m.getdents=null),0}catch(b){if(typeof u>"u"||b.name!=="ErrnoError")throw b;return b.errno}},I:function(r,a,d,g){try{var m=X.getStreamFromFD(r),b=Ga(m,a,d);return V[g>>2]=b,0}catch(v){if(typeof u>"u"||v.name!=="ErrnoError")throw v;return v.errno}},p:function(r,a,d){var g=Z();try{Oa(r)(a,d)}catch(m){if(G(g),!(m instanceof M))throw m;mo(1,0)}},y:so,t:(r,a)=>Bn(te.subarray(r,r+a))},Mt;return Mt=await(async function(){function r(m){return Mt=m.exports,ja(Mt),oe(),Mt}var a=ve(),d=t.instantiateWasm;if(d)return new Promise(m=>{d(a,(b,v)=>{m(r(b))})});xe??=R();var g=await We(void 0,xe,a);return g.module,r(g.instance)})(),await(async function(){le(),et&&await Sa();var r=t.setStatus;r&&(r("Running..."),await new Promise(a=>setTimeout(a,1)),setTimeout(r,1,"")),!D&&(de(),t.onRuntimeInitialized?.(),he())})(),t}var ua=Kp;x();x();var fe=class extends Error{code;data;constructor(t,n,o){super(n),this.name="EngineError",this.code=t,this.data=o}};function zp(e){if(e===null||typeof e!="object"||!("buildId"in e))return{has:!1,value:void 0};let t=e.buildId;return{has:t!==void 0,value:t}}function jp(e){if(e===null||typeof e!="object")return{};let{buildId:t,...n}=e,o=n.sets!==null&&typeof n.sets=="object"?{...n,sets:{...n.sets}}:{...n};return typeof o.xml=="string"&&(o.xml=rt(o.xml)),o}function qp(e){if(e===null||typeof e!="object")return;let t=e.xml;if(typeof t!="string")return;let n;try{n=ke(t)}catch(o){if(o instanceof pe){xs(t);return}throw o}Dt(n)}var Hp=new Set(["FullDPS","CombinedDPS","TotalDPS"]),Rn=class{createLuaEngine;wasmBinary;vfsEntries;isCancelled;onBootProgress;onLoadProgress;onMeasureProgress;onMeasureStep;mod=null;alive=!1;isShutdown=!1;nextId=0;nextBuildId=0;loadedBuildId=null;builds=new Map;queue=Promise.resolve();stderrTail="";stdoutCarry="";pendingResponses=new Map;peakMemoryBytes=0;loadCount=0;measureActive=!1;measureDone=0;measureTotal=0;constructor(t){this.createLuaEngine=t.createLuaEngine,this.wasmBinary=t.wasmBinary,this.vfsEntries=t.vfsEntries,this.isCancelled=t.isCancelled??(()=>!1),this.onBootProgress=t.onBootProgress,this.onLoadProgress=t.onLoadProgress,this.onMeasureProgress=t.onMeasureProgress,this.onMeasureStep=t.onMeasureStep}get pid(){return-1}recordMemory(){if(this.mod){let t=this.mod.HEAP8.buffer.byteLength;t>this.peakMemoryBytes&&(this.peakMemoryBytes=t)}}get isAlive(){return this.alive&&this.mod!==null&&!this.isShutdown}get memoryBytes(){return this.mod?this.mod.HEAP8.buffer.byteLength:0}beginRun(){this.loadCount=0,this.measureActive=!1,this.measureDone=0,this.measureTotal=0,this.builds.clear(),this.loadedBuildId=null,this.pendingResponses.clear()}async boot(){if(this.alive&&this.mod)return;this.onBootProgress?.(0,3),this.stderrTail="",this.stdoutCarry="",this.pendingResponses.clear();let t=()=>{},n=new Promise((p,f)=>{t=f}),o=this.createLuaEngine({wasmBinary:this.wasmBinary,instantiateWasm:(p,f)=>(WebAssembly.instantiate(this.wasmBinary,p).then(h=>f(h.instance,h.module),t),{}),print:p=>{this.stderrTail=`${this.stderrTail}${p}
`.slice(-4e3)},printErr:p=>{this.stderrTail=`${this.stderrTail}${p}
`.slice(-4e3)}});o.catch(()=>{});let s=await Promise.race([o,n]);s.onProtoStdout=p=>{this.stdoutCarry+=p;let f=this.stdoutCarry.indexOf(`
`);for(;f!==-1;){let h=this.stdoutCarry.slice(0,f).replace(/\r$/,"");this.stdoutCarry=this.stdoutCarry.slice(f+1);try{let y=JSON.parse(h);y&&typeof y=="object"&&typeof y.id=="number"&&this.pendingResponses.set(y.id,{id:y.id,result:y.result,error:y.error})}catch{}f=this.stdoutCarry.indexOf(`
`)}},s.onMeasureTick=()=>{this.recordMemory(),this.measureActive&&(this.measureDone+=1,this.measureDone>this.measureTotal&&(this.measureTotal=this.measureDone),this.onMeasureProgress?.(this.measureDone,this.measureTotal))},this.mod=s,this.recordMemory(),this.onBootProgress?.(1,3);let i=new Set(["/"]),l=p=>{i.has(p)||(s.FS.mkdirTree(p),i.add(p))};l("/runtime"),l("/pob2/src");for(let[p,f]of this.vfsEntries){let h=p.lastIndexOf("/");h>0&&l(p.slice(0,h)),s.FS.writeFile(p,f)}this.recordMemory(),this.onBootProgress?.(2,3);let c=s.ccall("wasm_engine_init","number",["string","string","string","string","string"],["/app/prelude.lua","/app/lua/bridge.lua","/pob2","/runtime","/pob2/src"]);if(this.recordMemory(),c!==0)throw this.alive=!1,new fe(-32001,`WASM engine failed to initialize (rc=${c})
${this.stderrTail.slice(-2e3)}`);this.alive=!0,this.loadedBuildId=null,this.onBootProgress?.(3,3)}async ready(){await this.boot()}kill(){if(this.isShutdown=!0,this.alive=!1,this.loadedBuildId=null,this.mod){try{this.mod._wasm_engine_destroy()}catch{}this.mod=null}}sendRaw(t,n,o=!1){if(this.isCancelled()&&!o)return Promise.reject(new fe(-32001,"cancelled"));if(this.isShutdown&&!o)return Promise.reject(new fe(-32001,"engine has been shut down"));if(!this.alive||!this.mod)return Promise.reject(new fe(-32001,`engine is not running
${this.stderrTail.slice(-2e3)}`));let s=++this.nextId,i=JSON.stringify({jsonrpc:"2.0",id:s,method:t,params:n}),l=this.mod,c=l.lengthBytesUTF8(i),p=l._malloc(c+1);if(!p)return Promise.reject(new fe(-32003,"WASM malloc failed for request payload"));let f,h=t==="comparePower";h&&(this.measureActive=!0);try{l.stringToUTF8(i,p,c+1),f=l._wasm_engine_send_line(p,c)}catch(w){this.alive=!1,this.loadedBuildId=null;let k=w instanceof Error?w.message:String(w),A=/memory|oom|out of bounds|allocation/i.test(k);return Promise.reject(new fe(A?-32003:-32001,`WASM trap during ${t}: ${k}
${this.stderrTail.slice(-2e3)}`))}finally{h&&(this.measureActive=!1),l._free(p),this.recordMemory()}let y=this.pendingResponses.get(s);if(this.pendingResponses.delete(s),f===1)this.alive=!1,this.loadedBuildId=null;else if(f<0)return this.alive=!1,this.loadedBuildId=null,Promise.reject(new fe(-32001,`WASM engine crashed during ${t} (rc=${f})
${this.stderrTail.slice(-2e3)}`));if(!y)return Promise.reject(new fe(-32001,`WASM engine produced no response for ${t} (id=${s})
${this.stderrTail.slice(-2e3)}`));if(y.error){let w=y.error.data;w!==null&&typeof w=="object"&&w.rollbackFailed===!0&&(this.loadedBuildId=null);let k=y.error.code===-32e3?`${y.error.message}
--- stderr tail ---
${this.stderrTail.slice(-2e3)}`:`${y.error.code}: ${y.error.message}`;return Promise.reject(new fe(y.error.code,k,w))}return Promise.resolve(y.result)}call(t,n){let o=this.queue.then(()=>this.callUnlocked(t,n));return this.queue=o.catch(()=>{}),o}async loadBuild(t){this.alive||await this.boot();let n=jp(t);this.loadedBuildId=null,this.loadCount+=1,this.onLoadProgress?.(Math.min(this.loadCount,3),3);let o=await this.sendRaw("load",n),s=++this.nextBuildId;return this.builds.set(s,n),this.alive&&(this.loadedBuildId=s),{...o,buildId:s}}async ensureBuildLoaded(t){if(typeof t!="number"||!this.builds.has(t))throw new fe(-32001,`unknown buildId ${String(t)}`);this.alive||await this.boot(),this.loadedBuildId!==t&&(this.loadedBuildId=null,await this.sendRaw("load",this.builds.get(t)),this.alive&&(this.loadedBuildId=t))}async callUnlocked(t,n){if(this.isCancelled())throw new fe(-32001,"cancelled");if(this.isShutdown)throw new fe(-32001,"engine has been shut down");if(qp(n),t==="load")return this.loadBuild(n);let{has:o,value:s}=zp(n);if(o?await this.ensureBuildLoaded(s):this.alive||await this.boot(),t==="loopMeasure"){let l=n?.units,c=Array.isArray(l)?l.length:0;c>0&&(this.measureTotal+=c,this.onMeasureProgress?.(this.measureDone,this.measureTotal),this.onMeasureStep?.("loop",c));let p=await this.sendRaw(t,n);return c>0&&(this.measureDone=Math.min(this.measureTotal,this.measureDone+c),this.onMeasureProgress?.(this.measureDone,this.measureTotal)),p}t==="compareCandidates"&&this.onMeasureStep?.("candidates",0);let i=await this.sendRaw(t,n);if(t==="compareCandidates"&&i&&typeof i=="object"){let l=i.candidates,c=i.sidebar,p=Array.isArray(l)?l.filter(y=>y.evaluated).length:0,h=Array.isArray(c)&&c.some(y=>Hp.has(y))?2:1;this.measureDone=0,this.measureTotal=Math.max(1,p*h),this.onMeasureProgress?.(0,this.measureTotal),this.onMeasureStep?.("power",this.measureTotal)}return i}async shutdown(){if(this.isShutdown=!0,this.alive&&this.mod&&await this.sendRaw("shutdown",void 0,!0).catch(()=>{}),this.mod){try{this.mod._wasm_engine_destroy()}catch{}this.mod=null}return this.alive=!1,0}};x();function Vp(e){return/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(webp|png)$/i.test(e)&&!e.split("/").some(t=>t===""||t==="."||t==="..")}function pa(e){return`art/${e.split("/").map(encodeURIComponent).join("/")}`}function fa(e,t){let n=new Set;return t({manifest:e,read(o){return n.add(o),null}}),[...n].filter(Vp).sort()}function Yp(e,t){return{manifest:e,read:n=>t.get(n)??null}}async function ga(e,t,n,o={}){let s=new Map,i=0,l=0,c=0,p=async()=>{for(;i<t.length&&!o.isCancelled?.();){let y=t[i++];try{let w=await n(y);s.set(y,w),c+=w.byteLength}catch{}l+=1,o.onFile?.(l,t.length)}},f=Math.max(1,Math.min(o.concurrency??6,t.length));await Promise.all(Array.from({length:f},p));let h=t.length-s.size;return t.length>0&&s.size===0?{art:it,use:"none",failed:h,bytes:c}:{art:Yp(e,s),use:h>0?"partial":"full",failed:h,bytes:c}}x();var Be=class extends Error{constructor(t){super(t),this.name="DecodeError"}},Cn=512*1024,ma=2*1024*1024;function Jp(e){let t=e.length%4,n=t===0?e:e+"=".repeat(4-t),o=atob(n),s=new Uint8Array(o.length);for(let i=0;i<o.length;i++)s[i]=o.charCodeAt(i);return s}async function Qp(e,t){let n=new DecompressionStream("deflate"),o=n.writable.getWriter(),s=o.write(e).then(()=>o.close()).catch(()=>{}),i=n.readable.getReader(),l=[],c=0;try{for(;;){let{done:h,value:y}=await i.read();if(h)break;if(c+=y.byteLength,c>t){await i.cancel().catch(()=>{});let w=new Error("BUFFER_TOO_LARGE");throw w.code="ERR_BUFFER_TOO_LARGE",w}l.push(y)}}finally{await s}let p=new Uint8Array(c),f=0;for(let h of l)p.set(h,f),f+=h.byteLength;return p}async function Gr(e){if(e.length>Cn+1024)throw new Be(`PoB code too long (limit ${Cn/1024} KiB of text).`);let t=e.trim();if(t==="")throw new Be("Empty PoB code: paste the code exported from Path of Building 2.");if(t.length>Cn)throw new Be(`PoB code too long (limit ${Cn/1024} KiB of text).`);if(!/^[A-Za-z0-9_\-+/=\s]+$/.test(t))throw new Be("Not a PoB code: it contains characters outside base64.");let n=t.replace(/\s+/g,"").replaceAll("-","+").replaceAll("_","/"),o;try{let s=Jp(n),i=await Qp(s,ma);o=new TextDecoder("utf-8").decode(i)}catch(s){throw s.code==="ERR_BUFFER_TOO_LARGE"?new Be(`PoB code too large after decompression (limit ${ma/1024/1024} MiB).`):new Be("Corrupt PoB code: it does not decompress. Copy it again from Path of Building 2.")}if(!o.includes("<PathOfBuilding2"))throw new Be("This is not a Path of Building 2 (PoE2) code.");return o}_e();x();function Xp(e){try{return ke(e).specs.map(t=>t.treeVersion)}catch(t){return t instanceof pe?or(e):[]}}function ha(e,t){return Xp(e).some(n=>n.startsWith("1_")&&!t.includes(n))}function ya(e,t,n){let o=ha(e,n),s=ha(t,n);return o&&s?"both":o?"guide":s?"user":null}var ba="poe2gc-assets-09e8f1fc4dae",tf=new Set(["pinnacle-boss","mapping","none"]),nf=8,rf=1536*1024*1024,me=!1,Or=!1,Wr=0,at=null,An=null,Kr=null,va=new Map,of=6,wa=null;function jr(){return wa??=lf(),wa}function Mn(e){self.postMessage(e)}var qr=0,Hr=0;function Ee(e,t,n,o){if(me)return;e==="measure"&&(qr=t,Hr=n);let s={type:"progress",stage:e,done:t,total:n};o!==void 0&&(s.label=o),Mn(s)}function sf(e,t){me||Mn({type:"progress",stage:"measure",done:qr,total:Hr,step:e,units:t})}var af=new Set(["bad_code","bad_request","bad_set","unsupported_tree","weapon_set_3"]);function _n(e,t,n){Mn({type:"error",code:e,message:t,reusable:af.has(e),...n})}function zr(){let e=at;at=null,e&&e.kill()}function Pn(e){let t="09e8f1fc4dae";return new URL(`${e}?v=${t}`,self.location.href).href}async function lf(){try{if(typeof self.caches>"u")return null;let e=await self.caches.keys();for(let t of e)t.startsWith("poe2gc-assets-")&&t!==ba&&await self.caches.delete(t).catch(()=>{});return await self.caches.open(ba)}catch{return null}}async function En(e,t,n){if(t)try{let c=await t.match(e);if(c?.ok){let p=new Uint8Array(await c.arrayBuffer());return n(p.byteLength,p.byteLength),p}}catch{}let o;try{o=await fetch(e)}catch(c){throw new Ct(`Failed to fetch ${e}: ${c instanceof Error?c.message:String(c)}`)}if(!o.ok)throw new Ct(`HTTP ${o.status} fetching ${e}`);let s=Number(o.headers.get("content-length")??"0"),i=Number.isFinite(s)&&s>0?s:0,l;if(o.body){let c=o.body.getReader(),p=[],f=0;for(;;){if(me)throw await c.cancel().catch(()=>{}),new Error("cancelled");let{done:y,value:w}=await c.read();if(y)break;p.push(w),f+=w.byteLength,n(w.byteLength,Math.max(i,f))}l=new Uint8Array(f);let h=0;for(let y of p)l.set(y,h),h+=y.byteLength}else l=new Uint8Array(await o.arrayBuffer()),n(l.byteLength,l.byteLength);if(t)try{await t.put(e,new Response(l.slice().buffer,{headers:{"content-type":"application/octet-stream"}}))}catch{}return l}var Ct=class extends Error{constructor(t){super(t),this.name="DownloadError"}};async function df(e){let t=new DecompressionStream("gzip"),n=t.writable.getWriter(),o=n.write(e).then(()=>n.close()).catch(()=>{}),s=t.readable.getReader(),i=[],l=0;try{for(;;){let{done:f,value:h}=await s.read();if(f)break;i.push(h),l+=h.byteLength}}finally{await o}let c=new Uint8Array(l),p=0;for(let f of i)c.set(f,p),p+=f.byteLength;return c}function cf(e){if(e.byteLength<8||e[0]!==80||e[1]!==50||e[2]!==80||e[3]!==75)throw new Ct("Corrupt PoB2 data pack header");let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=new TextDecoder("utf-8"),o=t.getUint32(4,!0),s=8,i=new Array(o);for(let l=0;l<o;l++){let c=t.getUint16(s,!0);s+=2;let p=n.decode(e.subarray(s,s+c));s+=c;let f=t.getUint32(s,!0);s+=4;let h=e.subarray(s,s+f);s+=f,i[l]=[p,h]}return i}function uf(e){let t=e instanceof Error?e.message:String(e);return e instanceof Be?["bad_code",t]:e instanceof St?["unsupported_tree",t]:e instanceof It?["weapon_set_3",t]:e instanceof pe?/guide .* (matches|ambiguous)/i.test(t)?["bad_set",t]:["bad_code",t]:e instanceof Ct?["download",t]:e instanceof fe?e.code===-32002?["timeout",t]:e.code===-32003?["too_heavy",t]:["internal",t]:/out of memory|allocation failed|oom/i.test(t)?["too_heavy",t]:["internal",t]}async function pf(){if(Kr)return Kr;let e=await jr(),t=await En(Pn("art/manifest.json"),e,()=>{}),n=xr(JSON.parse(new TextDecoder().decode(t)));return n&&(Kr=n),n}async function ff(e,t){let n={art:it,use:"none",files:0,failed:0,bytes:0};try{let o=await e;if(!o||me)return n;let s=fa(o,t),i="Adding the game art";Ee("render",0,s.length,i);let l=await jr(),c=0;return{...await ga(o,s,async f=>{let h=va.get(f);if(h)return h;let y=await En(Pn(pa(f)),l,()=>{});return va.set(f,y),c+=y.byteLength,y},{concurrency:of,isCancelled:()=>me,onFile:(f,h)=>Ee("render",f,h,i)}),files:s.length,bytes:c}}catch{return n}}async function gf(e){if(Or){_n("internal","A run is already in progress in this worker.");return}Or=!0;try{await mf(e)}finally{Or=!1}}async function mf(e){if(me=!1,qr=0,Hr=0,typeof WebAssembly>"u"||typeof DecompressionStream>"u"){_n("unsupported_browser","WebAssembly and DecompressionStream are required.");return}let t=typeof e.guide=="string"?e.guide.trim():"",n=typeof e.user=="string"?e.user.trim():"";if(!t||!n){_n("bad_request","Both guide and character codes are required.");return}let o=e.preset&&tf.has(e.preset)?e.preset:"pinnacle-boss",s="",i="";try{if(s=await Gr(t),i=await Gr(n),me)return;if(!An){Ee("download",0,1);let p=await jr(),f=0,h=0,y=0,w=0,k=()=>{let K=f+y,M=Math.max(1,h+w);Ee("download",Math.min(K,M),M)},[A,P]=await Promise.all([En(Pn("lua_engine.wasm"),p,(K,M)=>{f+=K,h=Math.max(h,M),k()}),En(Pn("pob2-data.pack.gz"),p,(K,M)=>{y+=K,w=Math.max(w,M),k()})]);if(me)return;let D=await df(P),O=cf(D);Hn(O),Vn("/pins.json",JSON.stringify({pob2:{commit:"601768b"}})),An={wasmBinary:A,vfsEntries:O}}if(Ee("download",1,1),me)return;let l=at;if(l?.isAlive)l.beginRun(),Ee("boot",3,3);else{zr(),l=new Rn({createLuaEngine:ua,wasmBinary:An.wasmBinary,vfsEntries:An.vfsEntries,isCancelled:()=>me,onBootProgress:(p,f)=>Ee("boot",p,f),onLoadProgress:(p,f)=>Ee("load",p,f),onMeasureProgress:(p,f)=>Ee("measure",p,f),onMeasureStep:sf}),at=l;try{await l.boot()}catch(p){throw zr(),p}}if(me)return;let c=pf().catch(()=>null);try{let p=await ri(l,s,i,ti(o,void 0));if(me)return;Ee("render",0,1);let f=As(s,i),h=Ji(p,f),y=performance.now(),w=await ff(c,M=>Ur(h,M));if(me)return;let k=Math.round(performance.now()-y);Ee("render",0,1);let A=Ur(h,w.art),P=JSON.parse(JSON.stringify({...p,tool:h.tool})),D=l.peakMemoryBytes,O=l.memoryBytes;Wr+=1;let K=Wr>=nf||O>=rf;Ee("render",1,1),me||Mn({type:"result",html:A,json:P,peakMemoryBytes:D,memoryBytes:O,runsServed:Wr,recycle:K,art:{use:w.use,files:w.files,failed:w.failed,bytes:w.bytes,ms:k}})}catch(p){throw zr(),p}}catch(l){if(me)return;let[c,p]=uf(l),f=l instanceof St?ya(s,i,l.supported):null;_n(c,p,f?{tree10:f}:void 0)}}self.onmessage=e=>{let t=e.data;if(!(!t||typeof t!="object")){if(t.type==="cancel"){me=!0,at&&(at.kill(),at=null);return}t.type==="run"&&gf(t)}};})();
