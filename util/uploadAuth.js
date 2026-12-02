import {getCookie} from "cookies-next";
import {getConnectPool} from "../pages/api/db";
import {getAuthShprId} from "./authUtil";
import {getJoinSession} from "./joinSession";

/**
 * 파일 업로드 허용 여부 — 가입 세션(join_sc, 본인인증 후 서명 쿠키) 또는 로그인 쿠키가 있어야 한다
 * 가입 화면은 로그인 전에 프로필·면허를 올리므로 로그인 검사만으로는 막을 수 없다
 * @param req
 * @param res
 * @returns {Promise<boolean>}
 */
export async function isUploadAllowed(req, res) {

    if(!!getJoinSession(req, res)) {

        return true;
    }

    if(!getCookie('enc_sh', {req, res})) {

        return false;
    }

    let shprId = null;

    // getConnectPool 은 콜백 예외를 삼키므로 실패하면 null 그대로(거부)
    await getConnectPool(async conn => {

        shprId = await getAuthShprId(conn, req, res, {respond: false});
    });

    return !!shprId;
}

/**
 * 업로드 키 확장자 — 영문·숫자 1~5자만, 아니면 '.jpg' (클라이언트 파일명을 키에 그대로 넣지 않음)
 * @param filename
 * @returns {string}
 */
export function safeExt(filename) {

    const ext = String(filename ?? '').split('.').pop();

    return String(filename ?? '').includes('.') && /^[A-Za-z0-9]{1,5}$/.test(ext) ? '.' + ext.toLowerCase() : '.jpg';
}

/**
 * 업로드 키 경로 — <prefix>/YYYY/MM/<uuid><ext>
 * @param prefix
 * @param uuid
 * @param filename
 * @returns {string}
 */
export function uploadKey(prefix, uuid, filename) {

    const yyyymm = new Date().toISOString().replace(/-/g, '').substring(0, 6);

    return `${prefix}/${yyyymm.substring(0, 4)}/${yyyymm.substring(4)}/${uuid}${safeExt(filename)}`;
}
