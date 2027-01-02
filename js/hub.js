'use strict';
/* The 3D button in the top bar: one place that opens every 3D view. */
const CUBE='<svg class="ic" viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
const HUB3=[
  ['story','The whole story','Play the Bible in date order across a model world: cities, roads, ships and armies, Eden to Revelation.','story3'],
  ['copper','Copper Scroll hunt','Unroll the Dead Sea treasure list and drop its 64 clues on the real land.','copper3'],
  ['glass','Glass verses','Hebrew, Samaritan, Greek and Latin as sheets of glass. Where they differ, the words light up.','glass3'],
  ['stand','Stand there','Stand on the real ground of a Bible place, under the real sky of any night in history.','standhub'],
  ['tower','Tower of years','The lands lie flat and time goes up. Follow each life as a thread through the empires around it.','tower3'],
  ['cyl','Code cylinder','Twist the Hebrew letters until hidden words line up, beside the same letters shuffled.','cyl3'],
  ['city','The city cube','Revelation’s New Jerusalem at full size on the real Earth, 1,379 miles each way.','city3'],
  ['flood','Raise the flood','Genesis 7 and 8 day by day, as water climbs the real mountains.','flood3'],
  ['tab','The Tabernacle','Walk in from the gate to the ark. Every part shows its verse.','walk3','tab'],
  ['tem','Solomon’s Temple','Bronze pillars, gold walls, and wings that reach from wall to wall.','walk3','tem'],
  ['ark','Noah’s Ark','Three hundred cubits, three decks, one door.','walk3','ark'],
  ['threads','Threads','The whole Bible as a ring, with its cross-references strung across it.','threads3']];
ACT.hub3=()=>{ Store.set('hub3d',1); const b=$('#top .b3'); if(b) b.classList.remove('new'); Sheet.open({title:'3D views',full:true,render(el){ el.innerHTML=`<div class="h3g">${HUB3.map(h=>`<button class="h3c" data-act="${h[3]}" ${h[4]?`data-id="${h[4]}"`:''}><img src="data/3d/t-${h[0]}.jpg" alt="" loading="lazy" width="360" height="270"><span><b>${esc(h[1])}</b><small>${esc(h[2])}</small></span></button>`).join('')}</div>
  <div class="lbl" style="margin:20px 0 6px">Skies of scripture, from the ground</div>${SIGNS.map((s,i)=>`<button class="li" data-act="sign3" data-i="${i}"><h3>${esc(s[0])}<small>${esc(dotStr(s[1]))}</small></h3></button>`).join('')}
  <p class="note" style="margin-top:16px">Each view has an ⓘ at the top right that says what is real, what is worked out and what is a guess.</p>` }}) };
ACT.standhub=()=>standAt(31.7785,35.2453,'Mount of Olives',{yaw:-1.75,h:17.0});
const go3=(act,txt,sub,x)=>`<button class="go3" data-act="${act}" ${x||''}>${CUBE}<span><b>${txt}</b><small>${sub}</small></span><i>›</i></button>`;
{ const b=document.createElement('button'); b.className='b3'+(Store.get('hub3d',0)?'':' new'); b.dataset.act='hub3'; b.setAttribute('aria-label','3D views'); b.title='3D views'; b.innerHTML=CUBE; $('#top .gbtn').before(b) }
/* keep the packed places for use with no signal, once the app has settled */
if('caches' in window&&window.isSecureContext&&!(navigator.connection&&navigator.connection.saveData)) setTimeout(async()=>{ try{const c=await caches.open('chaqar-data'); for(const p of [...STP.map(q=>'3d/ground/'+q[3]+'.bin'),'3d/earth.jpg','3d/flood-ararat.bin','3d/flood-judi.bin','3d/flood-land.bin','heb/GEN.json',...['world','land'].flatMap(k=>['.jpg','.webp','.bin','-t.bin'].map(x=>'3d/w-'+k+x)),'3d/copper.bin','gl/GEN.json','il/GEN.json','t/WLC/GEN.json','t/SP/GEN.json','t/LXX/GEN.json','t/VUL/GEN.json']){const u=new URL('data/'+p,location.href).href; if(!await c.match(u)){const r=await fetch(u); if(r.ok&&!await c.match(u)) await c.put(u,r)}} }catch(e){} },9000);
