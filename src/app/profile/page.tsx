import type { Metadata } from "next";
import { Profile } from "@/components/profile/profile";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <main className="shell flex flex-1 flex-col gap-10 py-10 lg:py-14">
      <header className="flex max-w-2xl flex-col gap-3">
        <p className="caps">Your desk</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
          Profile
        </h1>
        <p className="leading-relaxed text-ink-2">
          Your rating and record, every match you have played, and the cards you
          own. All of it is read from Solana, not from us.
        </p>
      </header>
      <Profile />
    </main>
  );
}
