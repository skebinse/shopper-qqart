/**
 * 개인정보 암호화 (공통 형식 v1) — 서버 전용
 * 형식: 'v1:' + base64( IV 12바이트 | 암호문 | GCM 태그 16바이트 ), AES-256-GCM, AAD 없음
 * www · 바스키 쇼퍼 웹과 같은 형식이어야 한다 (총괄 docs/20261120_개인정보암호화/암호화_형식.md)
 * env: PRVC_DATA_KEY_V1 — KMS 로 암호화된 데이터 키(base64). 첫 사용 시 KMS Decrypt 로 풀어 메모리에만 둔다
 * 검색용 (형식 문서 6~7절): 'h1:' + HMAC-SHA256 소문자 hex 64자 (env PRVC_HMAC_KEY_V1, 데이터 키와 다른 키) · 전화번호 뒤 4자리(평문)
 * 평문 키 · 원문 · HMAC 값은 로그 · 응답 · 에러 메시지에 남기지 않는다
 */

import crypto from "crypto";
import AWS from "aws-sdk";

const PREFIX_V1 = 'v1:';
const IV_LEN = 12;
const TAG_LEN = 16;
const ENCRYPTION_CONTEXT = {app: 'qqcart', purpose: 'prvc'};

const PREFIX_H1 = 'h1:';

/**
 * env 의 KMS 암호화 키(base64)를 풀어 평문 32바이트를 메모리에 캐시하는 함수를 만든다
 * 키마다 따로 캐시하므로 한 키가 없거나 실패해도 다른 키는 영향받지 않는다. 실패하면 다음 호출에서 다시 시도한다
 * @param envName
 * @param keyNm 에러 메시지용 이름
 * @returns {function(): Promise<Buffer>}
 */
function kmsKeyLoader(envName, keyNm) {

    let keyPromise = null;

    return () => {

        if(!keyPromise) {

            const blob = process.env[envName];

            if(!blob) {

                return Promise.reject(new Error(envName + ' 미설정'));
            }

            const kms = new AWS.KMS({region: 'ap-northeast-2'});

            keyPromise = kms.decrypt({CiphertextBlob: Buffer.from(blob, 'base64'), EncryptionContext: ENCRYPTION_CONTEXT}).promise()
                .then(res => {

                    const key = Buffer.from(res.Plaintext);

                    if(key.length !== 32) {

                        throw new Error(keyNm + ' 길이 오류');
                    }

                    return key;
                })
                .catch(e => {

                    keyPromise = null;
                    throw new Error('KMS ' + keyNm + ' 복호화 실패: ' + (e?.code || e?.name || 'ERROR'));
                });
        }

        return keyPromise;
    };
}

// 데이터 키(암복호화, v1) · HMAC 키(검색용, h1) — 서로 다른 키
const getDataKey = kmsKeyLoader('PRVC_DATA_KEY_V1', '데이터 키');
const getHmacKey = kmsKeyLoader('PRVC_HMAC_KEY_V1', 'HMAC 키');

/**
 * 키 · IV 를 받아 암호화 (시험 값 확인용으로 IV 를 넘길 수 있게 분리. 실제 저장은 encryptPrvc 사용)
 * @param plain
 * @param key
 * @param iv
 * @returns {string}
 */
export function encryptWithKey(plain, key, iv = crypto.randomBytes(IV_LEN)) {

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);

    return PREFIX_V1 + Buffer.concat([iv, enc, cipher.getAuthTag()]).toString('base64');
}

/**
 * 키를 받아 'v1:' 값 복호화 — 형식 · 태그가 맞지 않으면 예외
 * @param value
 * @param key
 * @returns {string}
 */
export function decryptWithKey(value, key) {

    const buf = Buffer.from(String(value).substring(PREFIX_V1.length), 'base64');

    if(buf.length < IV_LEN + TAG_LEN) {

        throw new Error('암호문 길이 오류');
    }

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, IV_LEN));

    decipher.setAuthTag(buf.subarray(buf.length - TAG_LEN));

    return Buffer.concat([decipher.update(buf.subarray(IV_LEN, buf.length - TAG_LEN)), decipher.final()]).toString('utf8');
}

/**
 * 'v1:' 로 암호화된 값인지
 * @param value
 * @returns {boolean}
 */
export function isEncrypted(value) {

    return typeof value === 'string' && value.startsWith(PREFIX_V1);
}

/**
 * 저장용 암호화 — NULL · 빈 값은 그대로 둔다. 키를 못 얻으면 예외(평문으로 저장하지 않도록 호출자가 저장을 거부)
 * @param plain
 * @returns {Promise<string|null|undefined>}
 */
export async function encryptPrvc(plain) {

    if(plain === null || plain === undefined || plain === '') {

        return plain;
    }

    return encryptWithKey(plain, await getDataKey());
}

