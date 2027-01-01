'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { LogOut, User, BookOpen, UserCircle, Calendar, ShoppingCart } from 'lucide-react';
import { MobileNav } from '@/components/mobile-nav';
import { ColorThemeSelector } from '@/components/color-theme-selector';

export function Header() {
  const { status } = useSession();
  const pathname = usePathname();
  // The opening screen carries its own big name and Log in button.
  if (pathname === '/' && status === 'unauthenticated') return null;

  return (
    <header className="brand-header sticky top-0 z-50 w-full border-b border-black/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2 group">
            <Image src="/chase-mark.png" alt="Recipe Reborn emblem" width={32} height={32} className="h-8 w-8 rounded-full shadow group-hover:scale-110 transition-all-smooth" />
            <span className="whitespace-nowrap px-1 font-serif text-xl font-bold italic leading-none text-[#1c0d00] sm:text-2xl">Recipe Reborn</span>
          </Link>

          {/* On phones the picker is inside the menu, so the name has room. */}
          <div className="ml-auto mr-2 hidden sm:block xl:ml-3">
            <ColorThemeSelector />
          </div>

          {/* Navigation (desktop) */}
          <nav className="hidden xl:flex items-center gap-0">
            {status === 'loading' ? (
              <span className="px-3 text-sm text-[#1c0d00]" role="status">
                Checking account…
              </span>
            ) : status === 'authenticated' ? (
              <>
                <Link href="/generator">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    Recipe Generator
                  </Button>
                </Link>
                <Link href="/recipes">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    My Recipes
                  </Button>
                </Link>
                <Link href="/collections">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    <BookOpen className="h-4 w-4 mr-2" />
                    Collections
                  </Button>
                </Link>
                <Link href="/meal-planner">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    <Calendar className="h-4 w-4 mr-2" />
                    Meal Planner
                  </Button>
                </Link>
                <Link href="/shopping-lists">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    <ShoppingCart className="h-4 w-4 mr-2" />
                    Shopping
                  </Button>
                </Link>
                <Link href="/account">
                  <Button variant="ghost" className="px-2 font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    <UserCircle className="h-4 w-4 mr-2" />
                    Account
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  onClick={() => signOut({ callbackUrl: '/' })}
                  className="px-2 font-semibold text-[#1c0d00] hover:text-red-900 hover:bg-red-100"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link href="/pricing">
                  <Button variant="ghost" className="font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    Pricing
                  </Button>
                </Link>
                <Link href="/login">
                  <Button variant="ghost" className="font-semibold text-[#1c0d00] hover:text-emerald-900 hover:bg-white/70">
                    <User className="h-4 w-4 mr-2" />
                    Login
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </nav>

          {/* Navigation (mobile) */}
          <div className="xl:hidden">
            <MobileNav authStatus={status} />
          </div>
        </div>
      </div>
    </header>
  );
}
