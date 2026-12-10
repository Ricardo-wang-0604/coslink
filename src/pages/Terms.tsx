import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// 全局首次弹层 + /terms 路由页面（双角色同一个组件）
// App.tsx 里挂两个出口：
//   <Terms />              → 全局弹层（只在首次进入时显示）
//   <Route path="/terms" /> → 路由页面（用户主动进来读全文）

const STORAGE_KEY = 'coslink.agreed_terms';

// 摘要：首次弹层里显示的短版本
const SUMMARY_PARAGRAPHS = [
  'CosLink 是一个信息撮合平台，帮你找同好、组 Cos 团队、发布约拍。',
  'CosLink 不代收、不代付、不担保任何用户的服务质量；一切费用、交付、纠纷，由双方自行结算。',
  '线下见面前请自行确认对方身份，首次见面请选择公共场所，不要单独前往私人场所。',
  '未成年人欢迎，但发布约拍、注册服务方、接单需要先完成监护同意声明。',
  '平台会做的事：每条内容都有举报入口，24h 内处理，严重违规有警告、删帖、封禁。',
];

// 协议正文（路由页面显示）—— 直接把 md 按段落切片
const SECTIONS: { title: string; body: string[]; table?: string[][] }[] = [
  {
    title: '一、CosLink 是什么',
    body: [
      'CosLink 是一个信息撮合平台：帮助用户找到同好、组建 Cos 团队、发布和响应约拍需求。',
      'CosLink 不是交易的一方，不代收、不代付、不托管任何款项，不担保任何用户的服务质量、是否到场、是否履约，不是经纪公司，不是中介机构。',
      '用户之间的一切费用、交付、纠纷，由双方自行结算和处理。',
    ],
  },
  {
    title: '二、你需要自己做的事',
    body: [
      '信息真实：你填写的城市、年龄、角色经历、联系方式应当真实。',
      '自行核实：线下见面前，请自行确认对方身份。平台不对任何用户的真实身份作出保证。',
      '自行判断：是否接单、是否赴约、是否付款，由你自己决定。',
    ],
  },
  {
    title: '三、线下见面的风险提示',
    body: [
      '约拍、妆造、团片拍摄都涉及线下见面。请务必注意：',
      '首次见面请选择公共场所（漫展场馆、摄影棚、商圈）。',
      '不要向陌生人透露家庭住址、学校、工作单位。',
      '不要单独前往私人场所。',
      '财物、器材自行保管。',
      '感到不适，随时离开，不需要理由。',
    ],
  },
  {
    title: '四、未成年人专条',
    body: [
      'Cosplay 圈子里未成年人是主力人群，CosLink 欢迎你，但有额外要求：',
      '组队、逛展、出 Cos：直接参加，无需额外步骤。',
      '发布约拍需求、注册服务方、接单：需要先完成「监护同意」声明——告知监护人你在平台上的活动；监护人知晓线下见面的时间、地点和对方身份；由陪同人全程在场。',
      '场所限制：未成年人的约拍只能选择「公共场所」或「摄影棚」，不允许填写家庭住址。',
      '陪同人：未成年人的约拍需求必须填写陪同人关系，平台会在这类需求上永久标注「未成年 · 已声明监护同意」，服务方接单前能看到。',
      '平台不做的事：CosLink 不对监护人身份做核验，也不收集监护人证件。声明的真实性由用户和其监护人负责。',
    ],
  },
  {
    title: '五、平台会做什么',
    body: [
      '这份协议之所以有意义，是因为下面这些不是空话：',
    ],
    table: [
      ['平台承诺', '具体做法'],
      ['举报入口', '每条消息、每个用户、每张需求单都有举报按钮'],
      ['响应时限', '举报后 24 小时内处理'],
      ['处置手段', '警告、删除内容、限制功能、封禁账号'],
      ['未成年人优先', '涉及未成年人的举报进入优先队列，处理期间相关内容立即隐藏'],
      ['敏感词拦截', '约拍服务类型只允许五类；「伴游」「陪同」「过夜」等词直接拒发'],
      ['不留死链', '活动信息标注来源与核实时间，来源不可用就下架'],
    ],
  },
  {
    title: '六、责任限制',
    body: [
      '在法律允许的范围内：CosLink 不对用户之间的纠纷承担赔偿责任，不对第三方行为负责，但 CosLink 保留并履行对违规内容的发现、处置、上报义务。',
      '也就是说：我们不替任何人担保，但我们不会装看不见。',
    ],
  },
  {
    title: '七、版权与作品',
    body: [
      '你上传的作品，权利归你。上传即表示你有权发布。他人未经许可不得转载。侵权投诉入口：同举报入口。',
    ],
  },
  {
    title: '八、变更',
    body: ['本协议变更会在应用内提示。继续使用视为同意。'],
  },
];

