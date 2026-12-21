import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getDownloadAccess} from './download-access';
import {isMinistryShopAdminEmail} from '../shared/ministry-shop-access';

test('only the two named verified owner emails receive lifetime free downloads',()=>{
 for(const email of ['365ddevotional@gmail.com','smefas37@gmail.com','  SMEFAS37@GMAIL.COM  ']){
  assert.equal(isMinistryShopAdminEmail(email),true);
  assert.equal(getDownloadAccess({email,email_verified:true}).lifetimeFreeDownloads,true);
  for(const email_verified of [false,undefined,'true',1])assert.equal(getDownloadAccess({email,email_verified}).lifetimeFreeDownloads,false);
 }
 for(const email of ['reader@example.com','other@gmail.com','third@gmail.com','fourth@gmail.com','365ddevotional+test@gmail.com','smefas37@gmail.com.example.com','smefas37@gmail.com\nother@gmail.com','',null,undefined,42]){
  assert.equal(getDownloadAccess({email,email_verified:true}).lifetimeFreeDownloads,false,String(email));
 }
});
