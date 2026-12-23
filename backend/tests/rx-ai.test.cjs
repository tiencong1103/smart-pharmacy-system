process.env.NODE_ENV='test';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const request=require('supertest');
const express=require('express');
const path=require.resolve('../src/identity');
require.cache[path]={exports:{
  authenticate(req,res,next){req.user={id:'test',role:req.get('role')};next();},
  authorize:role=>(req,res,next)=>req.user.role===role?next():res.sendStatus(403)
}};
const {router,transcribe}=require('../src/rx-ai');
const app=express().use(router);
test('sample OCR requires opt-in, customer and consent',async()=>{
  delete process.env.GEMINI_FREE_PROJECT;
  await request(app).get('/').expect({enabled:false});
  await request(app).post('/').expect(403);
  await request(app).post('/').set('role','customer').expect(503);
  process.env.GEMINI_FREE_PROJECT='yes';
  process.env.GEMINI_API_KEY='fixture';
  await request(app).post('/').set('role','customer').send({jpeg:'invalid'}).expect(400);
  await request(app).post('/').set('role','customer').send({sampleConsent:true,jpeg:'invalid'}).expect(400);
});
test('only validated OCR lines are returned and quota errors do not retry',async()=>{
  const run=send=>transcribe('sample','testkey','gemini-test',send);
  const mock=lines=>async(url,opts)=>{
    assert(!url.includes('testkey'));
    assert.equal(opts.headers['x-goog-api-key'],'testkey');
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({lines})}]}}]});
  };
  assert.deepEqual(await run(mock(['Vitamin C 500 mg'])),{lines:['Vitamin C 500 mg']});
  await assert.rejects(run(mock([])));
  await assert.rejects(run(mock(['x@y.test'])));
  let calls=0;
  await assert.rejects(run(async()=>{calls++;return new Response(null,{status:429});}));
  assert.equal(calls,1);
});
test('resolve Helium from Google without guessing an ID or switching models', async()=>{
  const {findModels}=require('../src/rx-ai');
  const model={displayName:'Gemini Helium',name:'models/gemini-fixture',supportedGenerationMethods:['generateContent']};
  const send=async(url,opts)=>{
    assert.equal(opts.headers['x-goog-api-key'],'fixture');
    assert(!url.includes('fixture'));
    return Response.json(url.includes('pageToken=next') ? {models:[model]} : {nextPageToken:'next'});
  };
  assert.deepEqual(await findModels('fixture',send),['gemini-fixture']);
  await assert.rejects(findModels('fixture',async()=>Response.json({models:[{...model,displayName:'Gemini Flash'}]})));
});
test('quota fallback respects priority, cooldown and non-quota errors',async()=>{
  const {findModels,readSample}=require('../src/rx-ai');
  const models=['3.1 Flash-Lite','3.8 Flash','Helium'].map((name,i)=>({
    name:'models/gemini-'+i,displayName:'Gemini '+name,supportedGenerationMethods:['generateContent']
  }));
  const ids=await findModels('key',async()=>Response.json({models}));
  assert.deepEqual(ids,['gemini-2','gemini-1','gemini-0']);
  const calls=[];
  const send=async url=>{
    calls.push(url.split('/').pop().split(':')[0]);
    if (!url.includes('gemini-0')) return new Response(null,{status:429});
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"lines":["Vitamin C"]}'}]}}]});
  };
  for(let i=0;i<2;i++) assert.deepEqual(await readSample('jpeg','key',ids,send),{lines:['Vitamin C']});
  assert.deepEqual(calls,[...ids,'gemini-0']);
  for(const status of [403,429]){
    let count=0;
    await assert.rejects(readSample('jpeg','key',['gemini-a','gemini-b'],async()=>{
      count++;return new Response(null,{status});
    }));
    assert.equal(count,status===403?1:2);
  }
});
