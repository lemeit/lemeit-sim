import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
const file=p=>readFileSync(new URL('../../../'+p,import.meta.url));
// Alfa del píxel (0,0): en la primera fila el primer píxel nunca depende del filtro PNG.
function cornerAlpha(buf){assert.equal(buf.toString('latin1',12,16),'IHDR');assert.equal(buf[24],8);assert.equal(buf[25],6,'PNG RGBA');const idat=[];for(let o=8;o<buf.length;){const len=buf.readUInt32BE(o),type=buf.toString('latin1',o+4,o+8);if(type==='IDAT')idat.push(buf.subarray(o+8,o+8+len));o+=12+len;}return inflateSync(Buffer.concat(idat))[4];}
test('los íconos instalables de Online tienen las esquinas redondeadas como Desktop',()=>{for(const n of [192,512])assert.equal(cornerAlpha(file(`site/assets/pwa-icon-${n}.png`)),0);});
test('Desktop usa sus propios íconos con insignia, no los de Online',()=>{const build=file('desktop/src-tauri/build.rs').toString();assert.match(build,/assets\/icon-desktop-512\.png/);assert.match(build,/assets\/icon-desktop\.ico/);assert.match(file('desktop/scripts/build-windows.ps1').toString(),/desktop\/assets\/icon-desktop\.ico/);const deb=file('desktop/scripts/build-debian.sh').toString();assert.match(deb,/icon-desktop-\$size\.png/);assert.doesNotMatch(deb,/site\/assets\/(favicon\.svg|icon-512\.png)/);for(const n of [48,64,128,256,512])assert.equal(cornerAlpha(file(`desktop/assets/icon-desktop-${n}.png`)),0);const ico=file('desktop/assets/icon-desktop.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),7);});
