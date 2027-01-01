import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ColorThemeSelector } from '@/components/color-theme-selector';
import { ChaseHero } from './_components/chase-hero';
import { Sparkles, Heart, Leaf } from 'lucide-react';
import { getVerifiedServerSession } from '@/lib/verified-session';
import { GuestScan } from './_components/guest-scan';
import { LandingDemo } from './_components/landing-demo';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from '@/lib/support';

export default async function HomePage() {
  const { session } = await getVerifiedServerSession();

  return (
    <div className="min-h-screen">
      <ChaseHero signedIn={Boolean(session)} />

      {/* "Try now" lands here: a full recipe first, then the sign-up offer. */}
      {!session && (
        <section id="try" className="scroll-mt-4 px-4 py-8 sm:py-12">
          <GuestScan />
        </section>
      )}

      {/* See It in Action — animated demo + every input method */}
      <LandingDemo />

      {/* Features Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <h2 className="text-3xl font-bold text-center text-white mb-12 drop-shadow-sm">
          Why Choose Recipe Reborn?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-white p-8 rounded-lg shadow-lg hover:shadow-xl transition-shadow">
            <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
              <Sparkles className="h-6 w-6 text-emerald-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-3">Point. Scan. Cook.</h3>
            <p className="text-gray-600">
              Photograph any ingredient label or scan the barcode — AI reads it, flags the additives, and builds the fresh homemade version.
            </p>
          </div>
          <div className="bg-white p-8 rounded-lg shadow-lg hover:shadow-xl transition-shadow">
            <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mb-4">
              <Heart className="h-6 w-6 text-orange-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-3">Custom Dietary Options</h3>
            <p className="text-gray-600">
              Easily customize recipes to be vegan, keto, gluten-free, paleo, or low-carb with one-click transformations.
            </p>
          </div>
          <div className="bg-white p-8 rounded-lg shadow-lg hover:shadow-xl transition-shadow">
            <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
              <Leaf className="h-6 w-6 text-emerald-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-3">Fresh & Healthy</h3>
            <p className="text-gray-600">
              Every recipe uses whole, unprocessed ingredients to help you cook healthier meals for you and your family.
            </p>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="rounded-2xl bg-[#ffd23f] p-8 text-center shadow-2xl sm:p-12">
          <h2 className="text-3xl font-bold text-[#04432e] mb-4">
            Ready to Transform Your Cooking?
          </h2>
          <p className="text-xl text-[#1c0d00] mb-8 max-w-2xl mx-auto">
            Every packaged product in your kitchen has a fresher version. Find out what
            yours looks like — see a complete recipe before signing up. Free accounts include
            3 recipes a month, no card required.
          </p>
          {!session && (
            <Link href="/signup">
              <Button size="lg" className="h-auto min-h-[48px] whitespace-normal bg-emerald-700 px-8 py-3 text-lg text-white hover:bg-emerald-800">
                Start Cooking Fresh Today
              </Button>
            </Link>
          )}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 my-4 bg-white rounded-2xl shadow-2xl">
        <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">
          How It Works
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="text-center">
            <div className="w-16 h-16 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              1
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Snap, Scan, or Say It</h3>
            <p className="text-gray-600">
              Photograph the label, scan the barcode, chat by voice, or just type — whatever&apos;s easiest
            </p>
          </div>
          <div className="text-center">
            <div className="w-16 h-16 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              2
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Generate Recipe</h3>
            <p className="text-gray-600">
              Our AI creates a fresh, healthy alternative recipe
            </p>
          </div>
          <div className="text-center">
            <div className="w-16 h-16 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              3
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Customize</h3>
            <p className="text-gray-600">
              Adapt to vegan, keto, gluten-free, or other dietary needs
            </p>
          </div>
          <div className="text-center">
            <div className="w-16 h-16 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              4
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Cook & Save</h3>
            <p className="text-gray-600">
              Follow the recipe and save favorites to your collection
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-white/20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          <div>
            <div className="flex items-center space-x-2 mb-4">
              <Image src="/logo-mark.png" alt="" width={24} height={24} className="h-6 w-6 rounded-full" />
              <span className="font-serif text-xl font-bold italic text-white">Recipe Reborn</span>
            </div>
            <p className="text-emerald-50/90 text-sm">
              Transform processed food ingredients into fresh, healthy recipes with the power of AI.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm text-emerald-50/90">
              <li><Link href="/generator" className="hover:text-orange-300">Generate Recipe</Link></li>
              <li><Link href="/recipes" className="hover:text-orange-300">My Recipes</Link></li>
              <li><Link href="/homemade" className="hover:text-orange-300">Free Homemade Recipes</Link></li>
              {!session && (
                <>
                  <li><Link href="/pricing" className="hover:text-orange-300">Pricing</Link></li>
                  <li><Link href="/signup" className="hover:text-orange-300">Sign Up</Link></li>
                  <li><Link href="/login" className="hover:text-orange-300">Sign In</Link></li>
                </>
              )}
            </ul>
          </div>
          <div>
            {!session && <div className="mb-6 w-fit"><ColorThemeSelector /></div>}
            <h4 className="font-semibold text-white mb-4">Legal</h4>
            <ul className="space-y-2 text-sm text-emerald-50/90">
              <li><Link href="/terms" className="hover:text-orange-300">Terms of Service</Link></li>
              <li><Link href="/privacy" className="hover:text-orange-300">Privacy Policy</Link></li>
              <li><Link href="/cookies" className="hover:text-orange-300">Cookie Policy</Link></li>
            </ul>
            <h4 className="font-semibold text-white mt-6 mb-4">Contact</h4>
            <ul className="space-y-2 text-sm text-emerald-50/90">
              <li>
                <a href={SUPPORT_MAILTO} className="hover:text-orange-300">
                  {SUPPORT_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/20 pt-8 text-center text-emerald-50/90 text-sm">
          © {new Date().getFullYear()} Recipe Reborn. All rights reserved. Transform processed to fresh.
        </div>
      </footer>
    </div>
  );
}