// ——— 全局首次弹层 ———
function FirstVisitModal() {
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (!v) setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/40 px-4">
      <div className="w-full max-w-[400px] bg-card rounded-card border border-border shadow-card overflow-hidden">
        <div className="px-4 py-3 bg-accent/5 border-b border-border">
          <h2 className="font-semibold text-text-primary">欢迎使用 CosLink</h2>
          <p className="text-[11.5px] text-text-muted mt-0.5">
            首次使用前请读一下这份协议
          </p>
        </div>
        <div className="px-4 py-3 space-y-2 max-h-[50vh] overflow-y-auto">
          {SUMMARY_PARAGRAPHS.map((p, i) => (
            <p key={i} className="text-[12.5px] leading-relaxed text-text-secondary">
              {p}
            </p>
          ))}
          <p className="text-[11px] text-text-muted pt-1">
            完整协议在「我的 → 用户协议与风险提示」里可随时查看
          </p>
        </div>
        <label className="flex items-center gap-2 px-4 py-3 border-t border-border cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="accent-accent"
          />
          <span className="text-[12.5px] text-text-secondary">
            我已阅读并同意
          </span>
        </label>
        <div className="px-4 py-3 border-t border-border flex gap-2">
          <button
            onClick={() => {
              alert('不同意就不能用哦');
            }}
            className="h-9 px-4 rounded-input border border-border text-sm text-text-secondary"
          >
            不同意
          </button>
          <button
            disabled={!agreed}
            onClick={() => {
              localStorage.setItem(STORAGE_KEY, '1');
              setOpen(false);
            }}
            className="flex-1 h-9 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50"
          >
            继续使用
          </button>
        </div>
      </div>
    </div>
  );
}

// ——— 路由页面 ———
export default function Terms() {
  // 同一个组件，同时当全局弹层和路由页面用
  const navigate = useNavigate();
  const location = useLocation();
  const isPage = location.pathname === '/terms';

  return (
    <>
      {!isPage && <FirstVisitModal />}
      {isPage && (
        <div className="min-h-screen bg-bg pb-16">
          <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="text-text-secondary text-xl leading-none"
            >
              ‹
            </button>
            <span className="font-semibold text-[16px] flex-1">
              用户协议与风险提示
            </span>
          </div>

          <div className="px-4 py-5 space-y-5">
            <p className="text-[12px] text-text-muted leading-relaxed">
              v1　2026-12-10　正式运营前需完成法律审查、ICP 备案与公安联网备案。
            </p>

            {SECTIONS.map((s) => (
              <section key={s.title}>
                <h3 className="text-[13.5px] font-semibold text-text-primary mb-2">
                  {s.title}
                </h3>
                <div className="space-y-1.5">
                  {s.body.map((p, i) => (
                    <p
                      key={i}
                      className="text-[13px] leading-[1.7] text-text-secondary"
                    >
                      {p}
                    </p>
                  ))}
                </div>
                {s.table && (
                  <div className="mt-2 border border-border rounded-input overflow-hidden">
                    {s.table.map((row, ri) => (
                      <div
                        key={ri}
                        className={`grid grid-cols-[90px_1fr] gap-3 px-3 py-2 text-[12.5px] ${
                          ri === 0
                            ? 'bg-bg text-text-muted font-medium'
                            : 'border-t border-border text-text-secondary'
                        }`}
                      >
                        {row.map((cell, ci) => (
                          <div key={ci}>{cell}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
