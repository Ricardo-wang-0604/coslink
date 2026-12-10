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
import Register from './pages/Register';
import Onboarding from './pages/Onboarding';
import MeEdit from './pages/MeEdit';

function TabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg pb-16">
      {children}
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter
      basename={import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'}
    >
      <Terms />
      <div className="mx-auto max-w-[430px] min-h-screen bg-bg">
        <Routes>
          {/* 带底部导航的 Tab 页 */}
          <Route
            path="/"
            element={
              <TabLayout>
                <Discover />
              </TabLayout>
            }
          />
          <Route
            path="/m"
            element={
              <TabLayout>
                <Messages />
              </TabLayout>
            }
          />
          <Route
            path="/b"
            element={
              <TabLayout>
                <Bookings />
              </TabLayout>
            }
          />
          <Route
            path="/me"
            element={
              <TabLayout>
                <Me />
              </TabLayout>
            }
          />

          {/* 不带底部导航的详情 / 子页 */}
          <Route path="/e/:id" element={<EventDetail />} />
          <Route path="/e/new" element={<EventSubmit />} />
          <Route path="/t/:id" element={<TeamDetail />} />
          <Route path="/t/new" element={<TeamNew />} />
          <Route path="/m/:id" element={<Chat />} />
          <Route path="/b/:id" element={<BookingDetail />} />
          <Route path="/b/new" element={<BookingNew />} />
          <Route path="/p/:uid" element={<ProviderProfile />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/register" element={<Register />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/me/edit" element={<MeEdit />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

// Terms 组件（同一个 default export 既当全局首次弹层，也当路由页面）
export { Terms };
