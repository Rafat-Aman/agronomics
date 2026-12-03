import { Capacitor } from '@capacitor/core';
import { Smartphone, Download } from 'lucide-react';
import { useApp } from '../AppContext';

// Always points at the APK attached to the newest GitHub release (built by .github/workflows/android-apk.yml).
export const ANDROID_APK_URL =
  'https://github.com/Rafat-Aman/agronomics/releases/latest/download/agronomics.apk';

// Tells web visitors they can install the Android app. Hidden inside the Android app itself.
export default function AndroidAppLink({ className = '' }: { className?: string }) {
  const { language } = useApp();
  if (Capacitor.isNativePlatform()) return null;
  const bn = language === 'bn';

  return (
    <a
      href={ANDROID_APK_URL}
      className={`flex items-center gap-3 w-full rounded-xl sm:rounded-2xl border border-primary/20 bg-white/60 px-4 py-3 text-left shadow-sm hover:bg-white/80 transition-colors ${className}`}
    >
      <Smartphone className="w-6 h-6 text-primary shrink-0" />
      <span className="flex-1">
        <span className="block font-headline font-bold text-primary text-sm sm:text-base">
          {bn ? 'অ্যান্ড্রয়েড অ্যাপ ডাউনলোড করুন' : 'Get the Android app'}
        </span>
        <span className="block font-sans text-[11px] sm:text-xs text-on-surface-variant">
          {bn
            ? 'আপনার ফোনে APK ইনস্টল করুন। একই অ্যাকাউন্টে লগইন করা যাবে।'
            : 'Install the APK on your phone and sign in with the same account.'}
        </span>
      </span>
      <Download className="w-5 h-5 text-primary shrink-0" />
    </a>
  );
}
