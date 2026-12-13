/**
 * Password-protects the whole site (dashboard, directory, simulator, admin APIs)
 * with HTTP Basic Auth: user "admin", password = ADMIN_KEY.
 * Left open: the WhatsApp webhook (Meta must reach it; it checks Meta's signature instead)
 * and the header images WhatsApp downloads.
 */
import { NextRequest, NextResponse } from "next/server";

export const config = { matcher: ["/((?!api/webhook|img/|_next/|favicon).*)"] };

export function middleware(req: NextRequest) {
  const key = process.env.ADMIN_KEY;
  if (!key) return NextResponse.next(); // local dev without a key
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Basic ")) {
    const [user, pass] = atob(auth.slice(6)).split(":");
    if (user === "admin" && pass === key) return NextResponse.next();
  }
  return new NextResponse("Login required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="LNMIIT Alumni Network"' } });
}
