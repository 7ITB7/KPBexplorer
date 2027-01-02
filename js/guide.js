'use strict';
/* Guide: every tab and tool in plain words, each with a button that opens it.
   Opened from the Guide button in the top bar; it opens at the tab in use. */
const GU={at:null};
const GIC={
  off:'<svg class="ic" viewBox="0 0 24 24"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>',
  theme:'<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" class="fill"/></svg>'};
const gk=(s,cls)=>`<span class="gk${cls?' '+cls:''}">${s}</span>`;
const gT=(t,d,k,kw,o)=>Object.assign({t,d,k:k||'',kw:kw||''},o||{});

/* ---------- where each Open button goes ---------- */
const gMap=f=>async()=>{go('map'); await VIEW.map(); if(M.map&&f) f()};
/* switch a tab to one of its tools; render once (go() draws the tab the first time it is opened) */
const gSub=(view,box,set,draw)=>k=>()=>{const had=!!$('#'+box).firstChild; set(k); go(view); if(had) draw(); const v=$('#v-'+view); if(v) v.scrollTop=0;
  /* bring the chosen tool's button into view in its row */
  const on=$('#'+box+' .seg .on'), row=on&&on.parentElement; if(row) row.scrollLeft=Math.max(0,on.offsetLeft-row.offsetLeft-(row.clientWidth-on.offsetWidth)/2)};
const GLINK={
  'read.goto':()=>{go('read'); ACT.pickbook()},
  'read.tr':()=>{go('read'); ACT.picktr()},
  'read.verse':()=>{go('read'); openVerse(R.s.b,R.s.c,1)},
  'read.note':()=>{go('read'); openVerse(R.s.b,R.s.c,1,'note')},
  'read.search':()=>{go('read'); ACT.search()},
  'read.notebook':()=>{go('read'); ACT.notebook()},
  'read.places':()=>ACT.mapchap(),
  'listen.tonight':()=>{LN.tab='tonight'; go('listen')},
  'listen.voices':()=>{LN.tab='voices'; go('listen')},
  'listen.shape':()=>{LN.tab='shape'; go('listen')},
  'listen.what':()=>{LN.tab='tonight'; go('listen'); ACT.lnbook()},
  'map.book':gMap(()=>ACT.mbook()),
  'map.jour':gMap(()=>ACT.mjour()),
  'map.time':gMap(()=>ACT.mtime()),
  'map.bat':gMap(()=>ACT.mbat()),
  'map.tree':gMap(()=>ACT.mtree()),
  'map.3d':gMap(()=>{ if(!M.tilt) ACT.m3d() }),
  'map.view':gMap(()=>{ if(M.tool!=='view') ACT.mview() }),
  'map.walk':gMap(()=>{ if(M.tool!=='measure') ACT.mmeasure() }),
  'map.disp':gMap(()=>ACT.mdisp()),
  'map.all':gMap(()=>ACT.mall()),
  'tree.lin':()=>{Store.set('treemode','lin'); go('tree')},
  'tree.3d':()=>{Store.set('treemode','3d'); go('tree')},
  'offline':()=>ACT.offline()
};
Object.assign(GLINK,{'3d.story':()=>ACT.story3(),'3d.copper':()=>ACT.copper3(),'3d.glass':()=>ACT.glass3(),'3d.stand':()=>ACT.standhub(),'3d.tower':()=>ACT.tower3(),'3d.tab':()=>x3Open(WALK,{id:'tab',at:0}),'3d.tem':()=>x3Open(WALK,{id:'tem',at:0}),'3d.ark':()=>x3Open(WALK,{id:'ark',at:0}),'3d.threads':()=>ACT.threads3(),'3d.cyl':()=>ACT.cyl3(),'3d.city':()=>ACT.city3(),'3d.flood':()=>ACT.flood3(),'3d.signs':()=>ACT.stsigns(),'3d.hub':()=>ACT.hub3()});
const gWords=gSub('words','words',k=>W.tab=k,()=>renderWords()),
      gCodes=gSub('codes','codes',k=>C.tab=k,()=>renderCodes()),
      gSky=gSub('sky','sky',k=>SK.tab=k,()=>renderSky()),
      gMeas=gSub('measure','measure',k=>{MS.sec=k; Store.set('msec',k)},()=>msRender()),
      gLib=gSub('lib','lib',k=>LB.tab=k,()=>renderLib());
