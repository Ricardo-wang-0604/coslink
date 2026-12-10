import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ConvWithLast, Message, Profile, UUID } from '../lib/api';
import { api } from '../lib/api';
import { compressImage, approxBytesOfDataURL } from '../lib/image';
import Empty from '../components/ui/Empty';

interface ConvPlus extends ConvWithLast {
  peerId?: UUID;
  peerName?: string;
  teamName?: string;
  eventName?: string;
}

// 时间格式化：今天 → HH:mm；更早 → MM-DD HH:mm
function fmtMsgTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (isToday) return `${hh}:${mm}`;
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mo}-${dd} ${hh}:${mm}`;
}

// 头像占位颜色（根据 nickname hashCode 选 5 个浅色之一）
const AVATAR_BG = ['bg-accent/20', 'bg-warning/20', 'bg-success/20', 'bg-text-muted/20', 'bg-accent/15'];
function avatarBgFor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_BG[h % AVATAR_BG.length];
}

function Avatar({ profile, size = 36 }: { profile?: Profile; size?: number }) {
  if (!profile) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-full bg-border/60 border border-border/60 shrink-0"
      />
    );
  }
  if (profile.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile.nickname}
        style={{ width: size, height: size }}
        className="rounded-full object-cover border border-border/60 shrink-0"
      />
    );
  }
  const ch = profile.nickname ? profile.nickname[0] : '?';
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full ${avatarBgFor(profile.nickname)} border border-border/60 grid place-items-center text-text-primary shrink-0 font-medium`}
    >
      {ch}
    </div>
  );
}

