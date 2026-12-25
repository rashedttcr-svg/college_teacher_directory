/* =====================================================================
   সরকারি টিচার্স ট্রেনিং কলেজ, রংপুর — Firebase কনফিগারেশন
   ---------------------------------------------------------------------
   ফ্রি Firebase প্রজেক্ট বানিয়ে নিচের মানগুলো আপনার Firebase Console
   (Project Settings → General → Your apps → Web app) থেকে কপি করে বসান।

   যতক্ষণ apiKey এবং projectId ফাঁকা থাকবে, অ্যাপটি স্বয়ংক্রিয়ভাবে
   লোকাল/GitHub মোডে (teachers.json এবং notices.json) চলবে।
   বিস্তারিত গাইডের জন্য FIREBASE_SETUP.md ফাইলটি দেখুন।
   ===================================================================== */

window.TTC_FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

/* অ্যাডমিন ইমেইল তালিকা:
   এই ইমেইল দিয়ে লগইন করলে শিক্ষক যোগ/সম্পাদনা/মুছা ও নোটিশ প্রকাশের
   পূর্ণ অনুমতি পাওয়া যাবে। উদাহরণ: ["principal.ttcr@gmail.com"] */
window.TTC_ADMIN_EMAILS = [];

/* সেটিংস:
   true  = লগইন না করেও ডিরেক্টরি দেখা যাবে (Firestore Rules-এও allow read: if true করতে হবে)
   false = ডিরেক্টরি, নোটিশ ও চ্যাট দেখতে অবশ্যই লগইন করতে হবে (নিরাপত্তার জন্য উত্তম) */
window.TTC_ALLOW_PUBLIC_READ = false;
