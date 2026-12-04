"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authHref } from "@/lib/auth/redirect";
import { navLinkClass } from "@/lib/site";

// Links to the login page, coming back to the current page afterwards.
export function SignInLink() {
  const pathname = usePathname();
  return (
    <Link href={authHref("/login", pathname)} className={navLinkClass}>
      Sign in
    </Link>
  );
}
