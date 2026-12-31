import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {childrensLessons} from "./childrens-lessons";
test("every illustrated lesson has Bible reference, prayer, two valid quizzes and illustration",()=>{
  assert.equal(childrensLessons.length,6);
  assert.equal(new Set(childrensLessons.map(l=>l.id)).size,6);
  for(const l of childrensLessons){
    assert.ok(existsSync(new URL("../..//public/branding/verse-card-"+l.image+".webp",import.meta.url)));
    for(const v of [l.reference,l.alt,l.title,l.story,l.lesson,l.prayer])assert.ok(v.length>3);
    assert.equal(l.questions.length,2);
    for(const q of l.questions){assert.equal(q.choices.length,3);assert.ok(q.choices[q.answer]);assert.ok(q.explanation.length>3);}
  }
});
