const assert = require('node:assert/strict');
const {test} = require('node:test');
const handler = require('../api/inquiry.js');

test('inquiry endpoint validates inputs without delivering unwanted email', async () => {
  const oldFetch=global.fetch;
  const oldKey=process.env.RESEND_API_KEY,oldFrom=process.env.INQUIRY_FROM_EMAIL;
  let calls=0;
  process.env.RESEND_API_KEY='test-key';
  process.env.INQUIRY_FROM_EMAIL='test@example.invalid';
  global.fetch=async (url,options)=>{
    calls++;
    assert.equal(url,'https://api.resend.com/emails');
    const payload=JSON.parse(options.body);
    assert.ok(payload.html.includes('&lt;script&gt;'));
    assert.equal(payload.reply_to,'guest@example.invalid');
    return {ok:true,json:async()=>({id:'mock-id'})};
  };
  const arrival=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const departure=new Date(Date.now()+8*86400000).toISOString().slice(0,10);
  const valid={firstName:'Test',lastName:'Guest',email:'guest@example.invalid',phone:'',arrival,departure,guests:'1',message:'<script>',website:''};
  const invoke=async (body,headers={},method='POST')=>{
    let result;const res={setHeader(){},status(code){this.code=code;return this;},json(data){result={status:this.code,...data};return this;}};
    await handler({method,headers:{'content-type':'application/json',...headers},body},res);return result;
  };
  try {
    assert.equal((await invoke(valid,{},'GET')).status,405);
    assert.equal((await invoke(valid,{'sec-fetch-site':'cross-site'})).status,403);
    assert.equal((await invoke(valid,{'content-type':'text/plain'})).status,415);
    assert.equal((await invoke([])).status,400);
    assert.equal((await invoke({...valid,message:{nested:'bad'}})).status,400);
    assert.equal((await invoke(valid,{'content-length':'16001'})).status,413);
    assert.equal((await invoke({...valid,message:'ü'.repeat(9000)})).status,413);
    assert.equal((await invoke({...valid,email:'invalid'})).status,400);
    assert.equal((await invoke({...valid,website:'spam'})).status,200);
    assert.equal(calls,0);
    assert.deepEqual(await invoke(valid,{'sec-fetch-site':'same-origin','content-type':'application/json; charset=UTF-8'}),{status:200,ok:true});
    assert.equal(calls,1);
  } finally {
    global.fetch=oldFetch;
    if(oldKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=oldKey;
    if(oldFrom===undefined)delete process.env.INQUIRY_FROM_EMAIL;else process.env.INQUIRY_FROM_EMAIL=oldFrom;
  }
});
