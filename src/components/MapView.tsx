// src/components/MapView.tsx
// Leaflet 原生实现：OSM → 高德 → 纯色底图三级降级
// 全部标记用 L.divIcon，避免默认 icon 图片打包失效
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GeoPin, GeoPrecision } from '../lib/api';
import { api } from '../lib/api';

// 高德主源（国内 CDN，中文标注，加载快）
const GAODE_TILE =
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}';
// OSM 兜底源（国外，高德挂了才用）
const OSM_TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

interface PublicPin extends GeoPin {
  nickname: string;
  avatar_url: string | null;
  city: string;
  is_minor: boolean;
}

type TileState = 'loading' | 'gaode' | 'osm' | 'fallback';

interface Props {
  onGreet?: (userId: string) => void;
}

export default function MapView({ onGreet }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const myMarkerRef = useRef<L.Marker | null>(null);
  const otherMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const tileErrorCountRef = useRef(0);
  const tileAttemptedRef = useRef(0);
  const tileStateRef = useRef<TileState>('loading');

  // --- React state（UI 用） ---
  const [pins, setPins] = useState<PublicPin[]>([]);
  const [myPin, setMyPin] = useState<GeoPin | null>(null);
  const [tileState, setTileState] = useState<TileState>('loading');
  const [firstTileLoaded, setFirstTileLoaded] = useState(false);
  const [pinched, setPinched] = useState(false);
  const [precisionPicker, setPrecisionPicker] = useState<{ lat: number; lng: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [meProfile, setMeProfile] = useState<{ is_minor: boolean } | null>(null);
  const [cityFilter, setCityFilter] = useState<string>('');
  const [availableCities, setAvailableCities] = useState<string[]>([]);

  const meId = api.getCurrentUserId();

  // --- 1. 初始化地图（仅一次） ---
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [31, 121],
      zoom: 7,
      minZoom: 3,
      maxZoom: 16,
      scrollWheelZoom: true,
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;
    markerLayerRef.current = L.layerGroup().addTo(map);

    // 主源：高德（国内快）
    tileErrorCountRef.current = 0;
    tileAttemptedRef.current = 0;
    tileStateRef.current = 'gaode';
    installTile(GAODE_TILE, ['1', '2', '3', '4']);

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerLayerRef.current = null;
      myMarkerRef.current = null;
      otherMarkersRef.current.clear();
      return;
    };
  }, []);

  function installTile(url: string, subdomains?: string[]) {
    if (!mapRef.current) return;
    const prev = tileLayerRef.current;
    const tile = L.tileLayer(url, {
      subdomains,
      maxZoom: 16,
      minZoom: 3,
      attribution: '',
    });
    tile.on('tileload', () => {
      tileAttemptedRef.current += 1;
      // 第一张瓦片出来 → 骨架可以退场，地图淡入
      setFirstTileLoaded((v) => (v ? v : true));
    });
    tile.on('tileerror', () => {
      tileErrorCountRef.current += 1;
      // 更稳的判定：累计失败 >= 6 且失败率 > 50% 才切源
      const failed = tileErrorCountRef.current;
      const attempted = tileAttemptedRef.current + failed; // 近似总请求
      if (failed >= 6 && attempted > 0 && failed / attempted > 0.5) {
        if (tileStateRef.current === 'gaode') {
          // 高德挂了 → 降级 OSM
          tileStateRef.current = 'osm';
          setTileState('osm');
          tileErrorCountRef.current = 0;
          tileAttemptedRef.current = 0;
          prev?.remove();
          installTile(OSM_TILE, ['a', 'b', 'c']);
        } else if (tileStateRef.current === 'osm') {
          // OSM 也挂了 → 灰底兜底
          tileStateRef.current = 'fallback';
          setTileState('fallback');
          prev?.remove();
          tileLayerRef.current = null;
        }
      }
    });
    tile.on('load', () => {
      // 整张 tileLayer 刷新完成 → 重置计数（不能单 tile success 就清零）
      // load 是 tileLayer 事件，一整个 zoom 级别加载完才触发
      if (tileStateRef.current !== 'fallback') {
        setTileState(tileStateRef.current);
      }
    });
    tile.addTo(mapRef.current);
    tileLayerRef.current = tile;
  }

  // --- 2. 拉 pin 数据 ---
  useEffect(() => {
    api.getProfile(meId).then((r) => {
      if (r.data) setMeProfile({ is_minor: r.data.is_minor });
    });
    refreshPins();
  }, [meId]);

  async function refreshPins() {
    const r = await api.listPins();
    if (r.error) return;
    const all = r.data ?? [];
    const others = all.filter((p) => p.user_id !== meId);
    const mine = all.find((p) => p.user_id === meId);
    setPins(others);
    setMyPin(mine ? { user_id: mine.user_id, lat: mine.lat, lng: mine.lng, precision: mine.precision, updated_at: mine.updated_at } : null);
    setHidden(false);
    // 收集城市筛选器
    const cities = Array.from(new Set(all.map((p) => p.city).filter(Boolean))).sort();
    setAvailableCities(cities);
  }

  // --- 3. 根据 state 重画标记 ---
  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    otherMarkersRef.current.clear();
    myMarkerRef.current = null;

    // 过滤
    const visibleOthers = pins.filter((p) => {
      if (hidden) return false;
      if (cityFilter && p.city !== cityFilter) return false;
      return true;
    });

    // 他人标记
    for (const p of visibleOthers) {
      const m = makeOtherMarker(p);
      m.addTo(layer);
      m.bindPopup(() => buildPopupContent(p, false), {
        className: 'cos-link-popup',
        closeButton: false,
        maxWidth: 220,
        minWidth: 200,
      });
      otherMarkersRef.current.set(p.user_id, m);
    }

    // 自己的标记（如果没隐身）
    if (myPin && !hidden) {
      const m = makeMyMarker(myPin);
      m.addTo(layer);
      myMarkerRef.current = m;
      m.on('dragend', () => {
        const pos = m.getLatLng();
        setPrecisionPicker({ lat: pos.lat, lng: pos.lng });
      });
    }
  }, [pins, myPin, hidden, cityFilter]);

  // --- 4. 切 tab 回来让地图 resize ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // 让容器先 render 完成再 resize
    const t1 = setTimeout(() => map.invalidateSize(), 50);
    const t2 = setTimeout(() => map.invalidateSize(), 300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pinched]);

  // ============ 工具 ============

  function makeOtherMarker(p: PublicPin): L.Marker {
    const div = document.createElement('div');
    div.innerHTML = buildAvatarBubbleHtml(p, false);
    const icon = L.divIcon({
      className: 'cos-pin',
      html: div,
      iconSize: [48, 56],
      iconAnchor: [24, 52],
      popupAnchor: [0, -48],
    });
    return L.marker([p.lat, p.lng], { icon, zIndexOffset: 100 });
  }

  function makeMyMarker(p: GeoPin): L.Marker {
    const div = document.createElement('div');
    div.innerHTML = buildAvatarBubbleHtml(
      { user_id: meId, lat: p.lat, lng: p.lng, precision: p.precision, updated_at: p.updated_at,
        nickname: '我', avatar_url: null, city: '', is_minor: false } as PublicPin,
      true,
    );
    const icon = L.divIcon({
      className: 'cos-pin cos-pin-mine',
      html: div,
      iconSize: [56, 64],
      iconAnchor: [28, 60],
      popupAnchor: [0, -56],
    });
    return L.marker([p.lat, p.lng], { icon, draggable: true, zIndexOffset: 1000 });
  }

  function buildAvatarBubbleHtml(p: PublicPin, mine: boolean): string {
    const avatarHtml = p.avatar_url
      ? `<img src="${p.avatar_url}" class="cos-pin-img" alt="" />`
      : `<span class="cos-pin-fallback">${p.nickname[0] ?? '?'}</span>`;
    const mineMark = mine ? `<span class="cos-pin-badge">我</span>` : '';
    const minorTag = p.is_minor ? `<span class="cos-pin-minor">未成年</span>` : '';
    return `
      <div class="cos-pin-wrap ${mine ? 'cos-pin-wrap-mine' : ''}">
        <div class="cos-pin-avatar">${avatarHtml}${mineMark}</div>
        <div class="cos-pin-pointer"></div>
        ${minorTag}
      </div>
    `;
  }

  function buildPopupContent(p: PublicPin, _mine: boolean): string {
    const avatarHtml = p.avatar_url
      ? `<img src="${p.avatar_url}" class="cos-popup-img" />`
      : `<div class="cos-popup-fallback">${p.nickname[0] ?? '?'}</div>`;
    const minorTag = p.is_minor
      ? `<span class="inline-block text-[10px] text-warning bg-warning/10 px-1.5 py-0.5 rounded">未成年</span>`
      : '';
    return `
      <div class="cos-popup">
        <div class="flex items-center gap-2">
          ${avatarHtml}
          <div class="min-w-0 flex-1">
            <p class="text-[13px] font-medium text-text-primary truncate">${p.nickname}</p>
            <p class="text-[11px] text-text-muted truncate">${p.city || '—'}</p>
          </div>
          ${minorTag}
        </div>
        <button
          class="cos-popup-greet mt-2 w-full h-8 rounded-md bg-accent/15 border border-accent text-accent text-[12px] font-medium"
          data-user="${p.user_id}"
        >打招呼</button>
      </div>
    `;
  }

  // popup 里的「打招呼」按钮事件委托
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onPopupClick = (e: L.LeafletMouseEvent & { originalEvent: MouseEvent }) => {
      const t = e.originalEvent.target as HTMLElement;
      const btn = t.closest('.cos-popup-greet') as HTMLElement | null;
      if (btn) {
        const uid = btn.dataset.user;
        if (uid && onGreet) onGreet(uid);
        map.closePopup();
      }
    };
    map.on('click', onPopupClick as any);
    return () => { map.off('click', onPopupClick as any); };
  }, [onGreet]);

  // 城市筛选切换时，如果 map 已经初始化，重设视角
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // 简单策略：如果选了一个城市就缩放到该城市 pin，否则留用户当前视角
    if (cityFilter) {
      const cityPin = pins.find((p) => p.city === cityFilter);
      if (cityPin) map.setView([cityPin.lat, cityPin.lng], 11, { animate: true });
    }
  }, [cityFilter, pins]);

  // ============ 交互 handler ============

  async function handleChoosePrecision(precision: GeoPrecision) {
    if (!precisionPicker) return;
    // 未成年禁止 street
    if (meProfile?.is_minor && precision === 'street') {
      alert('未成年账号不支持「街道」精度');
      return;
    }
    const r = await api.upsertMyPin({
      lat: precisionPicker.lat,
      lng: precisionPicker.lng,
      precision,
    });
    if (r.error) {
      alert(r.error);
    } else {
      setPrecisionPicker(null);
      refreshPins();
      // 让标记回到 blur 后的位置（mock 返回的是原始坐标；前端根据 precision 做视觉模糊）
      // 这里简单：刷新后让 map 飞到我新 pin 的位置
      // （mock 存真实坐标；显示时再模糊）
    }
  }

  async function handleToggleHidden() {
    const next = !hidden;
    setHidden(next);
    // 隐私开关走 updateProfile
    const r = await api.updateProfile({ privacy_hidden: next } as any);
    if (r.error) {
      alert(r.error);
      setHidden(!next);
      return;
    }
  }

  const precisionOptions: { v: GeoPrecision; label: string; sub: string; disabled?: boolean }[] = useMemo(
    () => [
      { v: 'street', label: '街道', sub: '精确到某条街，近距离可见', disabled: meProfile?.is_minor },
      { v: 'district', label: '街区', sub: '精确到区 / 商圈，平衡隐私' },
      { v: 'city', label: '城市', sub: '只显示城市级，最安全' },
    ],
    [meProfile],
  );

  return (
    <div className="relative w-full h-full">
      {/* Leaflet 容器。backgroundColor 是最底层兜底——瓦片出来盖住它，瓦片挂了露出来。
          首瓦片加载前保持透明，让骨架占位可见；加载后淡入 */}
      <div
        ref={containerRef}
        className="w-full h-full transition-opacity duration-500"
        style={{
          minHeight: '520px',
          backgroundColor: '#E8ECEF',
          opacity: firstTileLoaded || tileState === 'fallback' ? 1 : 0,
        }}
      />

      {/* 骨架占位：第一张瓦片 load 之前显示 */}
      {!firstTileLoaded && tileState !== 'fallback' && (
        <div className="absolute inset-0 z-[900] grid place-items-center bg-[#E8ECEF]">
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full border-2 border-border border-t-accent animate-spin" />
            <p className="text-[12px] text-text-muted">地图加载中…</p>
          </div>
        </div>
      )}

      {/* 瓦片降级提示 */}
      {tileState === 'fallback' && (
        <div className="absolute top-2 left-2 right-2 mx-auto z-[1000] bg-warning/15 border border-warning/40 text-warning text-[11px] px-2.5 py-1.5 rounded-md text-center">
          地图底图加载失败，标记仍可使用。检查网络或稍后再试。
        </div>
      )}
      {tileState === 'osm' && (
        <div className="absolute top-2 right-2 z-[1000] bg-white/80 text-[10px] text-text-muted px-2 py-1 rounded shadow-sm">
          备用底图
        </div>
      )}

      {/* 底部悬浮控制条 */}
      <div className="absolute bottom-3 left-3 right-3 z-[999] bg-card rounded-card shadow-card border border-border px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* 城市切换 */}
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="h-8 text-xs rounded-md border border-border bg-white px-2"
          >
            <option value="">全部城市</option>
            {availableCities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* 隐身开关 */}
          <button
            onClick={handleToggleHidden}
            className={`h-8 px-2.5 rounded-md text-[11px] border ${
              hidden
                ? 'bg-warning/10 border-warning/40 text-warning'
                : 'bg-white border-border text-text-secondary'
            }`}
          >
            {hidden ? '隐身中' : '公开'}
          </button>

          {/* 重置视角 */}
          <button
            onClick={() => mapRef.current?.setView([31, 121], 7, { animate: true })}
            className="h-8 px-2.5 rounded-md text-[11px] bg-white border border-border text-text-secondary ml-auto"
          >
            回到东部
          </button>

          {/* 切 Tab 回来时 resize */}
          <button
            onClick={() => { setPinched((v) => !v); setTimeout(() => mapRef.current?.invalidateSize(), 200); }}
            className="h-8 px-2.5 rounded-md text-[11px] bg-white border border-border text-text-secondary"
            title="让地图重新适配容器"
          >
            适配
          </button>
        </div>
      </div>

      {/* 精度选择弹层（拖动自己的标记后） */}
      {precisionPicker && (
        <div
          className="fixed inset-0 z-[2000] bg-black/40 grid place-items-center p-6"
          onClick={() => setPrecisionPicker(null)}
        >
          <div
            className="w-full max-w-[360px] bg-card rounded-card shadow-card border border-border p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[14px] font-medium text-text-primary">选择位置精度</p>
            <p className="text-[11px] text-text-muted mt-1">
              精度越高别人看到的位置越准。未成年账号只能选「街区」或「城市」。
            </p>
            <div className="mt-3 space-y-2">
              {precisionOptions.map((opt) => (
                <button
                  key={opt.v}
                  disabled={opt.disabled}
                  onClick={() => handleChoosePrecision(opt.v)}
                  className={`w-full text-left rounded-md border px-3 py-2 ${
                    opt.disabled
                      ? 'bg-border/20 border-border/40 text-text-muted cursor-not-allowed'
                      : 'bg-white border-border active:border-accent'
                  }`}
                >
                  <p className="text-[13px] font-medium text-text-primary">
                    {opt.label}
                    {opt.disabled && <span className="ml-2 text-[10px] text-warning">未成年不可用</span>}
                  </p>
                  <p className="text-[11px] text-text-muted">{opt.sub}</p>
                </button>
              ))}
            </div>
            <button
              onClick={() => setPrecisionPicker(null)}
              className="mt-3 w-full h-8 rounded-md bg-white border border-border text-[12px] text-text-secondary"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Tailwind @layer 全局样式（divIcon 标记 + popup） */}
      <style>{`
        .cos-pin { background: transparent !important; border: none !important; }
        .cos-pin-wrap {
          position: relative;
          width: 48px; height: 56px;
          display: flex; flex-direction: column; align-items: center;
        }
        .cos-pin-wrap-mine { width: 56px; height: 64px; }
        .cos-pin-avatar {
          width: 40px; height: 40px;
          border-radius: 9999px;
          border: 2px solid #fff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.25);
          overflow: hidden;
          background: #E8ECEF;
          position: relative;
          z-index: 2;
        }
        .cos-pin-wrap-mine .cos-pin-avatar { width: 48px; height: 48px; border-width: 3px; border-color: #2563EB; }
        .cos-pin-img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .cos-pin-fallback {
          width: 100%; height: 100%;
          display: grid; place-items: center;
          background: #3B82F6; color: white;
          font-weight: bold; font-size: 18px;
        }
        .cos-pin-badge {
          position: absolute;
          top: -6px; right: -6px;
          background: #2563EB; color: white;
          font-size: 10px; padding: 1px 5px; border-radius: 8px;
          border: 1px solid white;
        }
        .cos-pin-minor {
          position: absolute;
          top: -6px; left: -6px;
          background: #F97316; color: white;
          font-size: 9px; padding: 1px 4px; border-radius: 8px;
        }
        .cos-pin-pointer {
          width: 14px; height: 14px;
          margin-top: -4px;
          background: #fff;
          transform: rotate(45deg);
          border-right: 2px solid rgba(0,0,0,0.12);
          border-bottom: 2px solid rgba(0,0,0,0.12);
          z-index: 1;
        }
        .cos-link-popup { border-radius: 10px !important; border: 1px solid #E8ECEF !important; padding: 10px !important; }
        .cos-link-popup .leaflet-popup-content-wrapper { border-radius: 10px; }
        .cos-link-popup .leaflet-popup-content { margin: 0; }
        .cos-link-popup:before { display: none !important; }
        .cos-popup-img { width: 36px; height: 36px; border-radius: 9999px; object-fit: cover; border: 1px solid #E8ECEF; }
        .cos-popup-fallback {
          width: 36px; height: 36px; border-radius: 9999px;
          display: grid; place-items: center;
          background: #3B82F6; color: white; font-weight: bold; font-size: 14px;
        }
        .cos-popup-greet { cursor: pointer; }
      `}</style>
    </div>
  );
}
