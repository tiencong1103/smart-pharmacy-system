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
  const {findHelium}=require('../src/rx-ai');
  const model={displayName:'Gemini Helium',name:'models/gemini-fixture',supportedGenerationMethods:['generateContent']};
  const send=async(url,opts)=>{
    assert.equal(opts.headers['x-goog-api-key'],'fixture');
    assert(!url.includes('fixture'));
    return Response.json(url.includes('pageToken=next') ? {models:[model]} : {nextPageToken:'next'});
  };
  assert.equal(await findHelium('fixture',send),'gemini-fixture');
  await assert.rejects(findHelium('fixture',async()=>Response.json({models:[{...model,displayName:'Gemini Flash'}]})));
});
