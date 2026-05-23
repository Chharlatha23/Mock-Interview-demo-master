import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart2, Settings, Sun, Moon, LogOut, LayoutGrid } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Navbar() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => localStorage.getItem('mock_theme') || 'dark');

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleThemeToggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('mock_theme', next);
    document.documentElement.setAttribute('data-theme', next);
    if (next === 'light') {
      document.documentElement.classList.add('light-mode');
    } else {
      document.documentElement.classList.remove('light-mode');
    }
  };

  const navItems = [
    { label: 'Interview Drives', icon: LayoutGrid, action: () => navigate('/') },
    { label: 'Reports', icon: BarChart2, action: () => {} },
    { label: 'Settings', icon: Settings, action: () => {} },
    { label: 'Theme', icon: theme === 'dark' ? Sun : Moon, action: handleThemeToggle },
  ];

  return (
    <header className="sticky top-0 z-40 w-full glass-panel border-x-0 border-t-0 rounded-none shadow-md backdrop-blur-md">
      <div className="flex h-16 items-center px-6 gap-4 w-full">
        {/* Logo */}
        <div className="flex items-center gap-2.5 shrink-0 mr-4">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-primary to-secondary flex items-center justify-center font-bold text-white text-xs shadow-lg shadow-primary/20">
            AI
          </div>
          <span className="font-bold text-slate-100 hidden sm:block whitespace-nowrap">Mock AI</span>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Nav Items */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map(({ label, icon: Icon, action }) => (
            <button
              key={label}
              onClick={action}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="h-6 w-px bg-white/10 mx-1 hidden md:block" />

        {/* Logout */}
        <button
          onClick={handleLogout}
          title="Logout"
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 text-sm font-medium transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
