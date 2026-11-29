import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { homePathFor } from "@/lib/auth/dal";
import {
  MAX_SIGN_IN_AGE_SECONDS,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth/session-constants";
import { adminAuth } from "@/lib/firebase/admin";

const bodySchema = z.object({ idToken: z.string().min(1) });

/** Reject cross-site requests (cookie is SameSite=Lax, this is defence in depth). */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === request.nextUrl.origin;
}

/**
 * POST /api/auth/session — exchange a fresh Firebase ID token for an
 * httpOnly session cookie. Responds with where the user should go next.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const auth = adminAuth();
    const decoded = await auth.verifyIdToken(parsed.data.idToken, true);
    const signedInSecondsAgo = Date.now() / 1000 - decoded.auth_time;
    if (signedInSecondsAgo > MAX_SIGN_IN_AGE_SECONDS) {
      return NextResponse.json({ error: "Please sign in again" }, { status: 401 });
    }

    const sessionCookie = await auth.createSessionCookie(parsed.data.idToken, {
      expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
    });

    (await cookies()).set(SESSION_COOKIE, sessionCookie, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    return NextResponse.json({ redirectTo: await homePathFor(decoded.uid) });
  } catch (error) {
    console.error("Failed to create session", error);
    return NextResponse.json({ error: "Could not sign you in" }, { status: 401 });
  }
}

/** DELETE /api/auth/session — sign out on this device. */
export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  (await cookies()).delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
}
