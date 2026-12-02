import { APIRoute, uuid } from "next-s3-upload";
import {isUploadAllowed, uploadKey} from "../../util/uploadAuth";

/**
 * 비공개 파일 업로드용 STS 임시 자격 증명 발급 (운전면허 사진)
 * - 비공개 버킷(공개 차단, CloudFront 없음). 조회는 www 가 서명 URL 로만 한다
 * - 가입 세션 또는 로그인 쿠키가 있어야 발급 (없으면 401)
 * - 키: drvlic/YYYY/MM/<uuid>.<ext>
 * - env: S3_PRVT_BUCKET, S3_PRVT_KEY, S3_PRVT_SECRET (업로드 전용 IAM 사용자), 리전은 S3_UPLOAD_REGION
 */
const route = APIRoute.configure({
    accessKeyId: process.env.S3_PRVT_KEY,
    secretAccessKey: process.env.S3_PRVT_SECRET,
    bucket: process.env.S3_PRVT_BUCKET,
    region: process.env.S3_UPLOAD_REGION,
    key(req, filename) {

        return uploadKey('drvlic', uuid(), filename);
    }
});

export default async function handler(req, res) {

    if(!(await isUploadAllowed(req, res))) {

        res.status(401).json({error: '로그인 후 이용가능합니다.'});
        return;
    }

    // env 가 빠지면 라이브러리가 S3_UPLOAD_*(공개 버킷)로 대신 올리므로, 하나라도 없으면 거부
    if(!process.env.S3_PRVT_BUCKET || !process.env.S3_PRVT_KEY || !process.env.S3_PRVT_SECRET) {

        console.log('비공개 업로드 env 미설정 (S3_PRVT_*)');
        res.status(500).json({error: '파일을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.'});
        return;
    }

    return route(req, res);
}
