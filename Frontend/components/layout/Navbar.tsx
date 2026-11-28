"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, User, ShoppingBag, Menu } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import MobileMenu from "@/components/layout/MobileMenu";
import SearchModal from "@/components/search/SearchModal";
import { useNavigationLinks } from "@/lib/client/navigation";
import type { NavigationItem } from "@/lib/db/store";

// Defensive deduplication helper to ensure no duplicate links, and remove about/contact/accessories
const EXCLUDED_NAMES = new Set(["about", "contact", "accessories"]);
const EXCLUDED_HREFS = new Set(["/about", "/contact", "/collections/accessories"]);

function deduplicateLinks(items: Array<{ name: string; href: string }>): Array<{ name: string; href: string }> {
  if (!Array.isArray(items)) return [];
  const seenHrefs = new Set<string>();
  const seenNames = new Set<string>();
  const result: Array<{ name: string; href: string }> = [];

  for (const item of items) {
    if (!item || !item.name || !item.href) continue;
    const normHref = item.href.trim().toLowerCase().replace(/\/+$/, "") || "/";
    const normName = item.name.trim().toLowerCase();

    // Remove about, contact, and accessories from navigation
    if (EXCLUDED_NAMES.has(normName) || EXCLUDED_HREFS.has(normHref)) {
      continue;
    }

    if (seenHrefs.has(normHref) || seenNames.has(normName)) {
      continue;
    }

    seenHrefs.add(normHref);
    seenNames.add(normName);
    result.push({
      name: item.name.trim(),
      href: item.href.trim(),
    });
  }

  return result;
}

export default function Navbar({ initialNavItems }: { initialNavItems?: NavigationItem[] }) {
  const pathname = usePathname();
  const { totalCount, openCart } = useCart();
  const { user } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Smart hide/show: scroll DOWN past the top → the bar slides up out of
  // view; scroll UP (or near the top) → it slides back down. All bars.
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const scrollingDown = y > lastY.current;
      setHidden(y > 80 && scrollingDown);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Navigating to a new page resets to visible at the top.
  useEffect(() => {
    setHidden(false);
    lastY.current = window.scrollY || 0;
  }, [pathname]);

  // Server-rendered links first; a single shared client fetch only when the
  // server side had nothing (see lib/client/navigation).
  const navItems = useNavigationLinks(initialNavItems);

  // Do NOT render customer navbar on admin routes
  if (pathname.startsWith("/admin")) {
    return null;
  }

  const navLinks = deduplicateLinks(navItems);

  return (
    <>
      {/* Flat, minimal header: solid #F4F4F2, no gradient, no shadow, and no
          border line. Slides up out of view when scrolling down, back down
          when scrolling up (smart hide). The safe-area inset keeps it clear
          of the notch. */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 select-none pt-[env(safe-area-inset-top)] bg-[#F4F4F2] text-[#495464] transition-transform duration-300 ease-out ${
          hidden ? "-translate-y-full" : "translate-y-0"
        }`}
      >
        <div className="max-w-[1720px] mx-auto px-6 lg:px-12 h-16 flex items-center justify-between relative">
          {/* Left: Mobile Toggle & Mobile Logo */}
          <div className="flex items-center gap-4 lg:hidden">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1 text-[#495464] hover:opacity-70 transition-opacity"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4 stroke-[1.5]" />
            </button>
            <Link
              href="/"
              className="font-serif tracking-[0.3em] text-lg font-light text-[#495464]"
            >
              SHOPY
            </Link>
          </div>

          {/* Desktop Navigation Links — Left Group */}
          <div className="hidden lg:flex items-center space-x-6 xl:space-x-8">
            <nav className="flex items-center space-x-6 xl:space-x-8">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={`${link.name}-${link.href}`}
                    href={link.href}
                    className={`font-inter text-[13px] font-normal tracking-wide lowercase whitespace-nowrap relative py-1 text-[#495464] transition-opacity duration-300 hover:opacity-70 ${
                      isActive
                        ? "font-medium after:scale-x-100"
                        : "after:scale-x-0 hover:after:scale-x-100"
                    } after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-full after:h-px after:bg-[#495464] after:origin-left after:transition-transform after:duration-300`}
                  >
                    {link.name}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Absolute Centered Logo */}
          <div className="hidden lg:block absolute left-1/2 -translate-x-1/2">
            <Link
              href="/"
              className="font-serif tracking-[0.35em] text-xl lg:text-2xl font-bold text-[#495464] whitespace-nowrap"
            >
              SHOPY
            </Link>
          </div>

          {/* Far Right Action Icons (Search, Account, Bag) */}
          <div className="flex items-center space-x-6 text-[#495464]">
            {/* Search */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="font-inter flex items-center gap-1.5 text-[13px] font-normal tracking-wide lowercase hover:opacity-70 transition-opacity duration-300 whitespace-nowrap text-[#495464] relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-full after:h-px after:bg-[#495464] after:origin-left after:transition-transform after:duration-300 after:scale-x-0 hover:after:scale-x-100"
              aria-label="Search"
            >
              <Search className="w-4 h-4 stroke-[1.5]" />
              <span className="hidden sm:inline">search</span>
            </button>

            {/* Account */}
            <Link
              href={user ? (user.role === "admin" ? "/admin" : "/account") : "/login"}
              className="font-inter flex items-center gap-1.5 text-[13px] font-normal tracking-wide lowercase hover:opacity-70 transition-opacity duration-300 whitespace-nowrap text-[#495464] relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-full after:h-px after:bg-[#495464] after:origin-left after:transition-transform after:duration-300 after:scale-x-0 hover:after:scale-x-100"
              aria-label="Account"
            >
              <User className="w-4 h-4 stroke-[1.5]" />
              <span className="hidden sm:inline">
                {user ? (user.role === "admin" ? "admin" : user.name.split(" ")[0].toLowerCase()) : "account"}
              </span>
            </Link>

            {/* Bag */}
            <button
              onClick={openCart}
              className="font-inter flex items-center gap-1.5 text-[13px] font-normal tracking-wide lowercase hover:opacity-70 transition-opacity duration-300 relative whitespace-nowrap text-[#495464] after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-full after:h-px after:bg-[#495464] after:origin-left after:transition-transform after:duration-300 after:scale-x-0 hover:after:scale-x-100"
              aria-label="Shopping Bag"
            >
              <div className="relative">
                <ShoppingBag className="w-4 h-4 stroke-[1.5]" />
                {totalCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 w-4 h-4 rounded-full text-[9px] font-medium bg-[#495464] text-[#F4F4F2] flex items-center justify-center">
                    {totalCount}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline">bag</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      <MobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        navLinks={navLinks}
        onOpenSearch={() => {
          setMobileMenuOpen(false);
          setSearchModalOpen(true);
        }}
      />

      {/* Live Search Modal */}
      <SearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
      />
    </>
  );
}
