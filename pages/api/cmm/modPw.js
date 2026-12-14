import {getConnectPool, result} from "../db";
import {getAuthShprId} from "../../../util/authUtil";

/** 비밀번호 규칙 (js/common.js cmm.util.checkPassword 와 동일) : 6자리 이상, 영문·숫자·특수기호(@$!%*#?&) 포함 */
const PW_REG_EXP = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&])[A-Za-z\d@$!%*#?&]{6,}$/;

/**
 * 새 비밀번호 설정
 * - 관리자가 등록·비밀번호 변경한 쇼퍼(SHPR_MNGR_PW_CHG_YN = 'Y')가 로그인 직후 호출
 * - 저장 시 SHPR_MNGR_PW_CHG_YN = 'N' 으로 함께 변경
 */
export default async function handler(req, res) {

    if(req.method !== 'POST') {

        res.status(405).json(result('', '9999', '잘못된 요청입니다.'));
        return;
    }

    await getConnectPool(async conn => {

        try {

            const shprId = await getAuthShprId(conn, req, res, {allowPwChg: true});

            if(!shprId) {

                return;
            }

            const newPw = String(req.body.newPw || '');
            const newPwCfm = String(req.body.newPwCfm || '');

            if(!newPw) {

                res.status(200).json(result('', '1001', '새 비밀번호를 입력해 주세요.'));
                return;
            }

            if(newPw !== newPwCfm) {

                res.status(200).json(result('', '1002', '비밀번호가 서로 다릅니다.'));
                return;
            }

            if(!PW_REG_EXP.test(newPw) || newPw.length > 50) {

                res.status(200).json(result('', '1003', '비밀번호는 최소 6자리 이상으로\n알파벳, 숫자, 특수기호가 포함되어야 합니다.'));
                return;
            }

            const [rows] = await conn.query(`
                SELECT SHPR_MNGR_PW_CHG_YN
                     , IF(SHPR_LOGIN_PW = SHA2(?, 256), 'Y', 'N') AS SAME_PW_YN
                  FROM T_SHPR_INFO
                 WHERE SHPR_ID = ?
            `, [newPw, shprId]);

            if(rows.length === 0 || rows[0].SHPR_MNGR_PW_CHG_YN !== 'Y') {

                res.status(200).json(result('', '1004', '비밀번호를 변경할 수 없습니다.'));
                return;
            }

            if(rows[0].SAME_PW_YN === 'Y') {

                res.status(200).json(result('', '1005', '관리자가 정한 비밀번호와 다른 비밀번호를 입력해 주세요.'));
                return;
            }

            await conn.query(`
                UPDATE T_SHPR_INFO
                   SET SHPR_LOGIN_PW = SHA2(?, 256)
                     , SHPR_MNGR_PW_CHG_YN = 'N'
                     , MDFC_DT = NOW()
                     , MDFC_ID = ?
                 WHERE SHPR_ID = ?
                   AND SHPR_MNGR_PW_CHG_YN = 'Y'
            `, [newPw, shprId, shprId]);

            res.status(200).json(result({result: 1}));
        } catch (e) {

            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium' } ).format(new Date()));
            console.log(e);
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}