['issues','lex','ctx','old','var'].forEach(k=>GLINK['words.'+k]=gWords(k));
['trace','pat','els','gem','atb','acr'].forEach(k=>GLINK['codes.'+k]=gCodes(k));
['lives','geo','mirror','sun','heat','dates'].forEach(k=>GLINK['pat.'+k]=()=>{GLINK['codes.pat'](); ACT.pat({dataset:{k}})});
['sky','twelve','you','signs','word'].forEach(k=>GLINK['sky.'+k]=gSky(k));
['you','street','crowd','thing','money','dist'].forEach(k=>GLINK['measure.'+k]=gMeas(k));
['ms','x','dss','nh'].forEach(k=>GLINK['lib.'+k]=gLib(k));

/* ---------- what each tab and tool does ---------- */
function gData(){
  const np=(typeof M!=='undefined'&&M.P?M.P.length:1278).toLocaleString();
  return [
  {id:'read',g:'¶',n:'Read',s:`The Bible in ${TRO.length} translations, from Wycliffe’s English of about 1395 to the Hebrew, Greek and Latin.`,items:[
    gT('Go to a book or verse',`Tap the book name at the top left (it reads something like <b>Genesis 1</b>). Pick a book and chapter, or type a reference such as John 3:16. The Apocrypha is at the bottom of the book list.`,'read.goto','reference chapter jump apocrypha deuterocanon'),
    gT('Switch translation',`Tap the translation button (<b>KJV</b>). <b>Main text</b> picks what you read. <b>Second text underneath</b> adds another version under every verse, such as the KJV with the Hebrew below it.`,'read.tr','version parallel kjv hebrew greek latin geneva tyndale wycliffe septuagint vulgate'),
    gT('Tap any verse',`Opens five tools for that verse: <b>Compare</b> (every translation side by side), <b>Words</b> (the Hebrew or Greek word by word, with what each word means), <b>First readers</b> (who the book was written for, when and where), <b>Links</b> (cross-references and the places the verse names) and <b>Note</b>.`,'read.verse','interlinear compare cross references original language word by word'),
    gT('Highlight, bookmark or write a note',`In a verse’s <b>Note</b> tab: pick a highlight colour, bookmark it, copy it, or type your own note. Saved on this phone only.`,'read.note','highlight bookmark note copy save'),
    gT(gk('⌕')+' Search',`Search the KJV, BSB or WEB for a word or phrase. Put a phrase in “quotes” to match it exactly; otherwise every word has to be in the verse. It also shows which book uses it most.`,'read.search','find concordance phrase'),
    gT(gk('❧')+' Notebook',`Every verse you have highlighted, bookmarked or written on, in one list. <b>Copy everything as text</b> to keep it or send it.`,'read.notebook','notes highlights bookmarks export'),
    gT('Dotted words',`In the KJV, Geneva, Tyndale and Douay-Rheims, words whose meaning has changed since 1611 have a dotted underline. Tap one to see what it meant then (“prevent” meant <i>go before</i>). You can switch the dots off in Words › 1611 English.`,'words.old','old english archaic meaning changed'),
    gT('Places in this chapter',`The button under each chapter opens the Map with every place that chapter names, in order.`,'read.places','map locations'),
    gT('Previous and Next',`The buttons under the text move one chapter back or forward.`)
  ]},
  {id:'listen',g:'☾',n:'Listen',s:'The Bible and the other books here read aloud, for falling asleep to.',items:[
    gT('Choose what is read',`Any book of the English Bibles, the lost books, or the guides to the scrolls and Nag Hammadi. It reads on into the next chapter and the next book. You can also start from the moon at the top of <b>Read</b>, from a verse’s <b>Note</b> tab, or from a lost book you have open.`,'listen.what','read aloud audio out loud sleep night listen speak'),
    gT('Stop after',`Set a time, one chapter, or all night. With a time set, the voice sinks away slowly at the end and your place is kept. The next night <b>Carry on</b> picks up there, <b>10 minutes earlier</b> goes back to what you may have slept through, and <b>Where I began</b> starts the night’s reading again.`,'listen.tonight','sleep timer fade resume carry on'),
    gT('With the screen off',`Lock the phone and the reading goes on, with play and pause on the lock screen. <b>Dim the screen</b> makes it nearly black first. If Android ever stops it, set Chrome’s battery use to Unrestricted in the phone’s settings.`,'listen.tonight','lock screen dark dim battery background'),
    gT('Voices',`<b>Light voices</b> are four voices in a small download. <b>Full voices</b> are 27 in a larger one. Both stay on this phone and work with no signal. Tap one to hear it.`,'listen.voices','man woman male female british american voice'),
    gT('Shape the voice',`Sliders for pace, pitch, size, expression, warmth, softness, room, pauses and volume, and a blend of two voices. Each change plays a few lines. <b>Save this voice</b> keeps the mix under a name you choose.`,'listen.shape','speed slow pitch deep warm soft blend save favourite favorite')]},
  {id:'map',g:'◍',n:'Map',s:`Satellite imagery and 3D terrain of the Bible lands, with ${np} places the Bible names. The buttons along the top of the map are its tools; swipe them sideways to see them all.`,items:[
    gT('By book',`Pick a book and its places light up in story order, chapter by chapter, joined by a gold line. ▶ plays it, the slider jumps to a chapter, and ¶ opens that chapter to read.`,'map.book','places chapter story order'),
    gT('Journeys',`${JOURNEYS.length} journeys, from Abraham to Paul’s voyage to Rome. Step from stop to stop with the verse for each. Every leg shows the distance and how many days it took on foot or with flocks. The Exodus lets you switch between route theories. ✈ flies the next leg in 3D and 🔈 reads each stop aloud.`,'map.jour','travel route paul abraham exodus narration voice fly'),
    gT('Timeline',`Slide through the years from 2180 BC to AD 100. Empires rise and fall on the map, and you see who was alive, where they were, and what happened that year. ▶ plays history forward. Tap a name for who they were.`,'map.time','history empires years dates kings chronology'),
    gT('Battles',`${BATTLES.length} battles, from the fall of Jericho to David and Goliath, played out step by step on the real ground with the armies moving. You can also see what a commander could see from his position.`,'map.bat','war army jericho goliath military'),
    gT('Family tree',`Adam’s family spread over the map where each line settled: the seventy nations, Abraham’s family, the twelve tribes, and David’s line to Jesus. Tap any dot.`,'map.tree','genealogy nations tribes descendants'),
    gT('3D',`Tilts the map so mountains and valleys stand up. With two fingers, drag up or down to tilt and twist to turn.`,'map.3d','terrain tilt mountains elevation'),
    gT('What can you see?',`Tap where you want to stand; hilltops work best. Everything in sight on a clear day turns gold, out to 60 miles. Ground hidden by hills or the curve of the earth stays dark.`,'map.view','line of sight viewshed horizon'),
    gT('Walk time',`Tap a starting point, then an end point. You get the straight-line distance, the rough road distance, and how many days it takes on foot or travelling with flocks and family.`,'map.walk','distance travel days miles how far'),
    gT('Disputed sites',`${DISPUTED.length} places where scholars disagree on the location, such as Mount Sinai, the sea crossing and Emmaus. Each candidate is on the map with the case for and against.`,'map.disp','location debate sinai red sea'),
    gT('All places',`Every mapped place at once; bigger dots are named more often. Type to find one. Tap any dot for every verse that names it, how sure the location is, a 3D fly-in, and the view from there.`,'map.all','search place find location'),
    gT('Trace line and Modern names',`<b>Trace line</b> turns the gold line between places on or off. <b>Modern names</b> shows today’s towns and borders over the imagery.`,'','labels borders')
  ]},
  {id:'tree',g:'ᛉ',n:'Tree',s:'The family line from Adam to today, and everyone in the Bible in 3D.',items:[
    gT('Family line',`Adam to Jesus, generation by generation (Matthew 1 and Luke 3), then the apostles and the churches they started, century by century to today. Drag to move; pinch, or use − and +, to zoom. Search finds anyone. The buttons along the bottom jump to Adam, Noah, Abraham, David, the Exile, Jesus, the Apostles, Today or the whole tree.`,'tree.lin','genealogy lineage ancestors popes bishops succession church history'),
    gT('Coloured edges',`Every card shows where its information comes from: Scripture, ancient tradition, medieval legend, recorded history or modern theory. Tap <b>?</b> for the key. <b>3D tilt</b> and <b>Flat</b> change the board’s angle.`,'tree.lin','key legend colours colors source tradition'),
    gT('Everyone · 3D',`Every person in the Bible with a known family line, as name cards floating in space. Drag to turn, pinch to zoom, search to fly to anyone. Tap a card to see who they were and light up their line of ancestors. Hold ◀ or ▶ to move through the generations; <b>Scripture only</b> hides tradition and legend; <b>Simple tree</b> goes back.`,'tree.3d','3d people cards generations')
  ]},
  {id:'words',g:'Αα',n:'Words',s:'What the Hebrew and Greek actually say, and where translators and manuscripts disagree.',items:[
    gT('Disputed passages',`${ISSUES.length} verses where Bibles disagree, such as “virgin” or “young woman” in Isaiah 7:14 and where “Lucifer” comes from. Filter by word meaning, manuscripts that differ, or tradition against the text. Each one lays out the evidence and the translations side by side.`,'words.issues','mistranslation translation errors disagree lucifer virgin'),
    gT('Dictionary',`Every Hebrew and Greek word in the Bible. Search by English word, Strong’s number or sound (love, 2617, agape). An entry shows the meaning, how often it is used, how it gets translated, every verse it is in, how its use changed era by era, the words heard alongside it, and its root family.`,'words.lex','strongs lexicon concordance hebrew greek meaning root'),
    gT('First readers',`Every book grouped by the world it was first written for, with its date, audience and setting. Where scholars date a book differently from tradition, the card says so.`,'words.ctx','context date author audience era background'),
    gT('1611 English',`King James words that have dropped out of use or changed meaning, with what they meant then. Switch the dotted marks in the reader on or off here.`,'words.old','old english archaic kjv meaning'),
    gT('Manuscripts',`Where the Greek behind the KJV (the Textus Receptus) differs from the older manuscripts modern Bibles use. Red counts are words found only in the KJV’s Greek; blue counts are words found only in the older text. Tap a verse to see which words.`,'words.var','textual variants textus receptus missing verses')
  ]},
  {id:'codes',g:'א׳',n:'Codes',s:'Hunt for hidden patterns in the text, the land and the sky. Each tool checks its result against chance, so you can tell a real find from a coincidence.',items:[
    gT('Trace a word',`<b>Across the land:</b> type any word (covenant, glory, angel…). Every verse that uses it is followed in order, and the places those verses name become a path on the map, with the word’s first, middle and last verse. <b>Across the sky:</b> a Hebrew word becomes a path across the stars, using the ancient Sefer Yetzirah key that links letters to star signs.`,'codes.trace','path word map stars'),
    gT('Pattern lab',`Six tests for hidden structure, drawn on the map:`,'codes.pat','patterns'),
    gT('Lives and stories',`Draw one person’s whole path, or lay two lives or journeys over each other (Moses and Elijah, Joseph and Jesus) and see where they run in step. The match is tested against shuffled paths.`,'pat.lives','parallel typology',{sub:1}),
    gT('Sacred geometry',`Pick a set of holy sites. It finds the best straight line, circle and equal-sided triangle, then checks them against random Bible sites.`,'pat.geo','ley lines alignment triangle circle',{sub:1}),
    gT('As above, so below',`Lays a constellation over the land every possible way to see whether its stars fall on Bible sites, then tries scrambled star patterns to see if they fit just as well.`,'pat.mirror','star map constellation orion',{sub:1}),
    gT('Feast-day sunrise lines',`Stand at a site and draw where the sun rises and sets on each feast day, and which Bible sites lie along those lines.`,'pat.sun','solstice equinox alignment feast passover',{sub:1}),
    gT('Sacred-name heat map',`Colours the land by where a Hebrew name, word or letter is used far more (red) or far less (blue) than usual.`,'pat.heat','density letters',{sub:1}),
    gT('Date echoes',`Events that fall on the same day of the Hebrew year, centuries apart.`,'pat.dates','anniversary calendar same day',{sub:1}),
    gT('Letter-skip codes',`The “Bible code”: words spelled by taking every <i>n</i>th Hebrew letter. Type a Hebrew word on the keyboard, choose Genesis, the Torah or the whole Hebrew Bible, set the skip range and search. You see the letter grid, how many hits chance alone would give, and the same search run on scrambled letters.`,'codes.els','bible code els equidistant letter sequence torah'),
    gT('Number values',`Gematria: Hebrew and Greek letters were also numbers, so every word has a total. Type a word to see its value and other Bible words with the same total. Thousands of words share totals mostly under 1,000, so a match by itself proves nothing.`,'codes.gem','gematria numerology isopsephy 666'),
    gT('Atbash cipher',`A real cipher used inside the Bible: the first Hebrew letter swaps with the last, the second with the second-to-last. Jeremiah writes Sheshach for Babel this way. Type any Hebrew word to see its Atbash.`,'codes.atb','cipher code jeremiah sheshach'),
    gT('Acrostics',`Poems built on the alphabet, each verse starting with the next Hebrew letter: Psalm 119, Lamentations, Proverbs 31 and more. Translation hides them completely. Also the name of God hidden in Esther.`,'codes.acr','alphabet psalm 119 lamentations esther')
  ]},
  {id:'sky',g:'✶',n:'Sky',s:'The Mazzaroth: the real sky over the Bible lands on any night in history.',items:[
    gT('The sky',`Pick where you are standing, a year (BC or AD), month, day and hour, and see the stars, moon and planets exactly as they were. Step a month at a time to watch the constellations come “in season”. ▶ runs the night and <b>Now</b> jumps to tonight. Tap a star or planet to name it.`,'sky.sky','stars planets night astronomy constellations'),
    gT('The twelve',`The twelve constellations along the sun’s path, each paired with a Hebrew month, a tribe and a letter, with Scripture, tradition and theory kept apart. Also the camp of Israel and the four faces: lion, man, ox and eagle.`,'sky.twelve','zodiac mazzaroth tribes months signs'),
    gT('Your Mazzaroth',`Enter your birthday (and the time, if you know it) to get your Hebrew birth date, its month, sign, tribe and feast, and the real sky over Jerusalem at that moment. A calendar, not a horoscope.`,'sky.you','birthday hebrew date birth'),
    gT('Signs in scripture',`Places where the Bible points at the sky, set beside what was really overhead: the Lamb at the Exodus, the eclipse proposed for Joshua’s long day, the star of Bethlehem, the moon turned to blood. <b>See that sky</b> sets it up for you.`,'sky.signs','eclipse star of bethlehem blood moon signs joshua'),
    gT('What the Bible says',`The key verses about the sun, moon and stars, grouped by theme, and how the Bible’s view differs from astrology.`,'sky.word','astrology verses stars')
  ]},
  {id:'measure',g:'⇹',n:'Measure',s:'The Bible’s numbers at true size: next to you, on your street and in your own money. At the top, pick the cubit (18″ common or 20.6″ royal) and feet or metres.',items:[
    gT('You vs. them',`Enter your height and stand next to Saul, the Egyptian giant Benaiah killed, and Goliath at both of the heights the old copies give.`,'measure.you','height goliath giant saul'),
    gT('On your street',`Drop Noah’s ark, Solomon’s temple, the tabernacle, Nebuchadnezzar’s statue, the New Jerusalem and more onto a 3D map at true size, where you are (◎ Use my location) or anywhere you search.`,'measure.street','size ark temple scale location'),
    gT('Crowds',`How big Gideon’s 300, the 5,000, Pentecost or the Exodus really were, drawn as people and compared with arenas and stadiums.`,'measure.crowd','people numbers army exodus'),
    gT('Objects',`The Ark of the Covenant, the showbread table, the bronze altar, Og’s bed, a talent of gold and more, in 3D at true size. Drag to turn, pinch to zoom.`,'measure.thing','ark of the covenant 3d size'),
    gT('Money',`Bible prices in today’s money, using your own hourly pay and today’s gold and silver prices: a day’s wage, the widow’s two coins, Judas’s thirty pieces of silver.`,'measure.money','shekel talent denarius silver gold price wage'),
    gT('Distances',`Circles drawn around where you stand: a Sabbath day’s walk, the road to Emmaus, a day’s journey, Nazareth to Bethlehem, Elijah’s walk to Mount Horeb.`,'measure.dist','how far miles walk radius')
  ]},
  {id:'lib',g:'❦',n:'Library',s:'The oldest Bibles and their art, the books left out, and the great manuscript finds.',items:[
    gT('Old Bibles and art',`Manuscripts and early printed Bibles in date order, from the Dead Sea Scrolls and Codex Sinaiticus to the Book of Kells and the Gutenberg Bible, with photographs of their pages and where to see each whole book online.`,'lib.ms','manuscripts codex sinaiticus kells gutenberg art paintings'),
    gT('Lost books',`Complete texts you can read right here: 1 Enoch, Jubilees, the Apocrypha, early church writings and more.`,'lib.x','apocrypha enoch jubilees pseudepigrapha extra banned books'),
    gT('Dead Sea Scrolls',`What each major scroll is, links to the official photographs, what each one changed, and the Qumran books you can read here (1 Enoch, Jubilees, Tobit, Psalm 151).`,'lib.dss','qumran scrolls'),
    gT('Nag Hammadi',`The books buried in Egypt and found in 1945, listed codex by codex. The Gospels of Thomas, Philip and Truth, plus the Gospels of Mary and Judas, can be read here.`,'lib.nh','gnostic gospels thomas judas mary')
  ]},
  {id:'3d',g:'◆',n:'3D views',s:'Places, years, buildings and cross-references that you can step into. The cube button in the top bar opens them all.',items:[
    gT('Stand there',`The real ground of any of the Bible’s mapped places, at true scale, under the real sky of the day and hour you choose. Drag to look around, pinch to zoom, ▶ runs the hours. <b>Look at</b> turns you to the moon, a planet, one of the twelve, or a town you could see from there. <b>On foot</b> lifts you to 500 and 3,000 feet. Eighteen places work with no signal.`,'3d.stand','terrain landscape horizon planetarium view first person'),
    gT('Skies of scripture',`The Exodus moon, Joshua’s eclipse, the star of Bethlehem and the others, each seen from the ground where it was seen.`,'3d.signs','eclipse star bethlehem blood moon',{sub:1}),
    gT('Tower of years',`The Bible lands lie flat and time goes straight up, 2180 BC to AD 100. A life is a thread that rises while someone stays and slants when they move. An empire is a block as tall as it lasted. Tap a name to follow it and see who was in the same place at the same time.`,'3d.tower','timeline history empires people years cube'),
    gT('The whole story',`The Bible in date order on one model of the land, from Eden to Revelation. Press ▶ and the map flies from scene to scene while the year runs. Abraham’s family, armies, exiles and Paul’s ships travel their roads; cities rise, burn and are rebuilt when they did. Drag to look around, pinch to zoom, tap a city for everything that happened there. <b>Voice</b> reads each scene aloud. The gold verse opens the chapter.`,'3d.story','timeline chronological order map play movie film history animation journey exodus abraham paul'),
    gT('Copper Scroll hunt',`The treasure list found near Qumran in 1952. ▶ unrolls it, and each clue drops onto the measured land. Where scholars disagree, tap the place you believe. <b>Your map</b> then tests whether the list, with your places, follows the land better than shuffled lists do, and ranks it among all 3,072 possible maps. <b>What it adds up to</b> weighs the treasure. The clues are in my own words, because modern translations are under copyright.`,'3d.copper','dead sea scroll treasure gold silver qumran 3q15 hidden map cave talents'),
    gT('Glass verses',`One verse in Hebrew, Samaritan, Greek and Latin, each on its own sheet of glass. Seen from the front, shared words fall behind each other and only the differences light up: red for extra words, gold for another word, a blue frame where a word is missing. <b>Where they part</b> lists the famous splits and the verses with the most marks in any book. Tap a word for its meaning. The word matches were worked out by counting over the whole Bible, so some are wrong.`,'3d.glass','compare septuagint lxx vulgate samaritan masoretic textual differences variants hidden'),
    gT('Code cylinder',`The Hebrew letters wound around a column. Drag the strip to twist it; when the number of letters around equals a word’s skip, the word stands in a straight line. The grey column holds the same letters shuffled, searched the same way. <b>Luck test</b> searches 100 fresh shuffles and shows where the real text falls. Pick any word and book, or start from <b>Known finds</b>.`,'3d.cyl','bible code els equidistant letter skip torah hidden word luck chance shuffle'),
    gT('The city cube',`The New Jerusalem of Revelation 21, 12,000 furlongs each way, on a true-scale Earth. Stand in Rome, London or another city and see how high it would rise. Switch between a cube and a pyramid, and between the two readings of the number. <b>Set it on</b> America to feel the size.`,'3d.city','new jerusalem revelation 21 cube size miles furlongs space station'),
    gT('Raise the flood',`Drag through the 371 days of Genesis 7 and 8, or press ▶, and the water climbs the measured mountains of Ararat, Judi, or the land from Hermon to the Dead Sea. Gold marks are days the text gives; dashed ones are guesses. Tap the ground for its height and depth. <b>Beside the ark</b> takes you down to the water.`,'3d.flood','noah flood ararat water days ark judi deluge'),
    gT('Walk inside: the Tabernacle',`From the gate to the ark of the covenant. Use ‹ and › for the stops, or tap the floor to walk. Tap anything to see its verse and size. <b>Text only</b> removes every guess. <b>Cut open</b> slices the model in half. <b>Evening</b> lights the lamps.`,'3d.tab','tabernacle ark covenant model tour veil lampstand'),
    gT('Walk inside: Solomon’s Temple',`The two bronze pillars, the sea on twelve oxen, the gold-covered walls and the great cherubim.`,'3d.tem','temple solomon jachin boaz cherubim',{sub:1}),
    gT('Walk inside: Noah’s Ark',`Outside, through the door, and along all three decks.`,'3d.ark','noah ark flood decks',{sub:1}),
    gT('Threads',`Every chapter of the Bible in a ring, with cross-references as threads of light. Tap a chapter to pull out its own, tap where one lands to follow it, and your trail stays lit. <b>See the verses</b> lists each pair side by side.`,'3d.threads','cross references connections network links dots')
  ]},
  {id:'set',g:'⚙',n:'Top bar and offline',s:'The buttons at the top of the screen, and using the app with no signal.',items:[
    gT(`<button class="gk" data-act="fs" data-d="-1" aria-label="Smaller text">A−</button><button class="gk" data-act="fs" data-d="1" aria-label="Larger text">A+</button> Text size`,`Smaller or larger text. You can try them right here.`,'','font bigger smaller zoom'),
    gT(gk(GIC.off)+' Use without internet',`Save whole translations, the Hebrew and Greek dictionary and the word-by-word text to this phone so they work with no signal. Anything you open is kept too, map pictures are kept for the areas you have looked at, and the Sky, Measure and 3D tree work offline once opened.`,'offline','download offline save airplane no signal'),
    gT(`<button class="gk" data-act="theme" aria-label="Light or dark">${GIC.theme}</button> Light or dark`,`Switch between the dark theme and a light parchment one. Tap the button here to try it.`,'','dark mode light mode theme night'),
    gT(gk('? Guide','gold')+' Guide',`This page. It opens on whatever tab you are using.`,'','help'),
    gT('Put it on your home screen',`In Chrome, tap ⋮ then <b>Add to Home screen</b> (or <b>Install app</b>). It then opens full screen like any other app.`,'','install home screen app icon'),
    gT('Your data',`Your notes, highlights, bookmarks and birthday are stored only on this phone.`,'','privacy')
  ]},
  {id:'about',g:'ⓘ',n:'About and sources',s:'What the name means, and where everything comes from.',html:aboutHTML()}
  ];
}

