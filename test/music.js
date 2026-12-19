'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const vm=require('node:vm');
const { server }=require('../server');
const pools=require('../public/audio/music-playlists.json');
const credits=require('../public/audio/curated-track-credits.json');

(async()=>{
  await new Promise((ok,reject)=>server.listen(0,'::1',ok).once('error',reject));
  const request=(url)=>new Promise((resolve,reject)=>http.get({host:'::1',port:server.address().port,path:url},r=>{
    const parts=[];r.on('data',x=>parts.push(x));r.on('end',()=>resolve({body:Buffer.concat(parts),status:r.statusCode,headers:r.headers}));
  }).on('error',reject));
  try {
    const audio=JSON.parse((await request('/api/audio')).body);
    for (const [mood,paths] of Object.entries(pools)) {
      assert.equal(new Set(paths).size,paths.length,'Duplicate file under '+mood);
      assert.deepEqual(audio.playlists[mood],paths.map(p=>'/audio/music/'+p),mood+' must resolve every declared track');
    }
    assert.deepEqual(JSON.parse((await request('/api/music')).body).tracks,audio.playlists.lobby);
    const keys=(m)=>pools[m].map(f=>f.split('/').pop().split('.mp3')[0]);
    assert.deepEqual(keys('lobby'),['cheery-monday','fluffing-a-duck','monkeys-spinning-monkeys','closer-to-jazz','sideways-samba']);
    assert.deepEqual(keys('writing'),['disco-con-tutti','faster-does-it','funkorama','groove-grove']);
    assert.deepEqual(keys('playful'),['silly-fun','brightly-fancy','dat-groove','degenerate-blues']);
    assert.deepEqual(keys('results'),['celebration','fun-in-a-bottle','hot-swing','the-show-must-be-go']);
    const cuts={
      'codenames-close':['dark-walk'],cozy:['gymnopedie-no-1'],gameshow:['local-forecast-slower'],
      frantic:['silly-fun'],tycoon:['marty-gots-a-plan','fluffing-a-duck'],'mo-parks':['call-to-adventure'],
      'secret-classic':['the-descent']
    };
    for (const [pool,slugs] of Object.entries(cuts)) for (const slug of slugs)
      assert.ok(!keys(pool).includes(slug),pool+' excludes '+slug);
    assert.ok(keys('lobby').includes('fluffing-a-duck'),'Classic Monopoly cut is not global');
    assert.ok(keys('playful').includes('silly-fun'),'Taboo cut is not global');
    assert.ok(keys('jungle').includes('marty-gots-a-plan'),'Classic Monopoly cut is not global');
    assert.ok(keys('quiz-final').includes('dark-walk')&&keys('quiz-final').includes('the-descent'),'Quiz final approved mix preserved');
    assert.deepEqual(keys('mo-starwars'),['signal-from-beyond','signal-in-the-sky','floating-cities','starfire','space-race-shane-ivers','discovery']);
    assert.deepEqual(keys('mo-space'),['neon-override','dreamy-flashback','machina','space-race-shane-ivers']);
    assert.deepEqual(pools['mo-lotr'],pools['catan-middle'],'Middle-earth boards share one ordered set of music assets');
    assert.deepEqual(keys('catan-middle'),['achaidh-cheide','five-armies','adventure-beyond','adventure-awaits']);
    assert.deepEqual(keys('retro'),['wallpaper','dreamy-flashback','floating-cities','origami'],'Wavelength music unchanged');
    assert.ok(!Object.values(pools).flat().some(path=>/distant-sun|galactic-fandango|true-heroes/.test(path)));
    assert.equal(credits['curated/space-race-shane-ivers.mp3'].artist,'Shane Ivers');
    assert.equal(audio.playlists.tense,undefined,'Preserve Wits final/default tense rotation');
    assert.deepEqual(Object.keys(credits).sort(),[...new Set(Object.values(pools).flat().filter(f=>f.startsWith('curated/')))].sort());
    for(const [f,c] of Object.entries(credits)){
      for(const k of ['source','original','licenseURL']) assert.match(c[k],/^https:\/\//);
      assert.ok(c.title&&c.artist&&c.changes);
      assert.ok(Object.values(pools).flat().includes(f),'Every added file is intentionally assigned');
      const res=await request('/audio/music/'+f);
      assert.equal(res.status,200);
      assert.match(res.headers['content-type'],/audio/);
      assert.ok(res.body.length>=10000&&res.body.length<2e6);
    }
    const ids={};
    const context=vm.createContext({PG:{register:(id,v)=>ids[id]=v,games:{},esc:s=>s},window:{},document:{addEventListener(){}},localStorage:{getItem(){return null;}}});
    for(const name of ['quiplash','monopoly','colonists','codenames','witsbets','quiznight','secret'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/games',name+'.js'),'utf8'),context);
    assert.equal(ids.monopoly.music({theme:{id:'lotr'}}),'mo-lotr');
    assert.equal(ids.monopoly.music({theme:{id:'starwars'}}),'mo-starwars');
    assert.equal(ids.colonists.music({theme:{id:'middle'}}),'catan-middle');
    assert.equal(ids.quiplash.music({phase:'answer'}),'writing');
    assert.equal(ids.quiplash.music({phase:'lastAnswer'}),'writing');
    assert.equal(ids.quiplash.music({phase:'vote'}),'playful');
    assert.equal(ids.codenames.music({phase:'teams'}),'spy');
    assert.equal(ids.codenames.music({phase:'guess',left:{red:2,blue:2}}),'spy');
    assert.equal(ids.codenames.music({phase:'guess',left:{red:1,blue:2}}),'codenames-close');
    assert.equal(ids.witsbets.music({phase:'question',finalRound:true}),'tense');
    assert.equal(ids.quiznight.music({phase:'bet',isFinal:true}),'quiz-final');
    assert.equal(ids.secret.music({themeId:'hitler'}),'secret-classic');
    assert.equal(ids.quiplash.musicOnMoodChange('writing','playful'),true);
    assert.equal(ids.quiplash.musicOnMoodChange('playful','playful'),false);
    assert.equal(ids.quiplash.musicOnMoodChange('playful','chill'),false);
    console.log('PASS closed playlist budgets, kept tracks, HTTP assets, sources, exact cut scope and credited board-edition rotations');
  } finally { await new Promise(r=>server.close(r)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
