/**
 * 쇼퍼 이용 상태 확인 (공지 등 승인된 쇼퍼만 쓰는 화면용)
 * - 탈퇴·활동정지·없는 계정: 9000 (로그인 화면으로)
 * - 가입 보류·거절(SHPR_ENT_APV_DT NULL): 8000 (홈으로)
 * @param conn
 * @param shprId
 * @returns {Promise<null|{code: string, msg: string}>} 이용 가능하면 null
 */
export const checkShprApv = async (conn, shprId) => {

    const [rows] = await conn.query(`
        SELECT SHPR_SCSS_YN
             , SHPR_ENT_APV_DT
             , SHPR_ACT_SPNS_DT
          FROM T_SHPR_INFO
         WHERE SHPR_ID = ?
    `, [shprId]);

    if(!shprId || rows.length === 0 || rows[0].SHPR_SCSS_YN !== 'N' || !!rows[0].SHPR_ACT_SPNS_DT) {

        return {code: '9000', msg: '로그인 후 이용가능합니다.'};
    }

    if(!rows[0].SHPR_ENT_APV_DT) {

        return {code: '8000', msg: '가입 승인 후 이용할 수 있습니다.'};
    }

    return null;
};
