/**
 * 개인정보 암호화 교차 시험 (공통 형식 v1 · 5절 시험 값) — 실행: node util/prvcCryptoUtil.test.mjs
 * 시험 키는 공개 시험용(0x00~0x1f)이며 실제 키가 아니다
 */

import assert from "assert";
import {concatAddr, decryptPrvc, decryptWithKey, encryptWithKey, hmacAddr, hmacPhone, hmacWithKey, last4, maskAcno, normAddr, normPhone, readPrvcRows} from "./prvcCryptoUtil.js";

const key = Buffer.from('AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=', 'base64');

const cases = [
    ['110123456789', '000102030405060708090a0b', 'v1:AAECAwQFBgcICQoLdjPmKvfW9i67dq+yHzoRDPZy18YU4Hu7hP2Epg=='],
    ['3333-01-2345678', 'a0a1a2a3a4a5a6a7a8a9aaab', 'v1:oKGio6Slpqeoqaqr1StPHmj7M5JQVrPmMU34ANZQ1Ie/Vk8Z72q2X3BNxw=='],
    ['계좌 테스트 01', 'ffffffffffffffffffffffff', 'v1:////////////////0DJrJcI3/isO0kJbiMMp9JDj0s5ZlOypSZF2MsXqQdfZjs4='],
];

for(const [plain, ivHex, expected] of cases) {

    // (1) 시험 키 · IV 로 암호화 → 기대 값
    assert.strictEqual(encryptWithKey(plain, key, Buffer.from(ivHex, 'hex')), expected);

    // (2) 기대 값 복호화 → 평문
    assert.strictEqual(decryptWithKey(expected, key), plain);

    // (3) 태그 1바이트 변경 → 실패
    const buf = Buffer.from(expected.substring(3), 'base64');

    buf[buf.length - 1] ^= 0x01;
    assert.throws(() => decryptWithKey('v1:' + buf.toString('base64'), key));
}

// 랜덤 IV 왕복
const random = encryptWithKey('110123456789', key);

assert.notStrictEqual(random, encryptWithKey('110123456789', key));
assert.strictEqual(decryptWithKey(random, key), '110123456789');

assert.strictEqual(maskAcno('110123456789'), '********6789');
assert.strictEqual(maskAcno('1234'), '1234');
assert.strictEqual(maskAcno(''), '');
assert.strictEqual(maskAcno(null), '');

// 6절 HMAC 교차 시험 값 (시험 HMAC 키 0x20~0x3f, 실제 키 아님)
const hmacKey = Buffer.from('ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8=', 'base64');

const hmacCases = [
    ['phone', '010-1234-5678', '01012345678', 'h1:a70ae9c287c828ecb4fbb7ce48ae1b933a334a4a37f07f2b818b39a97a95a17a'],
    ['phone', '01012345678', '01012345678', 'h1:a70ae9c287c828ecb4fbb7ce48ae1b933a334a4a37f07f2b818b39a97a95a17a'],
    ['phone', ' 02 123 4567 ', '021234567', 'h1:c059ac528957770d62226d119392243606b7186cfaebf5334c5d6fcc23ceda68'],
    ['addr', '  101동  1203호 ', '101동 1203호', 'h1:ab48900d3f288baed79df6ad8ae3fcf97fa0502ba4c232b22d1b9df17267cb1a'],
    ['addr', '상가 2층 B-3', '상가 2층 B-3', 'h1:93589f8c92162f6ff4877e9fac573bd3f4264880257703eacef322be7e20b1bb'],
    ['addr', '　101동\t1203호 ', '101동 1203호', 'h1:ab48900d3f288baed79df6ad8ae3fcf97fa0502ba4c232b22d1b9df17267cb1a'],
];

for(const [kind, raw, norm, expected] of hmacCases) {

    const n = kind === 'phone' ? normPhone(raw) : normAddr(raw);

    assert.strictEqual(n, norm);
    assert.strictEqual(hmacWithKey(n, hmacKey), expected);
    assert.strictEqual(expected.length, 67);
}

// NULL · 빈 값 → null
assert.strictEqual(hmacWithKey(normPhone(null), hmacKey), null);
assert.strictEqual(hmacWithKey(normPhone('--'), hmacKey), null);
assert.strictEqual(hmacWithKey(normAddr('   '), hmacKey), null);
assert.strictEqual(hmacWithKey(normAddr('　'), hmacKey), null);

// 공백 8종만 정규화 (\s 에 들어가는 U+FEFF · U+2003 은 그대로 둔다)
assert.strictEqual(normAddr('a\t\n\u000B\f\r  　b'), 'a b');
assert.strictEqual(normAddr('﻿a b'), '﻿a b');
assert.strictEqual(await hmacPhone(''), null);
assert.strictEqual(await hmacAddr(null), null);

// 7절 뒤 4자리
assert.strictEqual(last4('010-1234-5678'), '5678');
assert.strictEqual(last4(' 02 123 4567 '), '4567');
assert.strictEqual(last4('123'), null);
assert.strictEqual(last4(null), null);

// HMAC 키 env 가 없으면 HMAC 만 실패 (데이터 키 함수는 영향 없음)
const savedHmacEnv = process.env.PRVC_HMAC_KEY_V1;

delete process.env.PRVC_HMAC_KEY_V1;
await assert.rejects(() => hmacPhone('010-1234-5678'), /PRVC_HMAC_KEY_V1 미설정/);
await assert.rejects(() => hmacAddr('101동'), /PRVC_HMAC_KEY_V1 미설정/);
assert.strictEqual(decryptWithKey(encryptWithKey('110123456789', key), key), '110123456789');
assert.strictEqual(await decryptPrvc('평문값'), '평문값');

// 3-5 읽기: 주소 합치기는 MySQL CONCAT 과 같이 NULL 이면 NULL, 평문 행은 그대로
assert.strictEqual(concatAddr('서울 강남구 테헤란로 1', '101동 1203호'), '서울 강남구 테헤란로 1 101동 1203호');
assert.strictEqual(concatAddr('서울', ''), '서울 ');
assert.strictEqual(concatAddr('서울', null), null);
assert.strictEqual(concatAddr(null, '101동'), null);
const plainRows = [{ODER_DELY_DTPT_ADDR: '101동', ODER_JOIN_ENTH_PW: null, ETC: 'v1:그대로'}];
await readPrvcRows(plainRows, ['ODER_DELY_DTPT_ADDR', 'ODER_JOIN_ENTH_PW', 'NO_COL'], 0);
assert.deepStrictEqual(plainRows, [{ODER_DELY_DTPT_ADDR: '101동', ODER_JOIN_ENTH_PW: null, ETC: 'v1:그대로'}]);

if(savedHmacEnv !== undefined) {

    process.env.PRVC_HMAC_KEY_V1 = savedHmacEnv;
}

console.log('prvcCryptoUtil 시험 통과 (v1 교차 시험 값 3개, h1 시험 값 6개, last4 시험 값 3개)');
