import {useS3Upload} from "next-s3-upload";
import cmm from "../js/common";

export default function useShopS3Upload() {

    // 공개 이미지(프로필·배치 사진 등) / 비공개 파일(운전면허 사진, 비공개 버킷)
    const {uploadToS3} = useS3Upload();
    const {uploadToS3: uploadToS3Prvt} = useS3Upload({endpoint: '/api/s3-upload-prvt'});

    /**
     * 파일 업로드
     * @param files
     * @param callback
     * @param options {prvt: true} 면 비공개 버킷으로 올린다
     */
    return (async (files, callback, options = {}) => {

        cmm.loading(true);
        const uploadList = [];
        const func = async (file) => {

            const upload = await (options.prvt ? uploadToS3Prvt : uploadToS3)(file);
            const pathIdx = upload.key.match(/\/[0-9]{2}\//).index;

            upload.atchFileActlNm = file.name;
            upload.atchFileSrvrNm = upload.key.substring(pathIdx + 4);
            upload.atchFileSrvrPath = upload.key.substring(0, pathIdx + 3);
            upload.atchFileEts = file.name.substring(file.name.lastIndexOf('.') + 1);
            upload.atchFileSiz = file.size;

            uploadList.push(upload);
        }

        try {

            if(Array.isArray(files)) {

                for await (const file of files) {

                    await func(file);
                }
            } else {

                await func(files);
            }
        } catch (e) {

            // 업로드 권한 없음(가입 세션·로그인 만료) 또는 S3 오류
            cmm.loading(false);
            cmm.alert('파일을 올리지 못했습니다.\n다시 시도해 주세요.');
            return;
        }

        cmm.ajax({
            url: '/api/cmm/upload',
            isLoaing: false,
            dataType: 'json',
            data: uploadList,
            success: res => {

                !!callback && callback(res);
            }
        });
    });
}