/* ---------- drawing ---------- */
function gItem(x){
  const q=((x.t+' '+x.d).replace(/<[^>]+>/g,' ')+' '+x.kw).toLowerCase();
  return `<div class="gt${x.sub?' sub':''}" data-gq="${esc(q)}"><div class="gh"><h4>${x.t}</h4>${x.k?`<button class="gopen" data-act="gopen" data-k="${x.k}">Open ›</button>`:''}</div><p>${x.d}</p></div>`;
}
function gSec(s){
  return `<details class="gsec" id="g-${s.id}" data-gq="${esc((s.n+' '+s.s).toLowerCase())}"><summary><span class="gg">${s.g}</span><span class="gn"><span class="h">${esc(s.n)}</span><span class="s">${s.s}</span></span><span class="gc">›</span></summary><div class="gbody">${s.html?`<div class="g-about">${s.html}</div>`:s.items.map(gItem).join('')}</div></details>`;
}
function openGuide(at){
  const first=!Store.get('guide1',false); Store.set('guide1',true);
  const b=$('#top .gbtn'); if(b) b.classList.remove('new');
  const t=$('#toast'); if(t&&/^New: tap Guide/.test(t.textContent)) t.classList.remove('on');
  GU.at=at||null;
  Sheet.open({title:'Guide',full:true,render(el){
    el.innerHTML=`<p class="g-lead">Every tab and tool in KP’s Biblical History Explorer, in plain words. Tap a section to open it. <b style="color:var(--gold);font-weight:500">Open ›</b> takes you straight to that tool.</p>
    <input class="inp g-find" type="search" placeholder="Find a tool: eclipse, Goliath, gematria…" data-inp="gfind" autocomplete="off" enterkeyhint="search" aria-label="Find a tool">
    <div class="g-start"><span class="lbl">Start here</span><ol>
      <li><b>Nine tabs, one Bible.</b> The bar along the bottom switches between Read, Listen, Map, Tree, Words, Codes, Sky, Measure and Library.</li>
      <li><b>Each tab has its own tools.</b> They are the row of rounded buttons under the tab’s title (on the Map, along the top). Swipe the row sideways if some are cut off.</li>
      <li><b>Tap things.</b> Verses, words, dots on the map, cards in the tree and stars in the sky all open more. Panels slide up from the bottom: × closes, ‹ goes back.</li>
      <li><b>Finds are tested.</b> The Codes tools compare each result with what chance alone would give, so you can tell a real pattern from a coincidence.</li>
      <li><b>Private.</b> Your notes, highlights and bookmarks stay on this phone.</li></ol></div>
    <p class="g-empty g-none" id="g-empty">No tool matches that. Try a simpler word.</p>`+gData().map(gSec).join('');
    const sec=GU.at&&$('#g-'+GU.at,el);
    if(sec){ sec.open=true;
      /* first visit: show Start here; after that, jump to the tab in use */
      if(GU.at!=='read'&&(!first||GU.at==='about')) requestAnimationFrame(()=>{el.scrollTop=Math.max(0,sec.getBoundingClientRect().top-el.getBoundingClientRect().top+el.scrollTop-6)}) }
  }});
}
ACT.guide=()=>openGuide(curTab);
ACT.gopen=el=>{const f=GLINK[el.dataset.k]; if(!f) return; Sheet.close(); f()};
/* search: every word typed must appear in the tool's name, description or keywords */
ACT.gfind=el=>{
  const body=$('#sheet-body'), words=el.value.trim().toLowerCase().split(/\s+/).filter(Boolean), q=words.length>0;
  const has=s=>words.every(w=>s.includes(w)); let any=false;
  $$('.gsec',body).forEach(d=>{
    const secHit=q&&has(d.dataset.gq); let hit=false;
    if(d.id==='g-about') hit=!q||secHit||has(d.textContent.toLowerCase());
    else $$('.gt',d).forEach(r=>{const h=!q||secHit||has(r.dataset.gq); r.classList.toggle('g-none',!h); if(h) hit=true});
    d.classList.toggle('g-none',q&&!hit); d.open=q?hit:d.id==='g-'+GU.at; if(hit) any=true;
  });
  $('.g-start',body).classList.toggle('g-none',q); $('#g-empty',body).classList.toggle('g-none',!q||any);
};
/* point the Guide out once */
if(!Store.get('guide1',false)){ const b=$('#top .gbtn'); if(b) b.classList.add('new'); setTimeout(()=>{ if(!Store.get('guide1',false)) toast('New: tap Guide at the top for how every tool works') },1500) }
