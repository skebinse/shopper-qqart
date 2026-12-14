import {getConnectPool, result} from "../db";
import {getCookie, setCookie} from "cookies-next";
import {getKakaoUserId} from "../../../util/kakaoUtil";

export default async function handler(req, res) {

    await getConnectPool(async conn => {

        const param = req.body;
        const encShprId = getCookie('enc_sh', {req, res});

        try {

            if(process.env.NEXT_PUBLIC_RUN_MODE === 'local' && process.env.DB_PROD_YN === 'Y') {

                const [rows] = await conn.query(`
                            SELECT 1 AS IS_LOGIN
                                 , A.SHPR_NCNM
                                 , A.SHPR_ADDR
                                 , A.SHPR_GRD_CD
                                 , TO_BASE64(AES_ENCRYPT(A.SHPR_ID, ?)) AS ENC_SHPR_ID
                                 , fnGetAtchFileList(A.SHPR_PRFL_ATCH_FILE_UUID) AS SHPR_PRFL_FILE
                                 , DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 9 HOUR), '%Y%m%d') AS LOING_DT
                                 , 'v1.0' AS LOGIN_VER
                            FROM T_SHPR_INFO A
                            WHERE A.SHPR_ID = ?`,
                    [process.env.ENC_KEY, param.userId]);
                const item = rows[0];

                setCookie('enc_sh', item.ENC_SHPR_ID, {
                    req, res, maxAge: 2592000, sameSite: 'strict', httpOnly: true,  secure: true
                });

                res.status(200).json(result(item));
            } else {

                // 카카오 로그인: 클라이언트가 보낸 회원번호 대신 액세스 토큰으로 카카오에서 확인한 회원번호 사용
                if(param.userSnsType === 'KAKAO') {

                    const kakaoUserId = await getKakaoUserId(param.kakaoAccessToken);

                    if(!kakaoUserId) {

                        res.status(200).json(result('', '9999', '카카오 인증정보가 유효하지 않습니다.\n다시 로그인해 주세요.'));
                        return;
                    }

                    param.userCrctno = kakaoUserId;
                }

                const [rows] = await conn.query(`call spGetShprLogin(?, ?, ?, ?, ?, ?, ?, ?)`, [encShprId, param.userCrctno, param.userSnsType, process.env.ENC_KEY, param.userId, param.userPw, (param.appToken === 'null' ? '' : param.appToken), process.env.NEXT_PUBLIC_SYSTEM]);
                const item = rows[0][0];

                // 쿠키 등록
                if(item.IS_LOGIN === 1) {
                    setCookie('enc_sh', item.ENC_SHPR_ID, {
                        req, res, maxAge: 2592000, sameSite: 'strict', httpOnly: process.env.NEXT_PUBLIC_RUN_MODE !== 'local',  secure: process.env.NEXT_PUBLIC_RUN_MODE !== 'local'
                    });
                    setCookie('tkn_sh', item.SHPR_DPLC_LOGIN_TKN, {
                        req, res, maxAge: 2592000, sameSite: 'strict', httpOnly: process.env.NEXT_PUBLIC_RUN_MODE !== 'local',  secure: process.env.NEXT_PUBLIC_RUN_MODE !== 'local'
                    });

                    // 관리자 비밀번호 변경 여부 (관리자가 등록·비밀번호 변경한 쇼퍼는 'Y' → 새 비밀번호 설정 화면으로)
                    const [pwRows] = await conn.query(`
                        SELECT SHPR_MNGR_PW_CHG_YN
                          FROM T_SHPR_INFO
                         WHERE SHPR_ID = fnDecrypt(?, ?)
                    `, [item.ENC_SHPR_ID, process.env.ENC_KEY]);

                    res.status(200).json(result({
                        SHPR_MNGR_PW_CHG_YN: pwRows.length > 0 ? pwRows[0].SHPR_MNGR_PW_CHG_YN : 'N',
                        IS_LOGIN: item.IS_LOGIN,
                        SHPR_ADDR: item.SHPR_ADDR,
                        LOING_DT: item.LOING_DT,
                        SHPR_NCNM: item.SHPR_NCNM,
                        SHPR_PRFL_FILE: item.SHPR_PRFL_FILE,
                        LOGIN_VER: item.LOGIN_VER,
                        SHPR_GRD_CD: item.SHPR_GRD_CD,
                    }));
                } else {

                    res.status(200).json(result(item));
                }
            }
        } catch (e) {
            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium' } ).format(new Date()));
            console.log(e)
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}