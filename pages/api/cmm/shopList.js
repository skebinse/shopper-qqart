import {getConnectPool, result} from "../db";
import {SHOP_HLDY_YN_SQL} from "../../../util/shopHldyUtil";

export default async function handler(req, res) {

    await getConnectPool(async conn => {

        try {

            // 일자(YYYY-MM-DD)를 받으면 그 날 휴무 여부(HLDY_YN)를 함께 조회
            const ymd = req.body?.date;
            const query = `
                SELECT AA.SHOP_ID
                     , AA.SHOP_NM
                     , ${!!ymd ? SHOP_HLDY_YN_SQL : "'N'"} AS HLDY_YN
                  FROM T_SHOP_MAG AA
                 WHERE SHOP_SHPR_EXPO_YN = 'Y'
                   AND SHOP_DEL_YN = 'N'
                   AND SHOP_EXPO_YN = 'Y'
              ORDER BY SHOP_NM
            `;

            const [rows, fields] = await conn.query(query, !!ymd ? [ymd, ymd] : []);

            res.status(200).json(result(rows));
        } catch (e) {

            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
            console.log(e);
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}
