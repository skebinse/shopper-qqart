import {getConnectPool, result} from "../db";
import {deleteCookie, getCookie} from "cookies-next";

export default async function handler(req, res) {

    await getConnectPool(async conn => {

        try {
            const encShprId = getCookie('enc_sh', {req, res});

            let query = `SELECT fnDecrypt(?, ?) AS SHPR_ID`;

            const [shprIdRow] = await conn.query(query, [encShprId, process.env.ENC_KEY]);
            const shprId = shprIdRow[0].SHPR_ID;
            
            query =`
                UPDATE T_SHPR_INFO
                   SET SHPR_SCSS_YN = 'Y'
                     , SHPR_SCSS_YMD = NOW()
                     , MDFC_DT = NOW()
                     , MDFC_ID = ?
                     , SHPR_APP_PUSH_TKN = NULL
                     , SHPR_FCM_PUSH_TKN = NULL
                     , SHPR_WEB_PUSH_TKN = NULL
                     , SHPR_DPLC_LOGIN_TKN = NULL
                 WHERE SHPR_ID = ?
                   AND SHPR_SCSS_YN = 'N'
            `;
            const [rows] = await conn.query(query, [shprId, shprId]);

            // 로그아웃 처리 (남은 쿠키로 API 호출 방지)
            deleteCookie('enc_sh', {req, res});
            deleteCookie('tkn_sh', {req, res});

            res.status(200).json(result(rows[0]));
        } catch (e) {
            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
            console.log(e)
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}