/**
 * 읽기용 복호화 — 이행 기간에는 'v1:' 가 아니면 평문으로 그대로 돌려준다. 실패하면 예외
 * @param value
 * @returns {Promise<string>}
 */
export async function decryptPrvc(value) {

    if(!isEncrypted(value)) {

        return value;
    }

    return decryptWithKey(value, await getDataKey());
}

/**
 * 화면 표시용 복호화 — 예외를 던지지 않는다. 실패하면 빈 값을 돌려주고 로그에는 쇼퍼 ID 만 남긴다
 * @param value
 * @param shprId
 * @returns {Promise<string>}
 */
export async function readPrvc(value, shprId) {

    try {

        return await decryptPrvc(value);
    } catch (e) {

        console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
        console.log('개인정보 복호화 실패 shprId=' + shprId, e?.message);
        return '';
    }
}

/**
 * 조회 결과 행들의 개인정보 컬럼을 그 자리에서 복호화한다 (readPrvc 규칙: 'v1:' 가 아니면 그대로, 실패하면 빈 값)
 * @param rows
 * @param cols 복호화할 컬럼명 배열 (행에 없는 컬럼은 건너뜀)
 * @param shprId 로그용
 * @returns {Promise<*>} rows
 */
export async function readPrvcRows(rows, cols, shprId) {

    for(const row of (rows || [])) {

        for(const col of cols) {

            if(row && col in row) {

                row[col] = await readPrvc(row[col], shprId);
            }
        }
    }

    return rows;
}

/**
 * SQL CONCAT(a, ' ', b) 를 앱에서 대신한다 — 둘 중 하나라도 NULL 이면 NULL (MySQL CONCAT 과 같음)
 * @param addr
 * @param dtptAddr
 * @returns {string|null}
 */
export function concatAddr(addr, dtptAddr) {

    if(addr == null || dtptAddr == null) {

        return null;
    }

    return addr + ' ' + dtptAddr;
}

/**
 * 계좌번호 마스킹 — 뒤 4자리만 보이고 앞은 '*' (4자리 이하는 그대로)
 * @param acno
 * @returns {string}
 */
export function maskAcno(acno) {

    const str = String(acno ?? '');

    return str.length > 4 ? '*'.repeat(str.length - 4) + str.slice(-4) : str;
}

/**
 * 전화번호 정규화 — 숫자만 남긴다 (010-1234-5678 = 01012345678)
 * @param raw
 * @returns {string}
 */
export function normPhone(raw) {

    return String(raw ?? '').replace(/[^0-9]/g, '');
}

// 주소 정규화 공백 8종 (형식 문서 6절): TAB LF VT FF CR 스페이스 NBSP 전각 공백 — 언어마다 범위가 다른 \s 는 쓰지 않는다
const ADDR_SPACE_RE = /[\t\n\u000B\f\r  　]+/g;

/**
 * 주소 정규화 — 공백 8종의 연속을 스페이스 한 칸으로 바꾸고 앞뒤 스페이스 제거
 * @param raw
 * @returns {string}
 */
export function normAddr(raw) {

    const str = String(raw ?? '').replace(ADDR_SPACE_RE, ' ');
    const start = str.startsWith(' ') ? 1 : 0;
    const end = str.length > start && str.endsWith(' ') ? str.length - 1 : str.length;

    return str.substring(start, end);
}

/**
 * 키를 받아 정규화된 값의 'h1:' HMAC 계산 (시험 값 확인용으로 분리. 실제 사용은 hmacPhone / hmacAddr)
 * @param norm 정규화한 값 — 빈 값이면 null
 * @param key
 * @returns {string|null}
 */
export function hmacWithKey(norm, key) {

    if(!norm) {

        return null;
    }

    return PREFIX_H1 + crypto.createHmac('sha256', key).update(norm, 'utf8').digest('hex');
}

/**
 * 전화번호 검색용 HMAC — NULL · 빈 값(정규화 후 포함)은 null. 키를 못 얻으면 예외(저장 거부 · 검색 조건 실패 처리는 호출자)
 * @param raw
 * @returns {Promise<string|null>}
 */
export async function hmacPhone(raw) {

    const norm = normPhone(raw);

    return !norm ? null : hmacWithKey(norm, await getHmacKey());
}

/**
 * 주소 검색용 HMAC — NULL · 빈 값(정규화 후 포함)은 null. 키를 못 얻으면 예외
 * @param raw
 * @returns {Promise<string|null>}
 */
export async function hmacAddr(raw) {

    const norm = normAddr(raw);

    return !norm ? null : hmacWithKey(norm, await getHmacKey());
}

/**
 * 전화번호 뒤 4자리(평문) — 숫자만 남긴 뒤 끝 4자리, 4자리 미만이면 null
 * @param raw
 * @returns {string|null}
 */
export function last4(raw) {

    const norm = normPhone(raw);

    return norm.length < 4 ? null : norm.slice(-4);
}
