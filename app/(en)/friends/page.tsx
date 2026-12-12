import type { Metadata } from "next";
import { AccountFriendsPage } from "@/components/auth/AccountPages";
import { getFriendsCopy } from "@/lib/i18n/friends";

const copy = getFriendsCopy("en");
export const metadata: Metadata = {
  title: copy.metadataTitle,
  description: copy.metadataDescription,
};

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ qr?: string | string[] }> }) {
  return <AccountFriendsPage locale="en" qr={(await searchParams).qr} />;
}
