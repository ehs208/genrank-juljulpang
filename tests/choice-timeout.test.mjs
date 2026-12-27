import test from 'node:test'
import assert from 'node:assert/strict'
import {recordChoice} from '../public/lib/storage.mjs'
import {answers,fixed} from '../public/lib/tape.mjs'

// Expire one wait at a time without depending on the speed of the test runner.
function setup(t) {
  const timers=new Set()
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{
    assert.ok(ms>0 && ms<=500)
    timers.add(fn)
    return fn
  })
  t.mock.method(globalThis,'clearTimeout',fn=>timers.delete(fn))
  const expire=async()=>{
    assert.equal(timers.size,1)
    const [fn]=timers
    fn()
    await new Promise(resolve=>setImmediate(resolve))
  }
  const values=new Map()
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  const pair=[0,1],book=answers(fixed,()=>storage),choice=book.choice(pair)
  const button={isConnected:true,disabled:false}
  const results=[]
  const apply=()=>results.push(book.mark(pair,'app0'))
  const open={},read={},tx={abort:t.mock.fn(),objectStore:()=>store}
  const store={get:()=>read,put:t.mock.fn()}
  open.result={transaction:t.mock.fn(()=>tx),close:t.mock.fn()}
  const locks={request:async (name,options,done)=>done()}
  for (const [key,value] of Object.entries({localStorage:storage,indexedDB:{open:()=>open},navigator:{locks}})) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if (previous) Object.defineProperty(globalThis,key,previous)
      else delete globalThis[key]
    })
  }
  const play=()=>recordChoice(button,apply,choice)
  return {play,button,choice,expire,values,book,open,read,tx,store,locks,results,timers}
}

test('a stalled open falls back, then closes a late connection without touching its records',async t=>{
  const {play,open,expire,results,timers}=setup(t)
  const turn=play()
  await expire()
  await turn
  open.onsuccess()
  assert.equal(open.result.close.mock.callCount(),1)
  assert.equal(open.result.transaction.mock.callCount(),0)
  assert.deepEqual(results,['app0'])
  assert.equal(timers.size,0)
})

test('timed out reads and locks cannot replace an answer saved in the meantime',async t=>{
  const {play,choice,expire,values,book,open,read,tx,store,locks,results,timers}=setup(t)
  let grant,signal
  locks.request=(name,options,done)=>new Promise(resolve=>{
    signal=options.signal
    grant=()=>resolve(done())
  })
  const turn=play()
  open.onsuccess()
  await expire()
  assert.equal(tx.abort.mock.callCount(),1)
  assert.equal(signal.aborted,false)
  values.set(choice.key,'app1')
  values.set(choice.key+':order','10')
  await expire()
  await turn
  assert.equal(signal.aborted,true)
  read.result={key:choice.key,time:Date.now(),data:{value:'app0',order:'01'}}
  read.onsuccess()
  tx.onabort()
  grant()
  assert.equal(store.put.mock.callCount(),0)
  assert.equal(values.get(choice.key),'app1')
  assert.deepEqual(book.order([0,1]),[1,0])
  assert.deepEqual(results,['app1'])
  assert.equal(timers.size,0)
})

test('a timeout checks whether the original button is still playable',async t=>{
  const {play,open,button,expire,results}=setup(t)
  const turn=play()
  button.isConnected=false
  await expire()
  await turn
  button.isConnected=true
  open.onsuccess()
  assert.deepEqual(results,[])
})

test('a timely shared answer restores the original order even with a stale local cache',async t=>{
  const {play,choice,book,open,read,tx,store,results,timers}=setup(t)
  const turn=play()
  open.onsuccess()
  read.result={key:choice.key,time:Date.now(),data:{value:'app1',order:'10'}}
  read.onsuccess()
  tx.oncomplete()
  await turn
  assert.deepEqual(results,['app1'])
  assert.deepEqual(book.order([0,1]),[1,0])
  assert.equal(store.put.mock.callCount(),0)
  assert.equal(timers.size,0)
})

test('a delayed commit never replays an answer, even when the write aborts',async t=>{
  const {play,expire,open,read,tx,store,results}=setup(t)
  const turn=play()
  open.onsuccess()
  read.onsuccess()
  assert.deepEqual(results,['app0'])
  await expire()
  await turn
  tx.onabort()
  assert.deepEqual(results,['app0'])
  assert.equal(store.put.mock.callCount(),1)
})

test('a game error during a shared turn propagates once',async t=>{
  const {button,choice,open,read,tx,store,timers}=setup(t)
  const apply=t.mock.fn(()=>{throw Error('failed turn')})
  const turn=recordChoice(button,apply,choice)
  open.onsuccess()
  read.onsuccess()
  tx.onabort()
  await assert.rejects(turn,/failed turn/)
  assert.equal(apply.mock.callCount(),1)
  assert.equal(store.put.mock.callCount(),0)
  assert.equal(timers.size,0)
})