export default function Chat() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);

  // 所有 hooks 在任何条件 return 之前声明
  const [conv, setConv] = useState<ConvPlus | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [profiles, setProfiles] = useState<Map<UUID, Profile>>(new Map());
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const meId = api.getCurrentUserId();

  // 加载上下文 + 消息 + 成员 profile
  useEffect(() => {
    if (!id) {
      setErr('链接无效');
      setLoading(false);
      return;
    }

    const run = async () => {
      const convR = await api.listConversations();
      if (convR.error) {
        setErr(convR.error);
        setLoading(false);
        return;
      }
      const found = convR.data.find((c) => c.id === id);
      if (!found) {
        setErr('你不在这个会话里，或者链接错了');
        setLoading(false);
        return;
      }
      const rawConv = found as ConvPlus;
      if (rawConv.kind === 'dm') {
        const peer = rawConv.members.find((m) => m.id !== meId);
        rawConv.peerId = peer?.id;
        rawConv.peerName = peer?.nickname;
      } else if (rawConv.kind === 'team' && rawConv.ref_id) {
        const tR = await api.getTeam(rawConv.ref_id);
        if (tR.data) rawConv.teamName = tR.data.name;
      }
      setConv(rawConv);

      // 拉所有成员 profile（避免气泡里只能看空头像）
      const uidSet = new Set<UUID>();
      rawConv.members.forEach((m) => uidSet.add(m.id));
      // 也拉消息里的 sender_id（有些成员可能已不在 members 里但还在历史消息里）
      const msgR = await api.getMessages(id);
      if (msgR.error) {
        setErr(msgR.error);
      } else {
        msgR.data.forEach((m) => uidSet.add(m.sender_id));
      }
      const all: Map<UUID, Profile> = new Map();
      for (const uid of uidSet) {
        const r = await api.getProfile(uid);
        if (r.data) all.set(uid, r.data);
      }
      setProfiles(all);

      if (msgR.data) setMessages(msgR.data);
      setLoading(false);
    };
    run();
  }, [id, meId]);

  // 滚到底
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async () => {
    if (!conv) return;
    const body = input.trim();
    if (!body) return;

    setSendError(null);
    const tempMsg: Message = {
      id: 'temp-' + Date.now(),
      conv_id: conv.id,
      sender_id: meId,
      body,
      attachment_url: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMsg]);
    setInput('');

    const r = await api.sendMessage(conv.id, body, null);
    if (r.error) {
      setSendError(r.error);
      setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
      return;
    }
    setMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? r.data : m)));
  };

  const handlePickImage = () => imgInputRef.current?.click();

  const handleSendImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!conv) return;
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setSendError('只能发图片');
      e.target.value = '';
      return;
    }
    setSendError(null);
    try {
      const b64 = await compressImage(f, 1200, 0.8);
      const bytes = approxBytesOfDataURL(b64);
      if (bytes > 120 * 1024) {
        // 实在太大就再压一次，更狠
        const b64_2 = await compressImage(f, 800, 0.7);
        const bytes2 = approxBytesOfDataURL(b64_2);
        if (bytes2 > 120 * 1024) {
          setSendError(`图片太大了（${Math.round(bytes2 / 1024)}KB），演示版限制 120KB，换张小的或裁一下`);
          e.target.value = '';
          return;
        }
        // 乐观更新
        const tempMsg: Message = {
          id: 'temp-' + Date.now(),
          conv_id: conv.id,
          sender_id: meId,
          body: null,
          attachment_url: b64_2,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, tempMsg]);
        const r = await api.sendMessage(conv.id, null, b64_2);
        if (r.error) {
          setSendError(r.error);
          setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
        } else {
          setMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? r.data : m)));
        }
      } else {
        const tempMsg: Message = {
          id: 'temp-' + Date.now(),
          conv_id: conv.id,
          sender_id: meId,
          body: null,
          attachment_url: b64,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, tempMsg]);
        const r = await api.sendMessage(conv.id, null, b64);
        if (r.error) {
          setSendError(r.error);
          setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
        } else {
          setMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? r.data : m)));
        }
      }
    } catch {
      setSendError('图片处理失败');
    }
    e.target.value = '';
  };

  const handleResend = async (msg: Message) => {
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    setSendError(null);
    const r = await api.sendMessage(msg.conv_id, msg.body, msg.attachment_url);
    if (r.error) {
      setSendError(r.error);
      return;
    }
    setMessages((prev) => [...prev, r.data]);
  };

  // 加载态
  if (loading) {
    return (
      <div className="min-h-screen bg-bg">
        <div className="h-14 border-b border-border bg-card animate-pulse" />
        <div className="p-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 w-2/3 bg-border/40 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (err || !conv) {
    return (
      <div className="p-4">
        <button onClick={() => navigate(-1)} className="text-sm text-text-secondary mb-3">
          ← 返回
        </button>
        <Empty
          title={err ?? '会话不存在'}
          description="可能会话已被解散或是链接错了"
          action={
            <button onClick={() => navigate('/m')} className="text-sm text-accent underline">
              回到消息列表
            </button>
          }
        />
      </div>
    );
  }

  const isTeam = conv.kind === 'team';

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* 顶栏 */}
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-text-secondary text-xl leading-none">
            ‹
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[16px] text-text-primary truncate">
              {isTeam
                ? conv.teamName ?? '团队会话'
                : conv.members
                    .filter((m) => m.id !== meId)
                    .map((m) => m.nickname)
                    .join('、')}
            </p>
            <p className="text-[11px] text-text-muted truncate">
              {isTeam
                ? `团队 · ${profiles.size} 人`
                : conv.kind === 'dm'
                ? '私信'
                : '事务会话'}
            </p>
          </div>
        </div>

        {/* 上下文卡 */}
        {conv.ref_type && (
          <div className="mx-3 mb-3 p-2.5 bg-accent/5 border border-accent/20 rounded-input text-[12px] text-text-secondary flex items-center gap-2">
            <span className="inline-block w-1 h-1 rounded-full bg-accent shrink-0" />
            {conv.ref_type === 'team' && (
              <>
                挂在团队「<span className="font-medium">{conv.teamName}</span>」下的工作区
              </>
            )}
            {conv.ref_type === 'booking' && <>挂在一个需求单下的沟通</>}
            {conv.ref_type === 'event' && <>挂在活动下的沟通</>}
            {conv.ref_type === 'portfolio' && <>回应作品的沟通</>}
          </div>
        )}
      </div>

      {/* 消息流 */}
      <div ref={scrollRef} className="flex-1 overflow-auto px-3 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-xs text-text-muted py-10">
            还没有消息，发第一条吧
          </div>
        )}
        {messages.map((m) => {
          const isMine = m.sender_id === meId;
          const sender = profiles.get(m.sender_id);
          const failed = m.id.startsWith('failed-');
          return (
            <div
              key={m.id}
              className={`flex gap-2 ${isMine ? 'flex-row-reverse' : ''}`}
            >
              {/* 头像（自己发的不显示） */}
              {!isMine && <Avatar profile={sender} />}
              <div className={`flex flex-col max-w-[75%] ${isMine ? 'items-end' : 'items-start'}`}>
                {/* 对方的消息：显示昵称 */}
                {!isMine && isTeam && (
                  <span className="text-[11px] text-text-muted mb-0.5 ml-1">
                    {sender?.nickname ?? '未知'}
                  </span>
                )}
                <div
                  className={`rounded-[16px] px-3.5 py-2 text-[14px] leading-[1.55] ${
                    isMine
                      ? failed
                        ? 'bg-danger/10 border border-danger/40 text-danger'
                        : 'bg-accent text-white'
                      : 'bg-white border border-border text-text-primary'
                  }`}
                >
                  {m.attachment_url && (
                    <img
                      src={m.attachment_url}
                      alt="图片"
                      onClick={() => setPreviewImg(m.attachment_url!)}
                      className="max-w-full max-h-64 rounded-md mb-1 cursor-pointer active:opacity-80"
                    />
                  )}
                  {m.body && <span>{m.body}</span>}
                </div>
                <div className={`mt-0.5 text-[10px] text-text-muted ${isMine ? 'text-right' : ''}`}>
                  {fmtMsgTime(m.created_at)}
                  {failed && (
                    <button
                      onClick={() => handleResend(m)}
                      className="ml-1 text-danger underline"
                    >
                      重发
                    </button>
                  )}
                </div>
              </div>
              {isMine && <Avatar profile={profiles.get(meId)} />}
            </div>
          );
        })}
      </div>

      {/* 图片预览弹层 */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-black/80 grid place-items-center"
          onClick={() => setPreviewImg(null)}
        >
          <img
            src={previewImg}
            alt="大图"
            className="max-w-[95vw] max-h-[95vh] object-contain"
          />
        </div>
      )}

      {/* 输入区 */}
      <div className="border-t border-border bg-card px-3 py-2.5">
        {sendError && (
          <div className="mb-2 text-[12px] text-danger bg-danger/5 border border-danger/30 rounded-md px-2.5 py-1.5">
            发送失败：{sendError}
          </div>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={handlePickImage}
            className="h-9 w-9 rounded-input border border-border bg-white text-text-secondary text-sm shrink-0 active:opacity-70"
            title="发图片"
          >
            图
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder={
              isTeam ? '在团队工作区里说点什么…' : '输入消息… 回车发送'
            }
            className="flex-1 max-h-24 min-h-[38px] rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="h-9 px-4 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50 active:opacity-80 shrink-0"
          >
            发送
          </button>
        </div>
        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          onChange={handleSendImage}
          className="hidden"
        />
      </div>
    </div>
  );
}
