const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const code = buildSync({entryPoints:['mobile/src/services/store-environment.ts'],format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const production = 'https://recipereborn.com';
const sandbox = 'https://test.example.com';
function load(environment, host = sandbox, OS = 'ios', native = {environment:async()=>environment}) {
  const module = {exports:{}};
  const dependencies = {
    'expo-constants': {expoConfig:{extra:{sandboxApiBaseUrl:host}}},
    expo: {requireOptionalNativeModule:()=>native},
    'react-native': {Platform:{OS}},
  };
  vm.runInNewContext(code,{module,URL,require:name=>dependencies[name]});
  return module.exports;
}
async function run() {
  for (const [env, platform, target] of [['Sandbox','ios',sandbox],['Production','ios',production],['Sandbox','android',production]]) {
    const store = load(env,sandbox,platform);
    await store.selectStoreEnvironment();
    assert.equal(store.baseUrl,target);
    assert.equal(store.storageSuffix,target===sandbox?'.sandbox.test.example.com':'');
  }
  for (const store of [load('Unknown'),load('Sandbox',production),load('Sandbox','http://example.com'),load('Sandbox','https://test.example.com/redirect')])
    await assert.rejects(store.selectStoreEnvironment());
  let requests=0;
  const recovery=load(null,sandbox,'ios',{
    environment:async()=>{throw Error('Unavailable')},
    refreshEnvironment:async()=>{requests++;return 'Sandbox'}
  });
  await assert.rejects(recovery.selectStoreEnvironment());
  assert.equal(requests,0);
  await recovery.selectStoreEnvironment(true);
  assert.equal(recovery.baseUrl,sandbox);
  await recovery.selectStoreEnvironment(true);
  assert.equal(requests,1);
  for(const native of [null,{}, {environment:async()=>null, refreshEnvironment:async()=> 'Unknown'}]){
    const fail=load(null,sandbox,'ios',native);
    await assert.rejects(fail.selectStoreEnvironment(true));
    assert.equal(fail.storageSuffix,'');
  }
  console.log('Store environment isolation checks passed');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
