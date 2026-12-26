/**
 * 스토어 휴무 여부 SQL (T_SHOP_MAG 별칭 AA 기준, 파라미터: 일자, 일자)
 * - 휴일(T_SHOP_HLDY)로 등록된 일자이거나 영업 요일(SHOP_SBSN_WEKDY: 월~토 1~6, 일 0)이 아니면 'Y'
 * - 영업 요일이 비어 있으면 요일은 체크하지 않음
 * @type {string}
 */
export const SHOP_HLDY_YN_SQL = `
    CASE WHEN EXISTS (SELECT 1
                        FROM T_SHOP_HLDY HLDY
                       WHERE HLDY.SHOP_ID = AA.SHOP_ID
                         AND HLDY.SHOP_HLDY_YMD = ?) THEN 'Y'
         WHEN IFNULL(AA.SHOP_SBSN_WEKDY, '') != ''
          AND FIND_IN_SET(DAYOFWEEK(?) - 1, AA.SHOP_SBSN_WEKDY) = 0 THEN 'Y'
         ELSE 'N' END
`;

/**
 * 해당 일자에 휴무인 스토어 이름 목록 조회
 * @param conn
 * @param ymd 일자(YYYY-MM-DD)
 * @param shopIds 스토어 ID 목록
 * @returns {Promise<string[]>}
 */
export async function getHldyShopNms(conn, ymd, shopIds) {

    const [rows] = await conn.query(`
        SELECT AA.SHOP_NM
          FROM T_SHOP_MAG AA
         WHERE AA.SHOP_ID IN (?)
           AND ${SHOP_HLDY_YN_SQL} = 'Y'
      ORDER BY AA.SHOP_NM
    `, [shopIds, ymd, ymd]);

    return rows.map(item => item.SHOP_NM);
}

/**
 * 휴무 스토어 안내 문구
 * @param shopNms
 * @returns {string}
 */
export function getHldyShopMsg(shopNms) {

    return `휴무일인 스토어는 선택할 수 없습니다.\n${shopNms.join(', ')}`;
}
