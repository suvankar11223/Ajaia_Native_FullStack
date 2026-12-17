import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout() {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content"><div className="main-inner"><Outlet /></div></main>
    </div>
  );
}