import styles from "../../styles/join.module.css";
import React, {useState} from "react";
import cmm from "../../js/common";

/**
 * 새 비밀번호 설정
 * - 관리자가 등록하거나 비밀번호를 변경한 쇼퍼(SHPR_MNGR_PW_CHG_YN = 'Y')는 로그인 후 이 화면에서 비밀번호를 바꿔야 다른 화면을 쓸 수 있다.
 */
export default function PwChg() {

    const [pwInfo, setPwInfo] = useState({newPw: '', newPwCfm: ''});

    /**
     * 저장
     */
    const saveClick = () => {

        if(!pwInfo.newPw) {

            cmm.alert('새 비밀번호를 입력해 주세요.');
        } else if(pwInfo.newPw !== pwInfo.newPwCfm) {

            cmm.alert('비밀번호가 서로 다릅니다.');
        } else if(!cmm.util.checkPassword(pwInfo.newPw)) {

            cmm.alert('비밀번호는 최소 6자리 이상으로\n알파벳, 숫자, 특수기호가 포함되어야 합니다.');
        } else {

            cmm.ajax({
                url: '/api/cmm/modPw',
                data: {
                    newPw: pwInfo.newPw,
                    newPwCfm: pwInfo.newPwCfm,
                },
                success: () => {

                    const loginInfo = cmm.util.getLs(cmm.Cont.LOGIN_INFO);

                    if(!!loginInfo) {

                        cmm.util.setLs(cmm.Cont.LOGIN_INFO, {...loginInfo, SHPR_MNGR_PW_CHG_YN: 'N'});
                    }

                    cmm.alert('비밀번호가 변경되었습니다.', () => {

                        location.replace('/');
                    });
                }
            });
        }
    };

    return (
        <div className={styles.join}>
            <div className={styles.content}>
                <h3>새 비밀번호 설정</h3>
                <p>관리자가 정한 비밀번호로 로그인하셨습니다.<br/>사용하실 새 비밀번호를 설정해 주세요.</p>
                <ul className={styles.info}>
                    <li>
                        <label>새 비밀번호</label>
                        <div>
                            <input value={pwInfo.newPw} onChange={e => setPwInfo(prevState => ({...prevState, newPw: e.target.value}))} type="password" placeholder="새 비밀번호를 입력해주세요" maxLength={50} autoComplete="new-password" />
                        </div>
                    </li>
                    <li>
                        <label>새 비밀번호 확인</label>
                        <div>
                            <input value={pwInfo.newPwCfm} onChange={e => setPwInfo(prevState => ({...prevState, newPwCfm: e.target.value}))} type="password" placeholder="새 비밀번호를 다시 입력해주세요" maxLength={50} autoComplete="new-password" />
                        </div>
                    </li>
                </ul>
                <p className={styles.infoTxt2}>* 6자리 이상, 알파벳·숫자·특수기호(@$!%*#?&)를 포함해 주세요.</p>
                <div className={styles.btnArea}>
                    <button type={"button"} onClick={saveClick} disabled={!pwInfo.newPw || !pwInfo.newPwCfm}>저장</button>
                </div>
            </div>
        </div>
    );
}
