import {getConnectPool, result} from "../db";
import cmm from "../../../js/common";
import {getCookie} from "cookies-next";
import {hasProxyCookie} from "../../../util/proxyUtil";
import {concatAddr, readPrvc} from "../../../util/prvcCryptoUtil";

export default async function handler(req, res) {

    await getConnectPool(async conn => {

        const param = req.body;
        const encShprId = getCookie('enc_sh', {req, res});
        let query = '';

        try {

            query = `SELECT fnDecrypt(?, ?) AS SHPR_ID`;

            const [shprIdRow] = await conn.query(query, [encShprId, process.env.ENC_KEY]);
            const shprId = shprIdRow[0].SHPR_ID;

            // 접속 로그
            // 관리자 대행 중에는 접속 로그·앱 푸시 토큰을 남기지 않음 (쇼퍼 기기 통계 오염 방지)
            const isProxy = hasProxyCookie(req, res);

            if (param.isLog === 'true' && process.env.DB_PROD_YN !== 'Y' && !isProxy) {

                const userAgent = req ? req.headers['user-agent'] : navigator.userAgent;
                const ip = req.headers["x-real-ip"] || req.connection.remoteAddress;
                const protocol = req ? 'https:' : 'http:'
                const host = req
                    ? req.headers['x-forwarded-host'] || req.headers['host']
                    : window.location.host

                query = `
                    INSERT INTO T_ACES_LOG(ACES_LOG_BROW, ACES_LOG_SCRN_URL, ACES_LOG_IP, SHPR_ID, APP_YN)
                    VALUES (?, ?, ?, ?, ?)
                `;

                await conn.query(query, [userAgent, protocol + '//' + host, ip, shprId, param.appYn]);
            }

            // 미배치 리스트
            query = `CALL spGetBtchNoList(?)`;

            const [rows] = await conn.query(query, [shprId]);
            const data = (!rows || rows.length === 0) ? [] : rows[0];

            if(data.length > 0 && data[0].resultCode === '9000') {

                res.status(200).json(result(null, '9000', data[0].resultMsg));

                return;
            } else if(data.length > 0 && data[0].resultCode === '가입승인실패') {

                res.status(200).json(result({isEntApv: false, shprEntRefuRsn: data[0].SHPR_ENT_REFU_RSN}));

                return;
            } else if(data.length > 0 && data[0].resultCode === '업무미시작') {

                res.status(200).json(result({isDutjStrt: false, isEntApv: true}));

                return;
            }

            // 미배치 배송지: SP 가 CONCAT(주소, ' ', 상세 주소) 로 내려 상세 주소가 'v1:' 암호문이면 그대로 보인다
            // 마지막 ' v1:' 뒤를 상세 주소 암호문으로 보고 복호화해서 다시 합친다 (base64 라 공백 없음). 없으면(평문 · NULL) 그대로
            for(const row of data) {

                const fullAddr = row?.ODER_DELY_FULL_ADDR;
                const idx = typeof fullAddr === 'string' ? fullAddr.lastIndexOf(' v1:') : -1;

                if(idx >= 0) {

                    row.ODER_DELY_FULL_ADDR = concatAddr(fullAddr.substring(0, idx), await readPrvc(fullAddr.substring(idx + 1), shprId));
                }
            }

            // 앱 토큰 저장
            if(!!param.appToken && !isProxy) {

                query = `SELECT SHPR_APP_PUSH_TKN
                           FROM T_SHPR_INFO
                          WHERE SHPR_ID = ?`;

                const [shprAppPushTkn] = await conn.query(query, [shprId]);

                // 토큰 정보가 다를 경우
                if(shprAppPushTkn[0].SHPR_APP_PUSH_TKN !== param.appToken) {

                    query = `UPDATE T_SHPR_INFO
                                SET SHPR_APP_PUSH_TKN = ?
                              WHERE SHPR_ID = ?`;

                    await conn.query(query, [param.appToken, shprId]);
                }
            }

            // 배치 리스트
            query = `
            SELECT AA.ODER_MNGR_RGI_YN
                 , AA.ODER_RPRE_NO
                 , AA.ODER_PGRS_STAT
                 , AA.SHOP_NM
                 , AA.PROD_CNT
                 , AA.SHOP_FULL_ADDR
                 , AA.ODER_DELY_ADDR AS TMP_ODER_DELY_ADDR
                 , AA.ODER_DELY_DTPT_ADDR AS TMP_ODER_DELY_DTPT_ADDR
                 , AA.ODER_USER_ID
                 , AA.ODER_KD
                 , AA.ODER_DRC_LDTN_YN
                 , AA.ODER_DELY_SLCT_VAL
                 , AA.ODER_DRC_LDTN_AMT
                 , AA.ODER_DELY_DTC
                 , AA.SHPR_ADJ_POIN
                 , AA.ODER_OPTM_DTC_SEQ
                 , DATE_FORMAT(AA.ODER_DELY_YMD, '%m월 %d일') AS ODER_DELY_YMD
                 , AA.ODER_DELY_HH
                 , CEIL(TRUNCATE(AA.SLIN_DTC, 0) / 100) / 10 AS SLIN_DTC
                 , FORMAT(fnGetShprDelyDtcAmt(AA.ODER_USER_ID, AA.SHPR_ID, AA.ODER_DELY_DTC) + ODER_SHPR_TIP_AMT, 0) AS DELY_AMT
                 , fnGetAtchFileList(AA.SHOP_RRSN_ATCH_FILE_UUID) AS SHOP_RRSN_ATCH_FILE_LIST
                 , CASE 
                    WHEN AA.ODER_URG_DELY_MI != '' THEN ''
                   ELSE ODER_PIUP_FRCS_MI END AS ODER_PIUP_FRCS_MI
                 , AA.BTCH_ODER_PGRS_MI
                 , CASE 
                    WHEN AA.ODER_URG_DELY_MI != '' THEN AA.ODER_URG_DELY_MI - TIMESTAMPDIFF(MINUTE, AA.ODER_REQ_YMD, DATE_ADD(NOW(), INTERVAL 9 HOUR))
                   ELSE '' END AS BTCH_RGI_PGRS_MI
                 , AA.ODER_DELY_ADDR_LAT
                 , AA.ODER_DELY_ADDR_LOT
                 , AA.SHOP_ID
                 , AA.ODER_DELY_ARTG
                 , AA.EXCP_OVER
                 , AA.EXCP_PKG
                 , IFNULL(AA.ODER_BOX_NCN, 1) AS ODER_BOX_NCN
                 , AA.SHOP_ADDR_LAT
                 , AA.SHOP_ADDR_LOT
              FROM (
                SELECT AA.ODER_MNGR_RGI_YN
                     , fnGetOderReqYmd(AA.ODER_MNGR_RGI_YN, AA.ODER_REQ_YMD) AS ODER_REQ_YMD
                     , AA.ODER_RPRE_NO
                     , AA.ODER_PGRS_STAT
                     , AA.ODER_USER_ID
                     , AA.ODER_DELY_DTC
                     , AA.ODER_REQ_APV_DT
                     , AA.ODER_KD
                     , AA.ODER_SHPR_TIP_AMT
                     , AA.ODER_DELY_SLCT_VAL
                     , AA.ODER_DELY_YMD
                     , AA.ODER_DELY_HH
                     , AA.ODER_URG_DELY_MI
                     , AA.SHPR_ADJ_POIN
                     , AA.ODER_BOX_NCN
                     , IFNULL(AA.ODER_OPTM_DTC_SEQ, 99) AS ODER_OPTM_DTC_SEQ
                     , AA.ODER_DELY_ARTG
                     , BB.SHOP_NM
                     , BB.SHOP_RRSN_ATCH_FILE_UUID
                     , AA.ODER_DELY_ADDR
                     , CONCAT(BB.SHOP_ADDR, ' ' , BB.SHOP_DTPT_ADDR) AS SHOP_FULL_ADDR
                     , AA.ODER_DELY_DTPT_ADDR
                     , IFNULL(DD.PROD_CNT, 0) AS PROD_CNT
                     , IFNULL(DD.SPBK_DELY_DTC, 0) AS SPBK_DELY_DTC
                     , BB.SHOP_ID
                     , BB.SHOP_ADDR_LAT
                     , BB.SHOP_ADDR_LOT
                     , ST_DISTANCE_SPHERE(POINT(BB.SHOP_ADDR_LAT, BB.SHOP_ADDR_LOT), POINT(EE.SHPR_ADDR_LAT, EE.SHPR_ADDR_LOT)) AS SLIN_DTC
                     , EE.SHPR_ID
                     , AA.ODER_DRC_LDTN_YN
                     , AA.ODER_PIUP_FRCS_MI
                     , IFNULL(AA.ODER_DRC_LDTN_AMT, 0) AS ODER_DRC_LDTN_AMT
                     , CASE 
                        WHEN AA.ODER_DELY_SLCT_VAL = 'resv' THEN TIMESTAMPDIFF(MINUTE, STR_TO_DATE(CONCAT(AA.ODER_DELY_YMD, ' ', SUBSTRING(AA.ODER_DELY_HH, 1, 5)), '%Y-%m-%d %H:%i'), DATE_ADD(NOW(), INTERVAL 9 HOUR))
                       ELSE TIMESTAMPDIFF(MINUTE, AA.ODER_REQ_YMD, NOW()) END AS BTCH_ODER_PGRS_MI
                     , AA.ODER_DELY_ADDR_LAT
                     , AA.ODER_DELY_ADDR_LOT
                     , (SELECT COUNT(1) FROM T_ODER_EXCP A WHERE A.ODER_USER_ID = AA.ODER_USER_ID AND A.ODER_EXCP_KD = '과적') AS EXCP_OVER
                     , (SELECT COUNT(1) FROM T_ODER_EXCP A WHERE A.ODER_USER_ID = AA.ODER_USER_ID AND A.ODER_EXCP_KD = '주차비') AS EXCP_PKG
                  FROM T_ODER_USER_INFO AA
                       INNER JOIN T_SHOP_MAG BB
                    ON BB.SHOP_ID = AA.SHOP_ID
                       INNER JOIN T_USER_INFO CC
                    ON CC.USER_ID = AA.USER_ID
                   AND CC.USER_SCSS_YN = 'N'
                       LEFT OUTER JOIN
                        (
                        SELECT USER_ID
                             , SHOP_ID
                             , SPBK_DELY_DTC
                             , ODER_USER_ID
                             , COUNT(SHOP_ID) AS PROD_CNT
                          FROM T_USER_SPBK
                         WHERE SPBK_PGRS_STAT = '02'
                      GROUP BY USER_ID
                             , SHOP_ID
                             , SPBK_DELY_DTC
                             , ODER_USER_ID
                        ) DD
                    ON AA.ODER_USER_ID = DD.ODER_USER_ID
                       INNER JOIN T_SHPR_INFO EE
                    ON EE.SHPR_ID = ?
                   AND AA.SHPR_ID = EE.SHPR_ID
                 WHERE AA.ODER_ID IS NULL
                   AND AA.ODER_REQ_YMD IS NOT NULL
                   AND AA.ODER_PGRS_STAT IN ('03', '04', '05')
               ) AA
      ORDER BY AA.ODER_OPTM_DTC_SEQ
             , AA.ODER_REQ_YMD
             , AA.ODER_REQ_APV_DT
        `;

            const [rows2] = await conn.query(query, [shprId]);

            // 배송지 = 주소 + 상세 주소(복호화, 'v1:' 만) — SQL CONCAT 대신 앱에서 합친다
            for(const row of rows2) {

                row.ODER_DELY_FULL_ADDR = concatAddr(row.TMP_ODER_DELY_ADDR, await readPrvc(row.TMP_ODER_DELY_DTPT_ADDR, shprId));
                delete row.TMP_ODER_DELY_ADDR;
                delete row.TMP_ODER_DELY_DTPT_ADDR;
            }

            res.status(200).json(result({
                isEntApv: true,
                isDutjStrt: true,
                btchList: data.length > 0 && data[0].resultCode === '취소패널티' ? [] : data,
                btchAcpList: rows2,
                btchCanMin: data.length > 0 && data[0].resultCode === '취소패널티' ? data[0].MIN : 0,
            }));
        } catch (e) {

            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
            console.log(e);

            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}