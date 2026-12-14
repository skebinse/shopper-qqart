import {createContext, useContext, useEffect, useState} from "react";
import {useRouter} from "next/router";
import cmm from "../js/common";

const GlobalContext = createContext();

export function GlobalProvider({children}) {

    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [isPushOpen, setIsPushOpen] = useState(false);
    const [sAlert, setSAlert] = useState({
        show: false,
        title: '알림',
        txt: '',
        callback: null,
    });
    const [sConfirm, setSConfirm] = useState({
        show: false,
        title: '확인',
        txt: '',
        callbackOk: null,
        callbackCancel: null,
    });
    const notLoginList = ['/cmm/login', '/cmm/login2', '/cmm/snsKakaoLogin', '/join/clauAgr', '/join/selfCfm', '/join/essInfoInpt', '/join/cphone', '/join/cphoneAhrz', '/join/info', '/join/reg', '/join/clauSvcUtlz'];

    /**
     * 로그인 정보 갱신
     */
    const loginInfoRnw = () => {

        cmm.ajax({
            url: '/api/cmm/login',
            data: {
                encShprId: cmm.getLoginInfo('ENC_SHPR_ID'),
                appToken: cmm.util.getLs(cmm.Cont.APP_TOKEN),
            },
            success: res => {

                // 가입되지 않은 계정
                if(res.IS_LOGIN === 0) {

                    setSAlert(prevState => ({
                        ...prevState,
                        show: true,
                        txt: '로그인 후 이용가능합니다.\n로그인 화면으로 이동합니다.',
                        callback: () => router.push('/cmm/login'),
                    }));
                } else {

                    cmm.util.setLs(cmm.Cont.LOGIN_INFO, res);
                    router.reload();
                }
            }
        });
    };

    useEffect(() => {

        if(notLoginList.indexOf(router.route) === -1) {

            // 로그인 체크
            // 관리자 대행 세션 시간이 지났으면 로그인 정보 삭제 (쿠키는 같은 시간에 만료됨)
            if(cmm.isProxy() && !(cmm.getLoginInfo('PROXY_EXPR') > Date.now())) {

                cmm.util.rmLs(cmm.Cont.LOGIN_INFO);
            }

            if(!cmm.checkLogin()) {

                setSAlert(prevState => ({
                    ...prevState,
                    show: true,
                    txt: '로그인 후 이용가능합니다.\n로그인 화면으로 이동합니다.',
                    callback: () => router.push('/cmm/login'),
                }));
            } else if(cmm.date.getToday('') !== cmm.getLoginInfo('LOING_DT')) {

                // 관리자 대행 중에는 로그인 SP 를 다시 부르지 않음 (중복로그인 토큰이 바뀌어 쇼퍼 폰이 로그아웃됨)
                if(!cmm.isApp() && !cmm.isProxy()) {

                    // 로그인 정보 갱신
                    loginInfoRnw();
                }
            }
        }
    }, []);

    useEffect(() => {

        // 관리자가 정한 비밀번호를 아직 바꾸지 않았으면 새 비밀번호 설정 화면 외에는 못 감 (서버도 dplcLogin·getAuthShprId 에서 막음)
        if(notLoginList.indexOf(router.route) === -1 && router.route !== '/cmm/pwChg' && !cmm.isProxy() &&
            cmm.getLoginInfo('SHPR_MNGR_PW_CHG_YN') === 'Y') {

            router.replace('/cmm/pwChg');
        }
    }, [router.route]);

    /**
     * push 알림 확인 클릭
     */
    const pushAlertClickHandler = e => {

        if(location.pathname !== '/') {

            router.push(e.target.getAttribute('data-url'));
        }

        setIsPushOpen(true);
        document.querySelector('.webPushDiv').classList = 'webPushDiv';
    };

    return (
        <GlobalContext.Provider
            value={{sAlert, setSAlert, sConfirm, setSConfirm, isLoading, setIsLoading, isPushOpen, setIsPushOpen}}>
            <div className={'webPushDiv notice'}>
                <div>
                    <h5 id={'webPushNoticeTit'} data-id={1}></h5>
                    <p id={'webPushNoticeTxt'}></p>
                    <div>
                        <button className={'d-none'}></button>
                        <button
                            onClick={() => document.querySelector('.webPushDiv.notice').classList = 'webPushDiv notice'}>닫기
                        </button>
                    </div>
                </div>
            </div>
            <div className={'webPushDiv message'}>
            <div>
                    <h5 id={'webPushTit'} data-id={1}></h5>
                    <p id={'webPushTxt'}></p>
                    <div>
                        <button id={'btnWebPushUrl'} onClick={pushAlertClickHandler}>이동하기</button>
                        <button
                            onClick={() => document.querySelector('.webPushDiv.message').classList = 'webPushDiv message'}>닫기
                        </button>
                    </div>
                </div>
            </div>
            {children}
        </GlobalContext.Provider>
    )
}

export const useGlobal = () => useContext(GlobalContext);