import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import Footer from './Footer';
import ChatBot from '../dashboard/ChatBot';

function Layout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <Header toggleMobileMenu={() => setMobileMenuOpen(o => !o)} />
      <div className="flex flex-1 overflow-hidden relative">
        <Sidebar mobileMenuOpen={mobileMenuOpen} closeMobileMenu={() => setMobileMenuOpen(false)} />
        <main className="flex-1 overflow-y-auto bg-panel w-full">
          <div className="max-w-6xl mx-auto px-6 py-6">
            <Outlet />
          </div>
          <Footer />
        </main>
      </div>
      {/* Global sticky chatbot — visible on all authenticated pages */}
      <ChatBot />
    </div>
  );
}

export default Layout;



