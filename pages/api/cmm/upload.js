import {getConnectPool, result} from "../db";
import {uuid} from "next-s3-upload";
import {isUploadAllowed} from "../../../util/uploadAuth";

// 업로드 라우트(s3-upload, s3-upload-prvt)가 만든 키 형식만 받는다: <prefix>/YYYY/MM + <uuid>.<ext>
const SRVR_PATH_RE = /^(upload|drvlic)\/\d{4}\/\d{2}$/;
const SRVR_NM_RE = /^[0-9a-f-]{36}\.[A-Za-z0-9]{1,5}$/;

export default async function Upload(req, res) {

    // 가입 세션 또는 로그인 쿠키가 있어야 첨부파일 행을 만든다
    if(!(await isUploadAllowed(req, res))) {

        res.status(200).json(result('', '9000', '로그인 후 이용가능합니다.'));
        return;
    }

    const data = req.body;

    if(!Array.isArray(data) || data.length === 0 || data.some(item => !SRVR_PATH_RE.test(String(item?.atchFileSrvrPath)) || !SRVR_NM_RE.test(String(item?.atchFileSrvrNm)))) {

        res.status(200).json(result('', '9999', '잘못된 요청입니다.'));
        return;
    }

    const atchFileUuid = uuid();

    await getConnectPool(async conn => {

        try {

            for await (const item of data) {

                // 서버 경로: 면허(drvlic/)는 비공개 버킷 's3://<버킷>/drvlic/YYYY/MM' (www 가 서명 URL 로 조회), 그 밖은 공개 도메인 URL
                item.atchFileSrvrPath = item.atchFileSrvrPath.startsWith('drvlic/')
                    ? `s3://${process.env.S3_PRVT_BUCKET}/` + item.atchFileSrvrPath
                    : `${process.env.S3_DOMAIN}/` + item.atchFileSrvrPath;

                await conn.query(`
                    INSERT INTO T_ATCH_FILE (
                        ATCH_FILE_UUID,	 -- 첨부파일 UUID
                        ATCH_FILE_SEQ,	 -- 첨부파일 순서
                        ATCH_FILE_ACTL_NM,	 -- 첨부파일 실제명
                        ATCH_FILE_SRVR_NM,	 -- 첨부파일 서버명
                        ATCH_FILE_SRVR_PATH,	 -- 첨부파일 서버경로
                        ATCH_FILE_ETS,	 -- 첨부파일 확장자
                        ATCH_FILE_SIZ,	 -- 첨부파일 사이즈
                        RGI_DT,	 -- 등록 일시
                        MDFC_DT -- 수정 일시
                    ) VALUES (
                        ?,
                        (SELECT COUNT(1) + 1 FROM T_ATCH_FILE AA WHERE ATCH_FILE_UUID = ?),
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        NOW(),
                        NOW()
                    )
                `, [atchFileUuid, atchFileUuid, item.atchFileActlNm, item.atchFileSrvrNm, item.atchFileSrvrPath, item.atchFileEts, item.atchFileSiz]);
            }

            res.status(200).json(result({atchFileUuid: atchFileUuid}));
        } catch (e) {

            console.log(new Intl.DateTimeFormat( 'ko', { dateStyle: 'medium', timeStyle: 'medium'  } ).format(new Date()));
            res.status(500).json(result('', '9999', '오류가 발생했습니다.'));
        }
    });
}