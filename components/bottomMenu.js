import Link from "next/link";
import Image from "next/image";
import cmm from "../js/common";
import {useEffect, useState} from "react";

export default function BottomMenu({idx, isEntApv}) {

    const [display, setDisplay] = useState('list-item');
    const [isETPS, setIsETPS] = useState(false);
    const [isAnncHide, setIsAnncHide] = useState(false);

    useEffect(() => {

        // 업체 쇼퍼일 경우
        if(cmm.getLoginInfo('SHPR_GRD_CD') === 'ETPS') {

            setDisplay('none');
            setIsETPS(true);
        }
    }, []);

    useEffect(() => {

        // 가입 보류·거절 쇼퍼는 공지 메뉴 숨김 (홈에서 받은 승인 여부 우선, 없으면 저장값)
        if(typeof isEntApv === 'boolean') {

            setIsAnncHide(!isEntApv);
        } else {

            setIsAnncHide(cmm.util.getLs(cmm.Cont.ENT_APV_YN) === 'N');
        }
    }, [isEntApv]);

    return (
        <div className={'bottonMenu'}>
            <ul>
                <li className={idx === 0 ? 'on' : ''}>
                    <Link href={'/'}>
                        <Image alt={'홈 아이콘'} src={`/assets/images/btn/btnMenuBtch${idx === 0 ? 'On' : ''}.svg`} width={24} height={24} />
                        <span>배치</span>
                    </Link>
                </li>
                <li className={idx === 1 ? 'on' : ''} style={{display: display}}>
                    <Link href={'/mypage/delyHity'}>
                    {/*<Link href={'/mypage/btchAdj'}>*/}
                        <div className={'divAdjNtfy'}>
                            미정산
                        </div>
                        <Image alt={'정산 아이콘'} src={`/assets/images/btn/btnMenuPay${idx === 1 ? 'On' : ''}.svg`}
                               width={24} height={24}/>
                        {/*<span>정산</span>*/}
                        <span>내역</span>
                    </Link>
                </li>
                {isETPS &&
                    <li className={idx === 1 ? 'on' : ''}>
                        <Link href={'/mypage/delyHity'}>
                            <Image alt={'내역 아이콘'} src={`/assets/images/btn/btnMenuPay${idx === 1 ? 'On' : ''}.svg`}
                                   width={24} height={24}/>
                            <span>내역</span>
                        </Link>
                    </li>
                }
                <li className={idx === 2 ? 'on' : ''} style={{display: isAnncHide ? 'none' : display}}>
                    <Link href={'/mag/annc'}>
                    <Image alt={'공지 아이콘'} src={`/assets/images/btn/btnMenuAnnc${idx === 2 ? 'On' : ''}.svg`} width={24} height={24} />
                        <span>공지</span>
                    </Link>
                </li>
                <li className={idx === 3 ? 'on' : ''}>
                    <Link href={'/mypage'}>
                        <Image alt={'마이페이지 아이콘'} src={`/assets/images/btn/btnMenuMypage${idx === 3 ? 'On' : ''}.svg`} width={24} height={24} />
                        <span>마이페이지</span>
                    </Link>
                </li>
            </ul>
        </div>
    );
}