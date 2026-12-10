import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import BottomNav from './components/BottomNav';
import Discover from './pages/Discover';
import EventDetail from './pages/EventDetail';
import EventSubmit from './pages/EventSubmit';
import TeamDetail from './pages/TeamDetail';
import TeamNew from './pages/TeamNew';
import Messages from './pages/Messages';
import Chat from './pages/Chat';
import Bookings from './pages/Bookings';
import BookingDetail from './pages/BookingDetail';
import BookingNew from './pages/BookingNew';
import ProviderProfile from './pages/ProviderProfile';
import Me from './pages/Me';
import Terms from './pages/Terms';
import Welcome from './pages/Welcome';
import Register from './pages/Register';
import MeEdit from './pages/MeEdit';
import { api } from './lib/api';

function TabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg pb-16 overflow-x-hidden">
      {children}
      <BottomNav />
    </div>
  );
}

// 登录守卫：未登录访问受保护页面 → /welcome
function RequireAuth({ children }: { children: React.ReactNode }) {
  if (!api.isLoggedIn()) {
    return <Navigate to="/welcome" replace />;
  }
  return <>{children}</>;
}

// 公开页守卫：已登录再访问 /welcome、/register → 回首页
function PublicOnly({ children }: { children: React.ReactNode }) {
  if (api.isLoggedIn()) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter
      basename={import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'}
    >
      <Terms />
      <div className="mx-auto max-w-[430px] min-h-screen bg-bg">
        <Routes>
          {/* 公开页（未登录可访问，已登录自动跳走） */}
          <Route
            path="/welcome"
            element={
              <PublicOnly>
                <Welcome />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <Register />
              </PublicOnly>
            }
          />
          <Route path="/terms" element={<Terms />} />

          {/* 带底部导航的 Tab 页（受保护） */}
          <Route
            path="/"
            element={
              <RequireAuth>
                <TabLayout>
                  <Discover />
                </TabLayout>
              </RequireAuth>
            }
          />
          <Route
            path="/m"
            element={
              <RequireAuth>
                <TabLayout>
                  <Messages />
                </TabLayout>
              </RequireAuth>
            }
          />
          <Route
            path="/b"
            element={
              <RequireAuth>
                <TabLayout>
                  <Bookings />
                </TabLayout>
              </RequireAuth>
            }
          />
          <Route
            path="/me"
            element={
              <RequireAuth>
                <TabLayout>
                  <Me />
                </TabLayout>
              </RequireAuth>
            }
          />

          {/* 不带底部导航的详情 / 子页（受保护） */}
          <Route path="/e/:id" element={<RequireAuth><EventDetail /></RequireAuth>} />
          <Route path="/e/new" element={<RequireAuth><EventSubmit /></RequireAuth>} />
          <Route path="/t/:id" element={<RequireAuth><TeamDetail /></RequireAuth>} />
          <Route path="/t/new" element={<RequireAuth><TeamNew /></RequireAuth>} />
          <Route path="/m/:id" element={<RequireAuth><Chat /></RequireAuth>} />
          <Route path="/b/:id" element={<RequireAuth><BookingDetail /></RequireAuth>} />
          <Route path="/b/new" element={<RequireAuth><BookingNew /></RequireAuth>} />
          <Route path="/p/:uid" element={<RequireAuth><ProviderProfile /></RequireAuth>} />
          <Route path="/me/edit" element={<RequireAuth><MeEdit /></RequireAuth>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

// Terms 组件（同一个 default export 既当全局首次弹层，也当路由页面）
export { Terms };
