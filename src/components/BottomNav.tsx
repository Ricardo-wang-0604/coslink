import { NavLink } from 'react-router-dom';

const items = [
  { to: '/', label: '发现' },
  { to: '/m', label: '消息' },
  { to: '/b', label: '约拍' },
  { to: '/me', label: '我的' },
];

export default function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-card border-t border-border flex h-14 z-40">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            `flex-1 flex items-center justify-center text-sm transition-colors ${
              isActive ? 'text-accent' : 'text-text-muted'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
