import assert from "node:assert/strict";
import test from "node:test";
import {estimateShopPrice} from "./shop-estimates";
import {shopCurrencies} from "../shared/shop-countries";
import {musicRegions,readMusicPrices} from "./music-regions";
import {ministryShopPrice} from "./ministry-shop-pricing";
import {formatMusicPrice} from "../shared/music-regions";

const book={id:"book",sourcePrice:"$4.99",kind:"Book"};
test("every configured market retains the checkout currency",()=>{
  for (const [code,region] of Object.entries(musicRegions)) assert.equal(shopCurrencies[code],region.currency,code);
  for (const currency of Object.values(shopCurrencies)) new Intl.NumberFormat("en",{style:"currency",currency}).format(1);
});
test("Nigerian shop uses the regional price in kobo",()=>{
  const p=ministryShopPrice(book,"NG",readMusicPrices())!;
  assert.equal(p.currency,"NGN");
  assert.equal(p.amount,199600);
  assert.match(formatMusicPrice(p.amount,p.currency),/₦\s?1,996/);
});
test("unconfigured markets get non-payable estimates only",()=>{
  const p=estimateShopPrice(book,"JP","JPY",150)!;
  assert.equal(p.estimateMajor,748.5);
  assert.equal(p.ready,false);
  assert.equal(p.stripeSupported,false);
  assert.equal(estimateShopPrice(book,"JP","JPY"),null);
  assert.equal(estimateShopPrice({...book,sourcePrice:""},"JP","JPY",150),null);
});
