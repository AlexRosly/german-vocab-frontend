import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPracticeSession, practiceCurrentId, practiceRecordedAnswer, practiceCanGoBack, recordPracticeAnswer, navigatePractice } from '../src/lib/practice-session.ts';
import { saveTrainingAnswers } from '../src/lib/dictionary-training.ts';

test('answer reveals the same card until an explicit next; duplicate answers and next clicks are inert',()=>{
 let s=newPracticeSession(['a','b','a']);assert.deepEqual(s.queue,['a','b']);assert.equal(practiceRecordedAnswer(s),null);
 s=recordPracticeAnswer(s,true);assert.equal(practiceCurrentId(s),'a');assert.equal(practiceRecordedAnswer(s),true);
 assert.equal(recordPracticeAnswer(s,false),s);assert.equal(navigatePractice(s,'skip'),s);
 s=navigatePractice(s,'next');assert.equal(practiceCurrentId(s),'b');assert.equal(practiceRecordedAnswer(s),null);
 assert.equal(navigatePractice(s,'next'),s);assert.equal(s.answers.length,1);
});
test('back is read-only and returns to the current card without recording or changing previous answers',()=>{
 let s=newPracticeSession(['a','b','c']);assert.equal(practiceCanGoBack(s),false);
 s=navigatePractice(recordPracticeAnswer(s,true),'next');s=navigatePractice(recordPracticeAnswer(s,false),'next');
 assert.equal(practiceCurrentId(s),'c');const saved=structuredClone(s.answers);
 s=navigatePractice(s,'previous');assert.equal(practiceCurrentId(s),'b');assert.equal(practiceRecordedAnswer(s),false);
 assert.equal(recordPracticeAnswer(s,true),s);assert.equal(navigatePractice(s,'skip'),s);
 s=navigatePractice(s,'previous');assert.equal(practiceCurrentId(s),'a');assert.equal(practiceCanGoBack(s),false);
 s=navigatePractice(navigatePractice(s,'next'),'next');assert.equal(practiceCurrentId(s),'c');assert.equal(s.review,null);assert.deepEqual(s.answers,saved);
});
test('back from an answered card and forward again preserve the answer and wait for next',()=>{
 let s=navigatePractice(recordPracticeAnswer(newPracticeSession(['a','b']),true),'next');s=recordPracticeAnswer(s,false);
 s=navigatePractice(s,'previous');assert.equal(practiceCurrentId(s),'a');s=navigatePractice(s,'next');
 assert.equal(practiceCurrentId(s),'b');assert.equal(s.review,null);
 assert.equal(practiceRecordedAnswer(s),false);s=navigatePractice(s,'next');assert.equal(s.queue.length,0);assert.equal(s.answers.length,2);
});
test('skip defers to the end and only real answers enter the saved payload and idempotent retry',async()=>{
 let s=newPracticeSession(['a','b','c']);s=navigatePractice(s,'skip');assert.deepEqual(s.queue,['b','c','a']);assert.equal(s.answers.length,0);
 s=navigatePractice(recordPracticeAnswer(s,true),'next');s=navigatePractice(s,'skip');assert.deepEqual(s.queue,['a','c']);
 s=navigatePractice(s,'skip');assert.deepEqual(s.omitted,['a']);s=navigatePractice(s,'skip');assert.equal(s.queue.length,0);
 assert.deepEqual(s.answers,[{wordId:'b',answer:'KNOWN'}]);const calls=[];
 const fetcher=async(p,init)=>{calls.push({p,key:init.headers['Idempotency-Key'],body:JSON.parse(init.body)});return Response.json({});};
 await saveTrainingAnswers(fetcher,s.answers,'stable-navigation-key','forward');await saveTrainingAnswers(fetcher,s.answers,'stable-navigation-key','forward');
 assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].body.totalWords,1);assert.deepEqual(calls[0].body.words,s.answers);
});
test('skipping the whole queue terminates and creates no answers; a single word can also be skipped',()=>{
 let s=newPracticeSession(['a','b','c']);let steps=0;while(s.queue.length&&steps++<10)s=navigatePractice(s,'skip');
 assert.equal(s.queue.length,0);assert.equal(s.answers.length,0);assert.equal(s.omitted.length,3);assert(steps<=6);
 assert.equal(navigatePractice(newPracticeSession(['a']),'skip').queue.length,0);
});
test('an unfinished card is never implicitly scored and all modes use the same immutable answer payload',()=>{
 for(const known of [true,false]){let s=newPracticeSession(['a','b']);s=recordPracticeAnswer(s,known);
 assert.deepEqual(s.answers,[{wordId:'a',answer:known?'KNOWN':'NEEDS_REVIEW'}]);assert(!s.answers.some(a=>a.wordId==='b'));
 const restarted=newPracticeSession(['c']);assert.deepEqual(restarted.answers,[]);assert.equal(restarted.review,null);}
});


test('a chunked retry preserves answer order after deferring words and a partial save failure',async()=>{
 let session=newPracticeSession(Array.from({length:503},(_,i)=>'word-'+i));
 session=navigatePractice(session,'skip');
 while(session.queue.length)session=navigatePractice(recordPracticeAnswer(session,true),'next');
 assert.equal(session.answers[0].wordId,'word-1');assert.equal(session.answers.at(-1).wordId,'word-0');
 const committed=new Map(),calls=[];let fail=true;
 const fetcher=async(p,init)=>{const key=init.headers['Idempotency-Key'];calls.push({key,body:init.body});
  if(key.endsWith(':1')&&fail){fail=false;return Response.json({message:'Temporary failure'},{status:503});}
  if(committed.has(key))assert.equal(committed.get(key),init.body);committed.set(key,init.body);return Response.json({});};
 await assert.rejects(saveTrainingAnswers(fetcher,session.answers,'deferred-retry','forward'));
 await saveTrainingAnswers(fetcher,session.answers,'deferred-retry','forward');
 assert.deepEqual(calls.slice(0,2),calls.slice(2));assert.equal(committed.size,2);
 assert.equal([...committed.values()].flatMap(body=>JSON.parse(body).words).length,503);
});
