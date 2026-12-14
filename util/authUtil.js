import {getCookie} from "cookies-next";
import {result} from "../pages/api/db";
import {getProxySession, hasProxyCookie} from "./proxyUtil";

/** 새 비밀번호 설정 필요 결과 코드 (js/common.js cmm.ajax 가 /cmm/pwChg 로 보냄) */
export const PW_CHG_RESULT_CODE = '7000';

/**
 * 로그인 쇼퍼 ID 조회 (API 공통 인증)
 * - 쿠키 enc_sh 복호화 결과가 없거나 탈퇴 계정이면 9000 응답 후 null 반환
 * - checkTkn: 중복로그인 토큰(tkn_sh) 비교 (cmm/dplcLogin 과 동일 기준)
 * - respond: false 면 인증 실패 시 응답하지 않고 null 만 반환
 * - allowPwChg: true 면 관리자 비밀번호 변경 대상(SHPR_MNGR_PW_CHG_YN = 'Y')도 통과 (비밀번호 변경 API 전용)
 *   그 외에는 'Y' 인 쇼퍼에게 PW_CHG_RESULT_CODE 응답 후 null 반환
 * @param conn
 * @param req
 * @param res
 * @param options
 * @returns {Promise<number|null>}
 */
export async function getAuthShprId(conn, req, res, {checkTkn = true, respond = true, allowPwChg = false} = {}) {

    const encShprId = getCookie('enc_sh', {req, res});
    const tknSh = getCookie('tkn_sh', {req, res});

    const fail = () => {

        if(respond) {

            res.status(200).json(result('', '9000', '로그인 후 이용가능합니다.\n로그인 화면으로 이동합니다.'));
        }

        return null;
    };

    if(!encShprId) {

        return fail();
    }

    // 관리자 대행 세션: 대행 토큰(T_AUTH_TKN)이 유효하고 enc_sh 가 그 쇼퍼일 때만 통과, 중복로그인 토큰 비교는 하지 않음
    if(hasProxyCookie(req, res)) {

        const proxy = await getProxySession(conn, req, res);

        if(!proxy) {

            return fail();
        }

        const [proxyRows] = await conn.query(`
            SELECT SHPR_ID
              FROM T_SHPR_INFO
             WHERE SHPR_ID = fnDecrypt(?, ?)
               AND SHPR_SCSS_YN = 'N'
        `, [encShprId, process.env.ENC_KEY]);

        return proxyRows.length > 0 && proxyRows[0].SHPR_ID === proxy.shprId ? proxy.shprId : fail();
    }

    const [rows] = await conn.query(`
        SELECT SHPR_ID
             , SHPR_DPLC_LOGIN_TKN
             , SHPR_MNGR_PW_CHG_YN
          FROM T_SHPR_INFO
         WHERE SHPR_ID = fnDecrypt(?, ?)
           AND SHPR_SCSS_YN = 'N'
    `, [encShprId, process.env.ENC_KEY]);

    if(rows.length === 0) {

        return fail();
    }

    // 로컬에서 운영 DB 접속 시 로그인 쿠키(tkn_sh)가 발급되지 않으므로 토큰 비교 제외 (cmm/dplcLogin 과 동일)
    const isLocalProdDb = process.env.NEXT_PUBLIC_RUN_MODE === 'local' && process.env.DB_PROD_YN === 'Y';

    if(checkTkn && !isLocalProdDb && rows[0].SHPR_DPLC_LOGIN_TKN !== tknSh) {

        return fail();
    }

    // 관리자가 정한 비밀번호를 아직 바꾸지 않은 쇼퍼는 비밀번호 변경(allowPwChg) 외에는 막음
    if(!allowPwChg && rows[0].SHPR_MNGR_PW_CHG_YN === 'Y') {

        if(respond) {

            res.status(200).json(result('', PW_CHG_RESULT_CODE, '새 비밀번호를 설정해 주세요.'));
        }

        return null;
    }

    return rows[0].SHPR_ID;
}
