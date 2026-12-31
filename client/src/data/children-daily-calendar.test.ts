import test from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {calendar,getChildrenDevotional} from "./children-daily-calendar";

test("every date in a leap and standard year has a complete original child devotional",()=>{
  assert.deepEqual(calendar.map(m=>m.days.split("\n").length),[31,29,31,30,31,30,31,31,30,31,30,31]);
  for(const year of [2027,2028]){
    const titles=new Set<string>();
    for(let d=new Date(Date.UTC(year,0,1));d.getUTCFullYear()===year;d.setUTCDate(d.getUTCDate()+1)){
      const date=d.toISOString().slice(0,10),r=getChildrenDevotional(date);
      assert.ok(r,date);
      for(const value of Object.values(r))assert.ok(value.trim(),date);
      assert.ok(!titles.has(r.title),date);
      titles.add(r.title);
      assert.match(r.reference,/\d+:\d+/);
      assert.ok(existsSync(`client/public/branding/verse-card-${r.image}.webp`));
    }
    assert.equal(titles.size,year===2028?366:365);
  }
  assert.equal(getChildrenDevotional("2027-02-29"),null);
  assert.ok(getChildrenDevotional("2028-02-29"));
  assert.equal(getChildrenDevotional("2027-04-31"),null);
  assert.equal(getChildrenDevotional("not-a-date"),null);
  assert.equal(getChildrenDevotional("2027-01-01")?.title,"A brand-new year");
});
