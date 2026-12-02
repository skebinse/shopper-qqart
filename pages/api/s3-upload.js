import { APIRoute, uuid } from "next-s3-upload";
import {isUploadAllowed, uploadKey} from "../../util/uploadAuth";

/**
 * 공개 이미지 업로드용 STS 임시 자격 증명 발급 (프로필·배치 사진 등)
 * - 가입 세션 또는 로그인 쿠키가 있어야 발급 (없으면 401)
 * - 키: upload/YYYY/MM/<uuid>.<ext>, 버킷·키는 env S3_UPLOAD_*
 */
const route = APIRoute.configure({
    key(req, filename) {

        return uploadKey('upload', uuid(), filename);
    }
});

export default async function handler(req, res) {

    if(!(await isUploadAllowed(req, res))) {

        res.status(401).json({error: '로그인 후 이용가능합니다.'});
        return;
    }

    return route(req, res);
}
