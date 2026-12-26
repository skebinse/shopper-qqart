import {getConnectPool, result} from "../db";
import {getCookie} from "cookies-next";

export default async function handler(req, res) {

    await getConnectPool(async conn => {

        const param = req.body;
        const encShprId = getCookie('enc_sh', {req, res});
        // 업무시작 잠금 이름 (잠금을 얻었을 때만 값이 있음)
        let lockName = '';

        try {

            // 업무시작은 쇼퍼별로 한 번에 하나씩 처리 (2026-12-26 중복 업무시작 방지)
            // - 시작 요청이 동시에 두 번 오면 둘 다 아래 조회에서 0건을 보고 두 건이 등록됐음
            // - 잠금 이름은 바스키 쇼퍼(shopper.baskydeli.co.kr api/shpr/dutj)와 같아야 함 (같은 DB, 같은 테이블)
            if(param.type === 'start') {

                const [lockRows] = await conn.query(`
                    SELECT A.LOCK_NAME, GET_LOCK(A.LOCK_NAME, 10) AS LOCK_YN
                      FROM (SELECT CONCAT('SHPR_DUTJ_', fnDecrypt(?, ?)) AS LOCK_NAME) A
                `, [encShprId, process.env.ENC_KEY]);

                if(Number(lockRows[0].LOCK_YN) !== 1) {
                    throw new Error('업무시작 잠금 실패');
                }
                lockName = lockRows[0].LOCK_NAME;
            }

            // 금일 업무시작 여부
            let query = `
                SELECT COUNT(*) AS CNT 
                     , fnDecrypt(?, ?) AS SHPR_ID
                  FROM T_SHPR_DUTJ_MAG
                 WHERE SHPR_ID = fnDecrypt(?, ?)
                   AND SHPR_DUTJ_YMD = DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 9 HOUR), '%Y-%m-%d')
                   AND SHPR_DUTJ_END_DT IS NULL
                `;

            let [row] = await conn.query(query, [encShprId, process.env.ENC_KEY, encShprId, process.env.ENC_KEY]);

            if(param.type === 'start') {

                if(row[0].CNT === 0) {

                    query = `
                        INSERT INTO T_SHPR_DUTJ_MAG (
                            SHPR_ID,
                            SHPR_DUTJ_YMD,
                            SHPR_DUTJ_STRT_DT,
                            SHPR_DUTJ_STRT_LAT,
                            SHPR_DUTJ_STRT_LOT,
                            SHPR_DUTJ_STRT_PSIT
                        ) VALUES (
                             fnDecrypt(?, ?),
                             DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 9 HOUR), '%Y-%m-%d'),
                             NOW(),
                             ?,
                             ?,
                             ?
                        )
                    `;

                    await conn.query(query, [encShprId, process.env.ENC_KEY, param.lat, param.lon, param.shprDutjStrtPsit]);
                }
            } else if(param.type === 'end') {

                if(row[0].CNT > 0) {
                    query = `
                        UPDATE T_SHPR_DUTJ_MAG
                           SET SHPR_DUTJ_END_DT = NOW()
                         WHERE SHPR_ID = fnDecrypt(?, ?)
                           AND SHPR_DUTJ_YMD = DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 9 HOUR), '%Y-%m-%d')
                           AND SHPR_DUTJ_END_DT IS NULL
                    `;

                    await conn.query(query, [encShprId, process.env.ENC_KEY]);
                }
            }

            res.status(200).json(result(row[0]));
        } catch (e) {
            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
            console.log(e)
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        } finally {

            // 커넥션은 풀로 돌아가 재사용되므로 잠금을 꼭 풀어야 함
            if(lockName) {
                await conn.query(`SELECT RELEASE_LOCK(?)`, [lockName]);
            }
        }
    });
}